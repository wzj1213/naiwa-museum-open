import test from 'node:test';
import assert from 'node:assert/strict';
import {sender} from '../src/appwrite/sender.js';
import {peerRow,unpack} from '../src/appwrite/nearby.js';
import {peerPose} from '../src/protocol.js';
import {interpolate,track} from '../src/peer-motion.js';
import {body,moveBody} from '../src/locomotion.js';
import {post,radius,solids} from '../src/layout.js';

const key='v0000000001',tag='a'.repeat(32);
const p95=values=>values.sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1];

// Virtual sender and 30 fps receiver. Offset input edges relative to the
// network and render clocks, and use the game's actual acceleration curve.
function run(fps,here,phase,reverse=false,jitter=false,frames=true){
 const pos={x:-6,z:5,yaw:0,pitch:.1,seat:0};
 const player=body(),source=sender(key,tag,pos,0,()=>0);
 const start=1820+(phase*17)%751,stop=start+2480+(phase*139)%750;
 const queue=[],lag=[];
 let resume=0,pump=0,draw=0,frame=0,previous=0,seq=0,packets=0;
 let remote,stopPacket=false,startSeen,stopSeen,overshoot=0,furthest=-6;
 for(let t=0;t<stop+2300;t+=4){
   let edge=false;
   if(t>=frame){
     frame+=1000/fps;
     const side=t<start?0:t<stop?1:reverse?-1:0;
     moveBody(player,pos,{side,forward:0,run:false},(t-previous)/1000);
     if(frames)edge=source.frame(t);
     previous=t;furthest=Math.max(furthest,pos.x);
   }
   if(edge||t>=pump||t===resume){
     source.sample(t);
     if(t>=resume){
       const doc=source.take(t,here);
       if(doc){
         const ack=jitter?132+4*((phase+packets*19)%37):260;
         resume=t+ack;
         const deliver=resume+(jitter?20+((phase*11+packets*67)%115):80);
         const row=unpack({...doc,$id:key,$updatedAt:new Date(resume).toISOString()},tag,deliver);
         assert.ok(row);queue.push({deliver,row:peerRow(row,deliver)});packets++;
       }
     }
     if(t>=pump)pump=t+(source.moving?40:80);
   }
   while(queue.length&&queue[0].deliver<=t){
     const {row}=queue.shift(),m=row[9],next=peerPose(...row);
     assert.ok(m.seq>seq);seq=m.seq;
     if(!remote)remote={...next,from:next,into:next,sample:m,at:t*.001};
     else track(remote,next,t*.001,650,m);
     if(t>=stop&&(reverse?m.vx<0:!m.vx))stopPacket=true;
   }
   if(t<draw||!remote)continue;
   draw+=1000/30;
   const old=remote.x,moving=interpolate(remote,t*.001);
   if(!startSeen&&remote.x+6>=.05)startSeen=t-start;
   if(t>start+1400&&t<stop)lag.push(1000*(pos.x-remote.x)/3.96);
   if(t>=stop){
     overshoot=Math.max(overshoot,remote.x-furthest);
     if(!stopSeen&&stopPacket&&(reverse?remote.x<old-.005:!moving&&Math.abs(remote.x-pos.x)<.035))stopSeen=t-stop;
   }
 }
 assert.ok(startSeen>0&&stopSeen>0&&lag.length);
 return {startSeen,stopSeen,lag,overshoot,packets};
}

test('rendered starts and stops reach partners sooner without an extra write burst',()=>{
 const trial=frames=>Array.from({length:40},(_,i)=>run(60,30,i,false,false,frames));
 const median=(list,key)=>list.map(r=>r[key]).sort((a,b)=>a-b)[list.length>>1];
 const on=trial(true),timer=trial(false);
 assert.ok(median(on,'startSeen')<450);
 assert.ok(median(on,'stopSeen')<555);
 assert.ok(p95(on.map(r=>r.packets))<=p95(timer.map(r=>r.packets)));
});
test('a 20–30 person hall keeps motion responsive even with low FPS and bounded writes',()=>{
 for(const fps of [15,20,30,60])for(const size of [20,30]){
   const data=Array.from({length:40},(_,i)=>run(fps,size,i));
   const high=key=>p95(data.flatMap(s=>s[key]));
   const where=fps+' fps, '+size+' visitors';
   assert.ok(high('lag')<660,where+' steady lag '+high('lag'));
   assert.ok(high('startSeen')<560,where+' start '+high('startSeen'));
   assert.ok(high('stopSeen')<800,where+' stop '+high('stopSeen'));
   assert.ok(high('overshoot')<.38,where+' overshoot '+high('overshoot'));
   assert.ok(high('packets')<=9,where+' writes '+high('packets'));
 }
});

test('direction reversals and variable packet timing converge without consuming a backlog',()=>{
 for(const reverse of [true,false]){
   const data=Array.from({length:72},(_,i)=>run([15,30,60][i%3],30,i,reverse,true));
   assert.ok(p95(data.map(d=>d.stopSeen))<870);
   assert.ok(p95(data.flatMap(d=>d.lag))<750);
   assert.ok(p95(data.map(d=>d.overshoot))<.55);
 }
});

test('confident prediction is bounded and cannot cut through a column or move a seat',()=>{
 const a={x:0,z:4,yaw:0,pitch:0,seat:0,crouch:0,lift:0},b={...a,x:2.56};
 const peer=()=>({...a,into:a,from:a,at:0,sample:{seq:1,at:0,vx:4,vz:0,lag:30}});
 const motion={seq:2,at:640,vx:4,vz:0,lag:60};
 const free=peer();
 track(free,b,.64,650,motion);interpolate(free,4);
 assert.ok(free.x>b.x+.86&&free.x<=b.x+2.55001);assert.equal(free.into.x,b.x);
 const otherMuseum=peer();
 track(otherMuseum,b,.64,650,motion,(x,z,r)=>x+r<3.5);interpolate(otherMuseum,4);
 assert.ok(otherMuseum.x>b.x&&otherMuseum.x+radius<=3.501);
 const length=solids.length;
 try{
   post(4,4,.16);
   const hit=peer();
   track(hit,b,.64,650,motion);
   for(let i=0;i<160;i++){
     interpolate(hit,.64+i/60);assert.ok(hit.x<=4-radius-.16+.001);
   }
   assert.ok(hit.x>b.x);assert.equal(hit.into.x,b.x);
   track(hit,{...b,seat:1},4,650,{...motion,seq:3,at:1280});
   interpolate(hit,6);assert.equal(hit.x,b.x);assert.equal(hit.lead,0);
 }finally{solids.length=length}
});
