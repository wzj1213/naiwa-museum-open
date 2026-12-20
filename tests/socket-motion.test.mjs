import test from 'node:test';
import assert from 'node:assert/strict';
import {socketMotion} from '../src/socket-motion.js';
import {HOMAGE,SIGN,SYNC_MS} from '../src/protocol.js';
import {readPose} from '../server/pose.mjs';

function player(){
 let t=0,task,blocked=false,hidden=false;
 const pos={x:4,z:3,yaw:0,pitch:0},sent=[];
 const motion=socketMotion(pos,bytes=>{
   if(blocked)return false;
   sent.push({t,bytes});return true;
 },{
   now:()=>t,hidden:()=>hidden,
   later:(fn,ms)=>{assert.equal(task,undefined);task={fn,due:t+ms};return task},
   cancel:()=>{task=undefined}
 });
 const advance=ms=>{
   const end=t+ms;
   while(task&&task.due<=end){
     const {fn,due}=task;task=undefined;t=due;fn();
   }
   t=end;
 };
 motion.send(0,true);
 return {pos,sent,motion,advance,scheduled:()=>!!task,block:v=>{blocked=v},hide:v=>{hidden=v}};
}
test('no idle timer, first stride is immediate, a stop flushes even without another render',()=>{
 const {pos,sent,motion,advance,scheduled}=player();
 advance(908);motion.sample();assert(!scheduled());
 pos.z-=.01;motion.sample();
 assert.equal(sent.at(-1).t,908);
 for(let i=0;i<11;i++){advance(10);pos.z-=.02;motion.sample()}
 assert(scheduled());assert.equal(sent.length,2);
 advance(200);assert.equal(sent.length,3);assert(!scheduled());
 assert.equal(readPose(sent.at(-1).bytes).z,2.77);
 pos.z+=.0001;motion.sample();assert.equal(sent.length,3);
});
test('continuous motion stays at the original packet budget, including turns and jumps',()=>{
 for(const hz of [20,60,120]){
   const {pos,sent,motion,advance}=player();
   for(let i=0;i<2*hz;i++){
     advance(1000/hz);pos.yaw+=.05;pos.lift=.36*Math.abs(Math.sin(i));motion.sample();
   }
   advance(500);
   for(let i=1;i<sent.length;i++)assert(sent[i].t-sent[i-1].t>=SYNC_MS-.001);
   assert(sent.length<=18&&sent.length>=16);
   assert.equal(readPose(sent.at(-1).bytes).altitude,Math.round(pos.lift*100));
 }
});
test('a directed action supersedes the queued pose, preserves its addressee and never replays',()=>{
 const {pos,sent,motion,advance,scheduled}=player();
 advance(32);pos.x+=.34;motion.sample();assert(scheduled());
 assert(motion.send(HOMAGE,true,33));assert(!scheduled());
 advance(250);motion.sample();assert.equal(sent.length,2);
 const packet=readPose(sent.at(-1).bytes);
 assert.equal(packet.recipient,33);assert.equal(packet.action,HOMAGE);assert.equal(packet.x,4.34);
});
test('congestion retries only the latest position, cancellation and hiding silence the sender',()=>{
 const {pos,sent,motion,advance,block,hide}=player();
 block(true);pos.x+=.08;assert(!motion.send(SIGN,true));
 advance(180);pos.x+=.3;block(false);advance(150);
 const packet=readPose(sent.at(-1).bytes);
 assert.equal(packet.x,4.38);assert.equal(packet.action,0);
 pos.x+=.1;motion.sample();hide(true);advance(250);assert.equal(sent.length,2);
 hide(false);motion.send(0,true);pos.x+=.2;motion.sample();motion.clear();
 advance(400);assert.equal(sent.length,3);
});
