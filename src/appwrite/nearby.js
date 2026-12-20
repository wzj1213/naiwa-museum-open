import {wireX,actionTime,VERSION,MAX_FRIENDS,packPose,REPLY_MS,isPrayer,HOMAGE,RETURN_MS,inBowRange,facingVisitor,radian} from '../protocol.js';
import {hallOf,seats} from '../rooms.js';
import {readPose} from '../../server/pose.mjs';

// A 30-person hall plus a full party in other rooms fits one response.
export const LEASE=35000, PAGE=40;
const idFormat=/^v[0-9a-f]{10}$/;
const partyFormat=/^[0-9a-f]{32}$/;
export const visitorNumber=id=>parseInt(id.slice(1),16);
export function visitorKey(){
 const b=crypto.getRandomValues(new Uint8Array(5));
 b[0]|=1;
 return 'v'+Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
}
// Avoid putting an invite link or a plaintext invite code in every row.
// Party membership controls visibility priority only. It is not an ACL.
export async function partyTag(code){
 const data=new TextEncoder().encode('naiwa/party/'+code);
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
 return Array.from(hash.slice(0,16),x=>x.toString(16).padStart(2,'0')).join('');
}

// Classify the same rounded coordinates that the wire decoder sees.
export const hallAt=p=>hallOf(Math.round(p.x*100)/100,Math.round(p.z*100)/100,p.level);
export function record(id,party,seq,pos,vx=0,vz=0,action=0,gesture=0,age=0,recipient=0){
 const pose=new Uint8Array(packPose(pos,action));
 const fields=[VERSION,seq,...pose,vx,vz,gesture,age];
 if(action===HOMAGE)fields.push(recipient);
 const state=JSON.stringify(fields);
 // A UNIQUE index on spot resolves simultaneous seat claims in storage.
 return {hall:hallAt(pos),party,spot:pos.seat?'s'+pos.seat:id,state};
}

export function unpack(doc,tag,now){
 const key=doc?.$id;
 if(typeof key!=='string'||!idFormat.test(key)||!visitorNumber(key)||typeof doc.party!=='string'||
   !partyFormat.test(doc.party)||typeof doc.state!=='string'||doc.state.length>160)return;
 const at=Date.parse(doc.$updatedAt);
 if(!Number.isFinite(at)||at<now-LEASE||at>now+5000)return;
 let a;
 try{a=JSON.parse(doc.state)}catch{return}
 if(!Array.isArray(a)||a.length!==(a[8]===HOMAGE?15:14)||!a.every(Number.isSafeInteger)||a[0]!==VERSION||a[1]<1)return;
 const bytes=a.slice(2,10);
 if(bytes.some(b=>b<0||b>255))return;
 const recipient=a[14]??0;
 if(recipient>0xffffffffff||recipient===visitorNumber(key))return;
 const p=readPose(Uint8Array.from(bytes),recipient);
 if(!p||doc.hall!==p.hall||doc.spot!==(p.seat?'s'+p.seat:key))return;
 const [vx,vz,gesture,age]=a.slice(10);
 if(vx*vx+vz*vz>900**2||gesture<0||gesture>a[1]||age<0||age>(recipient?RETURN_MS:REPLY_MS))return;
 return {...p,key,id:visitorNumber(key),seq:a[1],at,friend:tag===doc.party,
   vx:p.seat?0:vx/100,vz:p.seat?0:vz/100,gesture,age,
   action:gesture&&age<(recipient?RETURN_MS:actionTime(p.action))?p.action:0};
}

export function peerRow(p,now){
 const age=p.age+Math.max(0,now-p.at);
 // A directory refresh can land after the pose itself has ended. Keep
 // its original age: a late invitation never replays the bow.
 const action=age<(p.action===HOMAGE?RETURN_MS:actionTime(p.action))?p.action:0;
 const sample={seq:p.seq,vx:p.vx,vz:p.vz,gesture:p.gesture,at:p.at,lag:Math.max(0,now-p.at)};
 if(action===HOMAGE)sample.recipient=p.recipient;
 return [p.id,wireX(p),Math.round(p.z*100),p.yaw,p.pitch,p.altitude,p.friend,action,action?age:0,
   sample];
}

// A stationary visitor looking at us (or in the centre of our own view)
// can be part of a bow even if we have not received their first action.
// Remote headings here are still in their one-byte wire representation.
export function potentialPartner(pos,p){
 return !p.vx&&!p.vz&&inBowRange(pos,p)&&
   (facingVisitor(pos,p)||facingVisitor(p,pos,p.yaw*radian));
}

// This is also the subscription list, not just a post-delivery render cap.
// Reserve a place for bench partners and distant friends. A modest distance
// bias keeps the same socket while two strangers pass each other.
export function selectNear(pos,pool,current,lite=false,id=0,now=0){
 const cap=lite?MAX_FRIENDS:10,here=hallAt(pos);
 const bench=pos.seat&&seats[pos.seat-1]?.bench;
 const sorted=[];
 for(const p of pool){
   const d=(p.x-pos.x)**2+(p.z-pos.z)**2;
   const neighbour=!!(bench&&p.seat&&seats[p.seat-1]?.bench===bench);
   if(!neighbour&&!p.friend&&(p.hall!==here||d>18**2||d<(p.seat?.31:.88)))continue;
   const incoming=id&&p.recipient===id&&p.action===HOMAGE&&now-p.at+p.age<RETURN_MS&&inBowRange(pos,p);
   const score=neighbour?-200000:incoming?-150000+d:p.friend?-100000+d:
     d*(current.has(p.key)?.62:1)*(potentialPartner(pos,p)?.3:1);
   sorted.push({p,score,neighbour});
 }
 sorted.sort((a,b)=>a.score-b.score||a.p.id-b.p.id);
 const selected=new Map();
 let friends=0;
 for(const {p,neighbour} of sorted){
   if(p.friend&&!neighbour&&friends>=MAX_FRIENDS-1)continue;
   if(!neighbour&&!p.friend&&[...selected.values()].some(q=>
     (q.x-p.x)**2+(q.z-p.z)**2<(q.seat&&p.seat?.435:.79)))continue;
   selected.set(p.key,p);
   if(p.friend)friends++;
   if(selected.size===cap)break;
 }
 return selected;
}

// Count a bow once, irrespective of subsequent position and directory
// refreshes. No walk packet needs to touch the 144 artwork scores.
export function chorus(onBow){
 const recent=new Map(),seen=new Map();
 return (p,now)=>{
   if(!isPrayer(p.action)||!p.gesture||p.gesture<=(seen.get(p.id)?.gesture||0))return;
   const start=p.at-p.age;
   if(start+REPLY_MS<=now)return;
   for(const [id,b] of seen)if(b.start+REPLY_MS<=now)seen.delete(id);
   seen.set(p.id,{gesture:p.gesture,start});
   const voices=recent.get(p.action)||new Map();
   for(const [id,t] of voices)if(t+REPLY_MS<=now)voices.delete(id);
   voices.set(p.id,start);recent.set(p.action,voices);
   onBow(p.action,voices.size);
 };
}
