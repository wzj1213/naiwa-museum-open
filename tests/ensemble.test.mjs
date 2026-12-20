import test from 'node:test';
import assert from 'node:assert/strict';
import {Ensemble} from '../server/ensemble.mjs';
import {VERSION,MAX_FRIENDS,WAVE,LAUGH,SIGN,actionTime,EMOTE_GAP,BOW_TIME,REPLY_MS,COOLDOWN,FRAME,DELTA,PRAYERS,
 SITES,STRIDE,POSE,canPray,peerState,packPose,arrivalPose,ENTRANCES} from '../src/protocol.js';

function museum(near=10){
 let clock=15000;
 const world=new Ensemble({clock:()=>clock,near});
 const add=(party='',lite=false)=>{
   const socket={frames:[],readyState:1,bufferedAmount:0,send(data){this.frames.push(data)},terminate(){this.readyState=3}};
   const p=world.join(socket,{v:VERSION,party,lite});
   if(p)p.welcome=JSON.parse(socket.frames.shift());
   return p;
 };
 function move(p,x,z,action=0,yaw=.37,pitch=-.11){
   return world.receive(p,Buffer.from(packPose({x,z,yaw,pitch},action)));
 }
 const tick=(time=125)=>{clock+=time;world.tick()};
 const frames=(p,type)=>p.socket.frames.filter(f=>f[0]===type);
 const last=(p,type)=>frames(p,type).at(-1);
 function unpack(p,type=FRAME){
   const msg=last(p,type);
   const src=new DataView(msg.buffer,msg.byteOffset,msg.byteLength);
   const result=[];
   for(let j=1;j<msg.length;j+=STRIDE)result.push(peerState(src,j));
   return result;
 }
 return {world,add,move,tick,frames,last,unpack};
}

test('the welcome message tells new visitors the current museum time',()=>{
 const {add,tick}=museum();
 assert.equal(add().welcome.epoch,15000);
 tick(1250);
 assert.equal(add().welcome.epoch,16250);
});

test('half-step dispatch sends movement once and does not advance attendance or gestures',()=>{
 const {world,add,move,tick,frames,unpack}=museum();
 const a=add(),b=add();
 move(a,0,4);move(b,3,4);tick();
 const step=world.step;
 move(b,3.5,4,SIGN);world.motion();
 assert.equal(unpack(a,DELTA)[0].x,3.5);
 assert.equal(unpack(a,DELTA)[0].action,SIGN);
 assert.equal(world.step,step);
 world.motion();move(b,3.5,4);world.motion();tick();
 assert.equal(frames(a,DELTA).length,1);
 assert.equal(frames(b,DELTA).length,0);
});

test('a busy or lagging viewer stays on the normal clock without losing the next pose',()=>{
 const {world,add,move,tick,frames,unpack}=museum();
 const a=add(),b=add();
 move(a,0,4);move(b,3,4);tick();
 a.socket.bufferedAmount=10000;move(b,3.1,4);world.motion();
 assert.equal(a.lag,0);assert.equal(frames(a,DELTA).length,0);
 tick();assert.equal(a.lag,1);
 a.socket.bufferedAmount=0;move(b,3.4,4);world.motion();
 assert.equal(a.lag,1);tick();assert.equal(unpack(a)[0].x,3.4);
 for(let j=0;j<127;j++)add();
 move(b,3.6,4);world.motion();
 assert.equal(frames(a,DELTA).length,0);
 tick();assert.equal(unpack(a,DELTA)[0].x,3.6);
});

