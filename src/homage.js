import {floorAt} from './upper.js';
import {COOLDOWN,RETURN_MS,inBowRange,facingVisitor} from './protocol.js';

export const replySeconds=RETURN_MS*.001;
export const haloSeconds=5.6;
const {sin,cos,abs}=Math;

// Positive camera yaw turns left. Project the displacement onto screen
// right and forward, including for the independently orbiting camera.
export function turnToVisitor(eye,yaw,peer){
 const dx=peer.x-eye.x,dz=peer.z-eye.z,s=sin(yaw),c=cos(yaw);
 const angle=Math.atan2(dx*c-dz*s,-dx*s-dz*c);
 if(abs(angle)>2.58)return '向身后转';
 if(abs(angle)>.12)return angle>0?'向右看':'向左看';
 return '';
}

// A visitor occupies a small vertical capsule. Ignore the wings, name and
// halo when two silhouettes overlap. The nearest body occludes the rest.
// Distances are always from the player's feet, even on a long camera boom.
export function aimedVisitor(pos,eye,yaw,pitch,peers,range,clear,ignoreSelf=false){
 const s=sin(yaw),c=cos(yaw),slope=Math.tan(pitch);
 if(cos(pitch)<.07)return null;
 let found=null,nearest=Infinity;
 for(const p of peers){
   if(!p.actor?.p.visible)continue;
   const x=eye.x-p.x,z=eye.z-p.z,d=x*s+z*c;
   if(d<.24||d>=nearest)continue;
   const side=x*c-z*s;
   if(abs(side)>.365)continue;
   const h=eye.y+d*slope-floorAt(p)-(p.lift||0)-(p.seat?.347:0)+.157*(p.crouch||0);
   const vertical=Math.max(0,.315-h,h-1.286);
   if(side*side+vertical*vertical>.365**2)continue;
   nearest=d;found=p;
 }
 if(!found||!inBowRange(pos,found,range))return null;
 const latest=found.into||found,moving=latest.x!==found.x||latest.z!==found.z;
 if(moving&&!inBowRange(pos,latest,range))return null;
 // A menu can be open while the server's position changes. The actor
 // needs to be on the sightline both on screen and in the latest sample.
 if(moving&&abs((eye.x-latest.x)*c-(eye.z-latest.z)*s)>.5)return null;
 const facing=ignoreSelf?yaw:Math.atan2(pos.x-found.x,pos.z-found.z);
 if(!facingVisitor(pos,latest,facing))return null;
 // A selfie can put the centre of the image squarely on our own back.
 if(!ignoreSelf){
   const x=eye.x-pos.x,z=eye.z-pos.z,d=x*s+z*c;
   const h=eye.y+d*slope-floorAt(pos)-(pos.lift||0)-(pos.seat?.347:0);
   if(d>.2&&d<nearest&&abs(x*c-z*s)<.322&&h>0&&h<1.43)return null;
 }
 if(!clear(pos,found)||moving&&!clear(pos,latest)||!clear(eye,found))return null;
 return found;
}

// Retain at most a couple of recent bows per nearby visitor. Directed
// edges are consumed in pairs. A replay, a chain A->B->C, or a third
// visitor at exactly the same position can never complete the exchange.
export function exchanges(){
 const pending=new Map(),seen=new Map(),lights=new Map();
 function prune(t){
   for(const [id,at] of seen)if(t-at>=replySeconds)seen.delete(id);
   // Stop offering the reply at eight seconds, but retain its timestamp
   // until a return sent in time can no longer produce a visible halo.
   // This matters when the next HTTP poll lands after the prompt expired.
   for(const [key,b] of pending)if(t-b.at>=replySeconds+haloSeconds)pending.delete(key);
   for(const [id,at] of lights)if(t-at>=haloSeconds)lights.delete(id);
 }
 function observe(from,to,at,t){
   if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<=0||to<=0||from===to||
     !Number.isFinite(at)||!Number.isFinite(t)||at>t+.05||t-at>=replySeconds)return;
   prune(t);
   // Carry the original action time through directory repairs and polling.
   if(at-(seen.get(from)??-Infinity)<COOLDOWN*.001-.35)return;
   seen.set(from,at);
   const key=from+'/'+to,reverse=to+'/'+from,back=pending.get(reverse);
   if(back&&abs(at-back.at)<replySeconds){
     pending.delete(key);pending.delete(reverse);
     const start=Math.max(at,back.at);
     if(t-start>=haloSeconds)return;
     lights.set(from,start);lights.set(to,start);
     return {from,to,at:start,paired:true};
   }
   const bow={from,to,at,paired:false};
   pending.set(key,bow);return bow;
 }
 function forget(id){
   for(const [key,b] of pending)if(b.from===id||b.to===id)pending.delete(key);
   lights.delete(id);
 }
 function incoming(to,t,preferred){
   let latest=null;
   for(const b of pending.values()){
     if(b.to!==to||t-b.at>=replySeconds)continue;
     if(b.from===preferred)return b;
     if(!latest||b.at>latest.at)latest=b;
   }
   return latest;
 }
 return {observe,forget,incoming,prune,
   glow:id=>lights.get(id),
   reset(){pending.clear();seen.clear();lights.clear()}};
}
