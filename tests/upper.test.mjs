import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hallOf,inside,seats,seatAt,hallCount} from '../src/rooms.js';
import {newSites,deck,stair,floorAt,hallLevel,statuary} from '../src/upper.js';
import {VERSION,POSE,STRIDE,SITES,LAUGH,HOMAGE,FRAME,BY_KEY,packPose,peerCount,peerState,peerPose,
  inBowRange,canPray,withinReach,OFFSET,SEATED} from '../src/protocol.js';
import {zones,walk,route,clear,block,solids,rayIsClear} from '../src/layout.js';
import {PerspectiveCamera} from 'three';
import {followView} from '../src/follow-view.js';
import {body,pathTo,follow} from '../src/locomotion.js';
import {record,unpack,peerRow} from '../src/appwrite/nearby.js';
import {readPose} from '../server/pose.mjs';
import {Ensemble} from '../server/ensemble.mjs';
import {works} from '../src/collection.js';
import {closeBy} from '../src/encounters.js';
import {sharedClock,DAY_MS} from '../src/hours.js';
import {track,interpolate} from '../src/peer-motion.js';

const player=(x,z,level=0)=>({x,z,level,yaw:0,pitch:.01,lift:0,crouch:0});
const wire=(p,action=0,id=0)=>new Uint8Array(packPose(p,action,id));
test('18 halls, 144 unique works and 16 genuine turntables share one registry',()=>{
 assert.equal(hallCount,zones.length);assert.equal(hallCount,18);
 assert.equal(works.length,144);assert.equal(works.filter(w=>w.figure).length,16);
 assert.equal(statuary.size,12);
 assert.equal(newSites.length,36);
 assert.equal(SITES[107].key,'watch');
 assert.equal(SITES[108].key,'nuncio');
 assert.equal(SITES.length,BY_KEY.size);
 assert.equal(BY_KEY.size,works.length);
 assert.ok(SITES.length<HOMAGE);
 for(const work of works){
   const site=BY_KEY.get(work.id);
   assert.equal(work.level,site.level,work.id);assert.equal(work.hall,site.hall);
   if(site.code<=108)continue;
   assert.ok(work.note.length>=18&&work.reply.length>5,work.id);
   if(work.figure){
     const image=readFileSync(new URL('../art/'+work.id+'.webp',import.meta.url));
     assert.equal(image.toString('ascii',8,12),'WEBP');
   }
 }
});
test('a walk around either stair is continuous at every tread in either direction',()=>{
 for(const side of [-1,1]){
   const radius=(stair.inner+stair.outer)/2;
   const p=player(side*(stair.x-2),stair.z+radius);
   walk(p,side*2,0);
   const n=stair.steps*6;
   for(let j=1;j<=n*2;j++){
     const i=j>n?2*n-j:j,a=i*Math.PI/n,y=floorAt(p);
     walk(p,side*(stair.x+radius*Math.sin(a))-p.x,stair.z+radius*Math.cos(a)-p.z);
     assert.ok(Math.abs(y-floorAt(p))<.03);
     assert.ok(Math.abs(floorAt(p)-i*deck/n)<.0001);
     assert.equal(hallOf(p.x,p.z,p.level),side<0?16:17);
     const remote=readPose(wire(p));
     assert.ok(remote);assert.ok(Math.abs(floorAt(remote)-floorAt(p))<.01);
     assert.equal(remote.level,hallLevel(remote.hall,remote.z));
   }
   assert.equal(p.level,0);
 }
});
test('routes between overlapped areas pass through a stair, including at low frame rates',()=>{
 for(const start of [zones[0],zones[13]]){
   const goal=start===zones[0]?zones[13]:zones[0];
   const r=route(start,goal);assert.ok(r.length>3);
   assert.ok(r.some(q=>Math.abs(q.x)>40&&Math.abs(q.z-22)<.5));
   for(const dt of [1/15,1/60]){
     const actor={...start},legs=body(),path=pathTo(actor,r);
     for(let j=0;!path.done&&j<6000;j++){
       const before=floorAt(actor);
       follow(path,actor,dt,1,legs);
       assert.ok(Math.abs(floorAt(actor)-before)<.121);
       assert.ok(path.blocked<.25);
     }
     assert.ok(path.done);
     assert.ok(Math.hypot(actor.x-goal.x,actor.z-goal.z)<.04);
     assert.equal(actor.level,goal.level||0);
   }
 }
});
test('upper rim, gallery bridge, stair opening and lower walls cannot bleed across floors',()=>{
 assert.ok(!inside(0,0,0,1));assert.ok(!inside(-18,-1,0,1));
 assert.ok(inside(0,0));assert.ok(inside(-18,10.8,0,1));
 assert.ok(!inside(-34,5));assert.ok(inside(-34,5,0,1));
 assert.ok(!readPose(wire(player(0,0,1))));assert.ok(!readPose(wire(player(38,1,0))));
 const balcony=player(0,10.5,1);
 walk(balcony,0,-9,.77);
 assert.ok(balcony.z>8.85);assert.equal(balcony.level,1);
 const p=player(20,11.1,0);
 block(20,11.1,1,1);
 assert.ok(!clear(p.x,p.z));assert.ok(clear(p.x,p.z,.315,false,1));
 solids.length=0;
 for(const s of seats){
   assert.equal(seatAt(s.x,s.z,s.level),s);
   assert.equal(seatAt(s.x,s.z,1-s.level),undefined);
   const payload=wire({...s,level:1-s.level,pitch:0,seat:s.id});
   assert.equal(payload[7],SEATED);assert.equal(readPose(payload),null);
 }
});
test('overlapping visitors cannot bow, pass on laughter or read a picture through the floor',()=>{
 const lower=player(-7.63,10.75),upper=player(-9.01,10.75,1);
 const art=BY_KEY.get('psyche');lower.yaw=upper.yaw=Math.PI/2;
 assert.equal(inBowRange(lower,upper),false);assert.equal(closeBy(lower,upper),false);
 assert.ok(canPray(lower,art.code));assert.ok(!canPray(upper,art.code));
 assert.equal(readPose(wire(upper,art.code)).action,0);
 assert.equal(withinReach(art,upper.x,upper.z,art,undefined,upper.level),false);
 const site=BY_KEY.get('nuncio'),visitor=player(-20,10.76,1);
 assert.ok(canPray(visitor,site.code));assert.ok(!canPray({...visitor,level:0},site.code));
});
test('WebSocket and Appwrite retain all eight action bits, negative metres, seats and the floor',()=>{
 const clock=Date.now(),world=new Ensemble({clock:()=>clock});
 const enter=()=>world.join({frames:[],readyState:1,bufferedAmount:0,send(m){this.frames.push(m)}},{party:'ABCD2345',v:VERSION});
 const a=enter(),b=enter();
 const site=BY_KEY.get('oath');
 assert.ok(site.code>127);
 const p=player(site.x-3.2,site.z,1);p.yaw=-Math.PI/2;
 const q=player(-38.8,4,1);
 assert.equal(wire(p).length,POSE);assert.equal(readPose(wire(p,site.code)).action,site.code);
 assert.ok(world.receive(a,wire(p,site.code)));assert.ok(world.receive(b,wire(q,LAUGH)));world.tick();
 assert.equal(world.prayers[site.code-1].total,1);assert.equal(world.halls[15],1);
 const packet=b.socket.frames.find(m=>m[0]===FRAME),data=new DataView(packet.buffer,packet.byteOffset,packet.byteLength);
 assert.equal(packet.length,1+STRIDE);assert.equal(peerCount(data),1);
 const peer=peerState(data,1);
 assert.equal(peer.level,1);assert.equal(peer.friend,true);assert.equal(peer.action,site.code);
 assert.equal(peer.x,Math.round(p.x*100)/100);assert.equal(peer.z,Math.round(p.z*100)/100);
 for(const [pos,action] of [[p,site.code],[q,LAUGH],[{...seats.at(-1),pitch:.1,seat:120},0]]){
   const key='v0afed11234',party='d'.repeat(32);
   const doc={...record(key,party,1,pos,0,0,action,1,0),$id:key,$updatedAt:new Date(clock).toISOString()};
   const decoded=unpack(doc,party,clock);
   assert.ok(decoded);assert.equal(decoded.level,1);
   const payload=peerRow(decoded,clock);
   assert.ok(payload[1]>=OFFSET/2);
   const visitor=peerPose(...payload);
   assert.equal(visitor.level,1);assert.equal(visitor.seat,pos.seat||0);
   assert.equal(visitor.x,Math.round(pos.x*100)/100);assert.equal(visitor.action,action);
   assert.equal(unpack({...doc,hall:0},party,clock),undefined);
 }
});
test('a remote visitor interpolates across the middle tread without rising by six metres',()=>{
 const p=player(42.3,22.3),q=player(42.3,21.7,1);
 const remote={...p,at:0,from:p,into:p};
 track(remote,q,.125);
 let y=floorAt(remote);
 for(let i=0;i<=16;i++){
   interpolate(remote,.125+i*.01);
   assert.ok(Math.abs(y-floorAt(remote))<.05);
   y=floorAt(remote);
 }
 assert.equal(remote.level,1);assert.ok(y>3&&y<3.2);
});
test('the hourly organ plays once on the shared clock and never on a resync',()=>{
 const hour=DAY_MS/24;
 let now=1800000000000+hour-151;
 const timer=sharedClock(()=>now,()=>now);
 assert.ok(!timer.sample().organ);now+=200;
 // A continuous clock-face read must never consume the chime event.
 assert.ok(Math.abs(timer.hour-(1+49/hour))<.000001);
 const first=timer.sample();assert.equal(first.organ,true);assert.equal(first.ring,false);
 assert.ok(!timer.sample().organ);timer.sync(now+hour*7);
 assert.ok(!timer.sample().organ);
 now+=hour*2;
 assert.ok(!timer.sample().organ);
});

