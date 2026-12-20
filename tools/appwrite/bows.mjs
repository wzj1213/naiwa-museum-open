// Round trip through 100 isolated copies of the packaged SDK. Every user
// has a different party code so a successful run requires nearby discovery.
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {wing} from '../../src/rooms.js';
import {exchanges} from '../../src/homage.js';
import {packedClients} from './packed.mjs';
import {localAppwrite} from './local.mjs';

const rooms=[30,30,20,20],people=[],ids=new Map();
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
for(const [h,n] of rooms.entries()){
 const center=wing[h];
 for(let i=0;i<n;i++){
   const index=people.length,partner=index^1;
   const x=center.x+((i>>1)%5-2)*3.6;
   const z=center.z+(Math.floor(i/10)-(n/10-1)/2)*5.6+(i%2?-1:1)*1.36;
   const party='AGCDEF'+alphabet[index>>5]+alphabet[index&31];
   people.push({index,partner,party,pos:{x,z,yaw:(i%2)*Math.PI,pitch:-.21},
     book:exchanges(),peers:new Set(),lite:index%3===1});
 }
}
const fixture=await localAppwrite({latency:110,notify:85});
const faults=[],delays=[];
let loaded,peak=0;
async function until(ready,message,timeout){
 const end=performance.now()+timeout;
 while(!ready()){
   assert.deepEqual(faults,[]);
   assert.ok(performance.now()<end,message);
   await wait(25);
 }
}
try{
 loaded=await packedClients(people.length);
 const start=performance.now();
 for(const user of people){
   const {index,party,pos,lite}=user,kit=loaded.kits[index];
   user.link=kit.visit({pos,party,lite,open:()=>kit.openAppwrite(fixture.config),
     hidden:()=>false,fail:s=>faults.push(s),busy:()=>faults.push('seat'),
     bow:()=>faults.push('unexpected artwork score'),
     receive(msg){
       if(msg.full){
         user.id=msg.id;ids.set(msg.id,user);
         user.peers.clear();
         peak=Math.max(peak,msg.peers.length);
         if(msg.peers.length>(lite?8:10))faults.push('roster overflow');
       }
       for(const row of msg.peers){
         const p=kit.peerPose(...row);
         user.peers.add(p.id);
         if(p.action!==kit.HOMAGE)continue;
         const sender=ids.get(p.id);
         if(!sender||people[sender.partner].id!==p.recipient){faults.push('wrong addressee');continue}
         if(p.recipient!==user.id)continue;
         const at=performance.now();
         if(!user.received)delays.push(at-sender.sent);
         user.received=true;
         user.book.observe(p.id,user.id,(at-p.age)/1000,at/1000);
       }
     }});
 }
 await until(()=>fixture.sockets.size===people.length&&people.every(p=>p.peers.has(people[p.partner].id)),
   'some partners did not discover each other',16000);
 const connected=Math.round(performance.now()-start);
 await wait(650);
 const writes=fixture.calls.write;
 for(const side of [0,1]){
   for(const p of people)if(p.index%2===side){
     const to=people[p.partner].id;
     p.sent=performance.now();
     p.book.observe(p.id,to,p.sent/1000,p.sent/1000);
     assert.ok(p.link.send(loaded.kits[p.index].HOMAGE,to));
   }
   await until(()=>delays.length===people.length*(side+1)/2,'missed bow',7500);
   if(!side)await wait(500);
 }
 const lit=people.filter(p=>p.book.glow(p.id)!==undefined&&p.book.glow(p.id)===p.book.glow(people[p.partner].id));
 assert.equal(lit.length,people.length);assert.deepEqual(faults,[]);
 console.log({rooms,connectedMs:connected,peak,delivered:delays.length,paired:lit.length/2,
   writes:fixture.calls.write-writes,p95Ms:Math.round(delays.sort((a,b)=>a-b)[Math.ceil(delays.length*.95)-1])});
 for(const p of people)p.link.close();
 await until(()=>!fixture.db.size&&!fixture.sockets.size,'visitors remained after close',6000);
}finally{
 for(const p of people)p.link?.close();
 await fixture.close();loaded?.dispose();
}