test('pose encoding handles negative coordinates, pitch and wraparound',()=>{
 const {add,move,tick,unpack}=museum();const a=add(),b=add();
 assert.equal(packPose({x:0,z:0,yaw:0,pitch:0}).byteLength,POSE);
 move(a,-4,2);move(b,-7.21,-3.28,WAVE,-.5,-.52);tick();
 const [peer]=unpack(a);
 assert.equal(peer.id,b.id);assert.equal(peer.x,-7.21);assert.equal(peer.z,-3.28);
 assert.equal(peer.action,WAVE);assert.equal(peer.friend,false);assert.equal(peer.age,120);
 assert.ok(Math.abs(peer.yaw+.5-2*Math.PI)<.013&&Math.abs(peer.pitch+.52)<.007);
});
test('a stationary visitor generates no redundant positions',()=>{
 const {add,move,tick,frames,unpack}=museum();const a=add(),b=add(),c=add();
 move(a,1,4);move(b,3,5);move(c,-5,3);tick();tick(1000);
 assert.equal(frames(a,FRAME).length,1);assert.equal(frames(a,DELTA).length,0);
 move(b,3,5.16);tick();
 const changed=unpack(a,DELTA);
 assert.equal(changed.length,1);assert.equal(changed[0].id,b.id);
});
test('one museum, optional priority companions and an eight-person party ceiling',()=>{
 const {world,add,move,tick,unpack}=museum();
 const code='ABCD3456';
 const group=Array.from({length:MAX_FRIENDS},(_,i)=>add(code,!i));
 const guest=add(code),other=add('ABCDEFGH');
 assert.equal(guest.welcome.full,true);assert.equal(guest.party,'');
 const [a,...friends]=group;
 for(const p of friends)move(p,-20,1);
 move(a,8,6);move(guest,10,3);move(other,10,6);
 tick();
 const nearby=unpack(a);
 assert.equal(nearby.length,8);assert.equal(nearby.filter(q=>q.friend).length,7);
 assert.ok(nearby.some(p=>!p.friend&&p.x===10));assert.equal(world.members.size,10);
 assert.deepEqual(world.halls,[3,7,...Array(16).fill(0)]);
 world.leave(friends[1]);tick();assert.ok(!unpack(a).some(q=>q.id===friends[1].id));
 for(const p of group)world.leave(p);
 assert.equal(world.groups.has(code),false);
 assert.equal(world.members.size,2);assert.equal(world.halls[1],0);
});
test('520 simultaneous arrivals are spread out and adjacent duplicates are filtered',()=>{
 const {add,move,tick,unpack,world}=museum();
 const crowd=Array.from({length:520},()=>add());
 for(const p of crowd){
   const point=arrivalPose(p.welcome.slot,16/9)||{x:6.56,z:7.69};
   assert.equal(canPray({...point,yaw:point.yaw??.307},1),false);move(p,point.x,point.z);
 }
 assert.equal(new Set(crowd.map(p=>p.welcome.slot)).size,ENTRANCES);
 assert.ok(Math.max(...world.slots)-Math.min(...world.slots)<=1);tick();
 for(const p of crowd){
   const peers=unpack(p);
   assert.ok(peers.length>0&&peers.length<=10);
   assert.equal(peers.length,new Set(peers.map(q=>q.x+'-'+q.z)).size);
   assert.ok(peers.every(o=>o.id!==p.id));
 }
 for(const p of crowd)world.leave(p);
 assert.ok(world.cells.every(cell=>!cell.length));assert.ok(world.slots.every(n=>n===0));
 assert.equal(add().welcome.slot,0);
});
test('the same altar combines distinct voices, expires them, and enforces cooldown',()=>{
 const {add,move,tick,last,world}=museum();
 const a=add(),b=add(),c=add();
 move(a,.56,2.01,1);move(a,.56,2.01,1);move(b,1,1.88,1);move(c,-24,4,1);
 tick();tick();let msg=last(a,PRAYERS);
 assert.equal(msg.length,12);assert.equal(msg.readUInt16LE(6),2);
 assert.equal(msg.readUInt32LE(8),2);assert.equal(world.total,2);
 tick(BOW_TIME);assert.equal(a.action,0);move(a,.56,2.01,1);assert.equal(world.total,2);
 tick(Math.max(REPLY_MS,COOLDOWN)-BOW_TIME);
 move(a,.56,2.01,1);move(c,-26,4,7,Math.PI/2);
 tick();tick();msg=last(b,PRAYERS);
 assert.equal(msg.readUInt16LE(6),1);assert.equal(msg.readUInt16LE(13),1);
 assert.equal(msg.readUInt32LE(1),4);assert.equal(msg[12],7);
 assert.equal(SITES.length,144);assert.equal(world.prayers[6].total,1);
});
test('invalid inputs never move a visitor and typing the wrong version cannot join',()=>{
 const {world,add,move}=museum();
 assert.equal(world.join({},null),null);
 assert.equal(world.join({},{v:999,party:''}),null);
 assert.equal(add('A BAD CODE'),null);
 const a=add();
 assert.equal(world.receive(a,Buffer.alloc(4)),false);
 assert.equal(move(a,46,29),false);assert.equal(move(a,2,4,145),false);
 const invalid=Buffer.from(packPose({x:2,z:4,yaw:.45,pitch:0}));invalid.writeInt8(126,5);
 assert.equal(world.receive(a,invalid),false);assert.equal(a.active,false);
 assert.equal(move(a,2,4,0,.45,Math.PI/2),true);
 assert.equal(a.pitch,119);
 let allowed=0;
 for(let i=0;i<65;i++)if(move(a,6,6))allowed++;
 assert.ok(allowed>0&&allowed<29);
});
test('a slow consumer gets a fresh roster after draining, or is disconnected',()=>{
 const {add,move,tick,frames,unpack}=museum();
 const a=add(),b=add();
 move(a,1,4);move(b,3,5);tick();
 a.socket.bufferedAmount=9000;move(b,4,4);tick();tick();
 assert.equal(frames(a,FRAME).length,1);
 a.socket.bufferedAmount=0;tick();assert.equal(unpack(a)[0].x,4);
 a.socket.bufferedAmount=9000;for(let k=0;k<80;k++)tick();
 assert.equal(a.socket.readyState,3);
});

