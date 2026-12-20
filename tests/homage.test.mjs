import {test} from 'node:test';
import assert from 'node:assert/strict';
import {aimedVisitor,exchanges,haloSeconds,replySeconds,turnToVisitor} from '../src/homage.js';
import {inBowRange,facingVisitor,HOMAGE,VERSION,POSE,STRIDE,FRAME,DELTA,peerCount,peerState,peerPose,packPose,
 isPrayer,isBow,isEmote,actionTime,BOW_TIME,COOLDOWN,maxPrayer,prayerRanges,WAVE,SIGN} from '../src/protocol.js';
import {readPose} from '../server/pose.mjs';
import {Ensemble} from '../server/ensemble.mjs';
import {record,unpack,peerRow,chorus,selectNear} from '../src/appwrite/nearby.js';
import {sender} from '../src/appwrite/sender.js';

const person=(id,z=4,x=0)=>({id,z,x,yaw:0,pitch:0,hall:0,actor:{p:{visible:true}}});
const pos=person(1,6.5),eye={...pos,y:1.67};
const other=person(2),side=person(3,4,.69);
const pick=(p,camera=eye,pitch=-.23,visible=()=>true,range=3.2)=>
 aimedVisitor(pos,camera,0,pitch,p,range,visible);

test('a visitor is not an artwork, an untargeted emote or a trigger for the shared scores',()=>{
 assert.ok(isBow(HOMAGE)&&!isPrayer(HOMAGE)&&!isEmote(HOMAGE));
 assert.equal(actionTime(HOMAGE),BOW_TIME);
 assert.deepEqual(prayerRanges.map(x=>x.visitor),[2,2.6,3.2,3.6,4]);
 assert.ok(inBowRange(pos,other)&&facingVisitor(pos,other));
 assert.ok(!inBowRange(pos,pos)&&!facingVisitor(other,pos));
 assert.ok(!inBowRange(person(1,4,-10.5),person(2,4,-11.5)));
 assert.ok(!inBowRange(pos,person(2,2.49),prayerRanges[maxPrayer].visitor));
});

test('only the closest aimed body counts, and seats, walls, the selfie and the latest pose are respected',()=>{
 const a=person(4,5);
 for(const list of [[a,other,side],[other,side,a]])assert.equal(pick(list),a);
 assert.equal(pick([side]),null);
 assert.equal(pick([other],eye,.33),null);
 assert.equal(pick([other],eye,-.2,()=>false),null);
 assert.equal(pick([other],eye,-.2,undefined,2.49),null);
 assert.equal(pick([{...other,actor:{p:{visible:false}}}]),null);
 assert.equal(pick([{...other,into:person(2,3.2)}]),null);
 assert.equal(pick([{...other,into:person(2,4,.63)}]),null);
 assert.equal(pick([{...other,into:person(2,4,1.57)}]),null);
 assert.equal(pick([other],{...eye,z:9,y:1.04},0),null);
 assert.equal(pick([other],{...eye,z:9,y:1.64},-.07),other);
 assert.equal(pick([other],{...eye,z:9,y:1.64},-.07,p=>p!==pos),null);
 const sitting={...other,seat:1};
 assert.equal(pick([sitting],eye,.077),sitting);
 assert.equal(pick([other],eye,.077),null);
});

test('directions match screen left, right and behind even after orbiting',()=>{
 for(const yaw of [0,Math.PI/2,-Math.PI,1.18,3*Math.PI/2]){
   const project=(x,z)=>({x:eye.x+x*Math.cos(yaw)-z*Math.sin(yaw),z:eye.z-x*Math.sin(yaw)-z*Math.cos(yaw)});
   assert.equal(turnToVisitor(eye,yaw,project(-1,2)),'向左看');
   assert.equal(turnToVisitor(eye,yaw,project(1,2)),'向右看');
   assert.equal(turnToVisitor(eye,yaw,project(.08,2)),'');
   assert.equal(turnToVisitor(eye,yaw,project(-.03,-2)),'向身后转');
 }
});

