import {hallOf} from './protocol.js';
import {clear} from './layout.js';
import {closeBy} from './encounters.js';

export function neighbours(pos,peers){
 const candidates=[];
 for(const p of peers.values()){
   if(!closeBy(pos,p.into,8))continue;
   candidates.push({id:p.id,friend:p.friend,dist:Math.hypot(p.into.x-pos.x,p.into.z-pos.z)});
 }
 return candidates.sort((a,b)=>Number(b.friend)-Number(a.friend)||a.dist-b.dist||a.id-b.id)
   .slice(0,7).map(p=>p.id);
}
function rows(n){
 const two=n>4,front=two?Math.floor(n/2):n;
 const result=[];
 for(let i=0;i<n;i++){
   const rear=i>=front,count=rear?n-front:front;
   const slot=(rear?i-front:i)-(count-1)/2;
   const offset=two&&n%2===0?(rear?-.25:.25):0;
   result.push({side:1.54*(slot+offset),depth:two?(rear?-.76:.71):0,duck:two&&!rear?.79:0});
 }
 // Put the photographer near the middle, never outside the picture.
 return result.sort((a,b)=>Math.abs(a.side)-Math.abs(b.side)||a.depth-b.depth);
}
function freeRay(from,to,open,pad){
 const count=Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.24);
 for(let i=1;i<=count;i++){
   const k=i/count;
   if(!open(from.x+(to.x-from.x)*k,from.z+(to.z-from.z)*k,pad,true))return false;
 }
 return true;
}
// Fit a temporary two-row tableau at the visitor's location. No camera,
// bench or visitor coordinates in the shared world are changed.
export function stagePhoto(pos,ids,test=clear){
 const level=pos.level||0,room=hallOf(pos.x,pos.z,level);
 const open=(x,z,r,high)=>test(x,z,r,high,level);
 for(let n=Math.min(ids.length,8);n>=2;n--){
   const row=rows(n),width=Math.max(...row.map(s=>Math.abs(s.side)))+1.04;
   for(const offset of [0,-1.64,1.64,-2.6,2.6]){
     for(let turn=0;turn<20;turn++){
       const spin=pos.yaw+Math.PI+Math.ceil(turn/2)*(turn%2?1:-1)*Math.PI/10;
       const s=Math.sin(spin),c=Math.cos(spin);
       const center={level,x:pos.x-offset*s,z:pos.z-offset*c};
       if(!open(center.x,center.z,.38)||hallOf(center.x,center.z,level)!==room||
         !freeRay(pos,center,open,.14))continue;
       const desired=3.26+width*.77;
       for(const distance of [desired,desired*.76,desired*.585]){
         if(distance<2.65||n>4&&distance<3.84)continue;
         // At a greater depth, equal physical spacing crowds faces behind
         // the front row. Match their spacing in the camera projection.
         const lineup=row.map(({side,depth,duck},i)=>{
           const x=depth<0?side*(distance-depth)/(distance-.71):side;
           return {id:ids[i],level,x:center.x+x*c-depth*s,z:center.z-x*s-depth*c,
             yaw:spin+Math.atan2(x,distance-depth)*.65,seat:0,crouch:duck,lift:0,pitch:.04};
         });
         if(lineup.some(p=>!open(p.x,p.z,.56)||hallOf(p.x,p.z,level)!==room))continue;
         const lens={x:center.x-distance*s,z:center.z-distance*c};
         if(!lineup.every(p=>freeRay(p,lens,open,.22)))continue;
         return {center,lens,spin,distance,width,lineup};
       }
     }
   }
 }
 return null;
}