test('a prayer requires a close facing pose, without consuming a cooldown on rejection',()=>{
 const {world,add,move,tick,unpack}=museum();
 const a=add(),b=add();
 move(b,.6,1.78);
 move(a,6.56,7.69,1,.635,.11);  // Entrance
 move(a,-.94,5.21,1,0,.25);      // Outside pool edge zone
 move(a,-.94,2.21,1,Math.PI);   // Back turned
 move(a,-.94,-.5,1,0);         // Inside the pool
 move(a,6.55,-5.43,2,0);       // Beyond the longest painting preset
 move(a,6.55,-9.24,2,-1.5);    // Close but facing away
 assert.equal(world.total,0);
 assert.equal(a.action,0);
 tick();assert.equal(unpack(b)[0].action,0);
 move(a,-.94,2.04,1,Math.PI*2,.21);
 assert.equal(world.total,1);assert.equal(a.action,1);
 assert.equal(canPray({x:6.532,z:-6.96,yaw:0},2),true);
 assert.equal(canPray({x:6.532,z:-6.94,yaw:0},2),false);
 assert.equal(canPray({x:-.94,z:1.96,yaw:Math.PI/5},1),false);
 assert.equal(canPray({x:-.94,z:1.96,yaw:NaN},1),false);
 assert.equal(canPray({x:6.55,z:-12.1,yaw:Math.PI},2),false);
});

test('new gestures are visible to nearby visitors without taking a prayer or changing packet sizes',()=>{
 const {world,add,move,tick,unpack,frames}=museum();
 const a=add('ABCDEF23'),b=add('ABCDEF23');
 move(b,2,1.78);
 assert.equal(move(a,-.94,4.88,SIGN,0),true);
 tick(120);
 const first=unpack(b)[0];
 assert.equal(first.action,SIGN);assert.equal(first.age,120);assert.equal(first.friend,true);
 assert.equal(POSE,8);assert.equal(STRIDE,11);
 move(a,-.94,4.88,LAUGH,0); // Prevent gesture spam.
 assert.equal(a.action,SIGN);
 tick(EMOTE_GAP);
 move(a,-.94,4.88,LAUGH,0);tick(200);
 assert.equal(unpack(b,DELTA)[0].action,LAUGH);
 assert.equal(frames(b,PRAYERS).length,0);
 assert.equal(world.total,0);
 tick(actionTime(LAUGH)-200);
 assert.equal(a.action,0);
 assert.equal(unpack(b,DELTA)[0].action,0);
 move(a,-.94,4.88,1,0); // 3.70 metres beyond the plinth
 assert.equal(a.action,1);assert.equal(world.total,1);
 tick(500);move(a,-.94,4.88,LAUGH,0);assert.equal(a.action,1);
 tick(BOW_TIME);
 move(a,-.94,4.88,SIGN,0);
 assert.equal(a.action,SIGN);assert.equal(world.total,1);
 assert.equal(move(a,-.94,4.88,252,0),false);
});