test('two specific senders must return the bow once within eight seconds',()=>{
 const pairs=exchanges(),observe=(a,b,t,now=t)=>pairs.observe(a,b,t,now);
 for(const id of [0,1,-1,NaN,Infinity,'2'])assert.equal(observe(1,id,0),undefined);
 assert.equal(observe(1,2,0).paired,false);
 assert.equal(observe(1,2,.1),undefined);
 assert.equal(observe(2,3,.1).paired,false);assert.equal(observe(3,1,.2).paired,false);
 assert.equal(pairs.glow(1),undefined);assert.equal(pairs.incoming(2,2).from,1);
 assert.equal(observe(2,1,7.9).paired,true);
 assert.equal(pairs.glow(1),7.9);assert.equal(pairs.glow(2),7.9);assert.equal(pairs.glow(3),undefined);
 assert.equal(observe(2,1,7.9,8.65),undefined);assert.equal(pairs.incoming(2,8.1),null);
 pairs.prune(7.91+haloSeconds);assert.equal(pairs.glow(1),undefined);
 assert.equal(observe(4,5,15,15+replySeconds),undefined);
 assert.equal(observe(4,5,25).paired,false);
 assert.equal(observe(5,4,25+replySeconds).paired,false);
 pairs.forget(5);assert.equal(pairs.incoming(4,34),null);
 pairs.reset();assert.equal(observe(5,4,1).paired,false);
 assert.equal(observe(4,5,.93,1.1).paired,true);
});

test('a timely reply on a late poll still lights the pair without extending the input window',()=>{
 const pairs=exchanges();
 pairs.observe(10,12,0,0);
 pairs.prune(8.3);
 assert.equal(pairs.incoming(12,8.3),null);
 const reply=pairs.observe(12,10,7.75,9.2);
 assert.ok(reply.paired);assert.equal(pairs.glow(10),7.75);assert.equal(pairs.glow(12),7.75);
 pairs.reset();pairs.observe(10,12,0,0);
 assert.equal(pairs.observe(12,10,8.1,9.2).paired,false);
 assert.equal(pairs.glow(12),undefined);
});

test('an invitation can be chosen by target in a crowd, but repeated packets cannot change it',()=>{
 const pairs=exchanges();
 pairs.observe(11,4,1,1);pairs.observe(12,4,1.25,1.35);
 assert.equal(pairs.incoming(4,1.35,11).from,11);
 assert.equal(pairs.incoming(4,1.35,13).from,12);
 assert.equal(pairs.incoming(4,9.26),null);
 assert.equal(pairs.observe(11,4,1,10),undefined);
 pairs.reset();assert.equal(pairs.incoming(4,1.25),null);
});

const bytes=(pos,action,to)=>new Uint8Array(packPose(pos,action,to));
const data=msg=>new DataView(msg.buffer,msg.byteOffset,msg.byteLength);
test('directed WebSocket packets require a nonzero recipient and an exact payload length',()=>{
 assert.equal(bytes(pos,0).length,POSE);assert.equal(bytes(pos,WAVE).length,POSE);
 assert.equal(bytes(pos,HOMAGE,2).length,POSE+2);
 assert.equal(readPose(bytes(pos,HOMAGE)),null);
 assert.equal(readPose(bytes(pos,WAVE),42),null);
 const payload=bytes(pos,HOMAGE,63123);assert.equal(readPose(payload).recipient,63123);
 assert.throws(()=>bytes(pos,HOMAGE,65536),RangeError);
 for(const invalid of [payload.slice(0,-1),new Uint8Array([...payload,0]),new Uint8Array([...bytes(pos,HOMAGE),0,0])])
   assert.equal(readPose(invalid),null);
 const frame=new Uint8Array(STRIDE+1);
 frame[0]=FRAME;frame[9]=128|HOMAGE;assert.equal(peerCount(data(frame)),-1);
});