test('the tour follows the centre tread in both directions and the camera anticipates the turn',()=>{
 for(const side of [-1,1])for(const reverse of [false,true]){
   const downstairs=player(side*32,27.4),upstairs=player(side*33.5,16.5,1);
   const pos=reverse?upstairs:downstairs;
   pos.yaw=side*-Math.PI/2;
   const end=reverse?downstairs:upstairs;
   const path=pathTo(pos,route(pos,end)),legs=body();
   const view=followView(pos,{third:true,distance:3.32,pace:1},{matches:false});
   const camera=new PerspectiveCamera(60,1.72,.09,210),offset={x:0,y:0,z:0,zoom:1};
   let onBend=0;
   for(let i=1;i<1800&&!path.done;i++){
     for(let sub=0;sub<3&&!path.done;sub++)follow(path,pos,1/120,1,legs);
     view.align();
     const y=camera.position.y,previous={...pos},along=path.along;
     view.aim(camera,offset,legs,100+i*25,false,path);
     assert.equal(path.along,along);assert.deepEqual(pos,previous);
     if(Math.abs(pos.x)<=stair.x+.3)continue;
     const r=Math.hypot(Math.abs(pos.x)-stair.x,pos.z-stair.z);
     assert.ok(Math.abs(r-(stair.inner+stair.outer)/2)<.08);
     assert.ok(Math.abs(y-camera.position.y)<.19);onBend++;
   }
   assert.ok(path.done&&onBend>80);assert.equal(pos.level,end.level);
 }
});
test('a first-floor painting cannot occlude the lens on the bridge and vice versa',()=>{
 const n=solids.length;
 try{
   const eye={x:21,z:11},art={x:17,z:11};
   block(19,11,.34,1,0,'panel',0);
   assert.ok(!rayIsClear(eye,art,0));assert.ok(rayIsClear(eye,art,1));
   block(18,11,.34,1,0,'gallery',1);
   assert.ok(!rayIsClear(eye,art,1));
 }finally{solids.length=n}
});