test('mixed frames preserve the other actors, cooldown and score, including the return bow',()=>{
 let t=39000;
 const world=new Ensemble({clock:()=>t});
 const add=()=>world.join({messages:[],readyState:1,bufferedAmount:0,send(m){this.messages.push(m)}},
   {v:VERSION,party:'ABCD2345'});
 const [a,b,c]=[add(),add(),add()];
 const direct=(p,at,to)=>world.receive(p,bytes(at,HOMAGE,to.id));
 const tick=ms=>{t+=ms;world.tick()};
 const back={...other,yaw:Math.PI};
 world.receive(a,bytes(pos));world.receive(b,bytes(back));world.receive(c,bytes(side));
 direct(a,pos,b);assert.equal(a.action,0,'unseen player');
 tick(125);
 direct(a,pos,a);direct(a,{...pos,yaw:Math.PI},b);direct(a,{...pos,z:8.1},b);
 assert.equal(a.action,0,'self, behind, too far');
 direct(a,pos,b);assert.equal(a.action,HOMAGE);assert.equal(a.recipient,b.id);
 world.receive(a,bytes(pos,SIGN));assert.equal(a.action,HOMAGE);
 world.receive(c,bytes(side,WAVE));tick(130);
 const msg=data(b.socket.messages.findLast(m=>m[0]===DELTA||m[0]===FRAME));
 assert.equal(peerCount(msg),2);assert.equal(msg.byteLength,1+2*STRIDE+2);
 const first=peerState(msg,1);
 const second=peerState(msg,1+STRIDE+(first.action===HOMAGE?2:0));
 const people=new Map([[first.id,first],[second.id,second]]);
 assert.equal(people.get(a.id).recipient,b.id);assert.equal(people.get(c.id).action,WAVE);
 direct(b,back,a);tick(125);assert.equal(b.recipient,a.id);assert.equal(world.total,0);
 tick(BOW_TIME);direct(a,pos,b);assert.equal(a.action,0);
 tick(COOLDOWN);world.leave(b);direct(a,pos,b);assert.equal(a.action,0);
 assert.equal(world.total,0);assert.equal(world.chorus(),undefined);
});

test('Appwrite retains forty-bit identities through a late read, without creating an altar score',()=>{
 const tag='a'.repeat(32),key='vabcdef1234',recipient=0xfedcba9876;
 const clock=1800000000000;
 const pending=sender(key,tag,{...pos},0);
 pending.queue(HOMAGE,0,recipient);
 pending.queue(WAVE,5);
 const doc={$id:key,...pending.take(20),$updatedAt:new Date(clock).toISOString()};
 assert.ok(doc.state.length<=160);
 const p=unpack(doc,tag,clock);assert.equal(p.action,HOMAGE);
 const row=peerRow(p,clock+5400),late=peerPose(...row);
 assert.equal(late.recipient,recipient);assert.equal(late.action,HOMAGE);assert.equal(late.age,5420);
 assert.equal(peerRow(p,clock+8100)[7],0);
 let events=0;chorus(()=>events++)(p,clock);assert.equal(events,0);
 assert.equal(pending.take(3500),null,'no extra idle writes');
 const crowd=[...Array.from({length:15},(_,i)=>({...person(50+i,3.9+i%4,(i%5)+2),key:'v'+i})),{...p,friend:false}];
 const chosen=selectNear(other,crowd,new Set(),true,recipient,clock+5400);
 assert.ok(chosen.size<=8&&chosen.has(key));
 for(const invalid of [0,-1,0xabcdef1234,0x10000000000,2.3]){
   const bad={...doc,...record(key,tag,2,pos,0,0,HOMAGE,2,0,invalid)};
   assert.equal(unpack(bad,tag,clock),undefined);
 }
});
