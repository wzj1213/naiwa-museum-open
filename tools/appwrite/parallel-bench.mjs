// Run the fixture and four groups of browsers on separate event loops.
// Each pair spans workers and floors. No production traffic or credentials.
import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {monitorEventLoopDelay} from 'node:perf_hooks';
import {setTimeout as wait} from 'node:timers/promises';
import {packedClients} from './packed.mjs';
import {crowdPlan} from './crowd-plan.mjs';
import {localAppwrite} from './local.mjs';
import {hallOf} from '../../src/rooms.js';

const plan=crowdPlan(true),groups=4;
const lag=monitorEventLoopDelay({resolution:20});
const stalled=()=>Math.round(lag.max/1e6);
const staggered=process.argv.includes('--staggered');

async function browsers(){
 const {group,config}=workerData;
 const people=[],loaded=await packedClients(plan.n/groups);
 let started=0,peak=0,timer,report,last='';
 const update=()=>{
   const now=Date.now()-started;
   for(const v of people)plan.move(v.i,v.pos,now);
 };
 function publish(){
   const total=f=>people.filter(f).length;
   const stats={active:total(v=>v.friend&&v.deltas),waves:total(v=>v.wave),
     accurate:total(v=>v.all===plan.n&&v.here===plan.headcount(v.i)),peak,stall:stalled()};
   const value=JSON.stringify(stats);
   if(value!==last){last=value;parentPort.postMessage(stats)}
 }
 function enter(){
   lag.enable();started=Date.now();
   for(const [index,kit] of loaded.kits.entries()){
     const i=group+groups*index,pos={seat:0,pitch:.1};
     plan.move(i,pos,0);
     const v={i,pos,kit};
     people.push(v);
     v.link=kit.visit({pos,party:plan.party(i),spread:staggered?8000:2400,
       open:()=>kit.openAppwrite(config),hidden:()=>false,
       fail:reason=>parentPort.postMessage({error:reason}),
       busy:()=>assert.fail('no seat request expected'),bow:()=>assert.fail('no prayers expected'),
       receive(msg){
         if(msg.full){
           v.all=msg.number;v.here=msg.here;v.friend=msg.peers.some(r=>r[6]);
           peak=Math.max(peak,msg.peers.length);
           assert.ok(peak<=10);
         }else v.deltas=true;
         for(const row of msg.peers){
           const p=kit.peerPose(...row);
           if(!p.friend){assert.equal(hallOf(p.x,p.z,p.level),plan.hall(i));continue}
           assert.notEqual(p.level,pos.level||0);
           if(p.action===kit.WAVE)v.wave=true;
         }
       }
     });
   }
   timer=setInterval(update,40);
   report=setInterval(publish,125);
 }
 parentPort.on('message',cmd=>{
   if(cmd==='enter')enter();
   if(cmd==='wave')for(const v of people)assert.ok(v.link.send(v.kit.WAVE));
   if(cmd==='leave'){
     lag.disable();clearInterval(report);clearInterval(timer);
     for(const v of people)v.link.close();
     publish();loaded.dispose();parentPort.postMessage({closed:true});
   }
 });
 parentPort.postMessage({ready:true});
}

async function simulate(){
 const fixture=await localAppwrite({latency:110});
 const statuses=[],workers=[],errors=[];
 const send=cmd=>workers.forEach(w=>w.postMessage(cmd));
 let leaving=false;
 function leave(){
   if(!leaving){leaving=true;send('leave')}
 }
 const count=key=>statuses.reduce((sum,s)=>sum+(s[key]||0),0);
 async function until(label,timeout,check){
   const end=Date.now()+timeout;
   while(!check()){
     assert.deepEqual(errors,[]);
     if(Date.now()>end)throw Error(label+' '+JSON.stringify({statuses,requests:fixture.calls,serverStall:stalled()}));
     await wait(80);
   }
 }
 try{
   for(let group=0;group<groups;group++){
     const status={};
     statuses.push(status);
     const w=new Worker(new URL(import.meta.url),{workerData:{group,config:fixture.config},argv:process.argv.slice(2)});
     w.on('message',msg=>{if(msg.error)errors.push(msg.error);else Object.assign(status,msg)});
     w.on('error',err=>errors.push(err.message));
     w.on('exit',()=>{status.exited=true});
     workers.push(w);
   }
   await until('worker startup',60000,()=>statuses.every(s=>s.ready));
   const start=Date.now();lag.enable();send('enter');
   await until('partner discovery',16000,()=>fixture.db.size===plan.n&&
     fixture.sockets.size===plan.n&&count('active')===plan.n);
   console.log('connected',count('active'),'in',Date.now()-start,'ms');
   send('wave');
   await until('wave delivery',10000,()=>count('waves')===plan.n);
   await wait(8000);
   await until('attendance estimate',8000,()=>count('accurate')===plan.n);
   const peak=Math.max(...statuses.map(s=>s.peak));
   console.log(JSON.stringify({groups,staggered,waves:count('waves'),accurate:count('accurate'),peak,
     serverStallMs:stalled(),workerStallMs:statuses.map(s=>s.stall),requests:fixture.calls}));
   leave();
   await until('close',6000,()=>statuses.every(s=>s.closed)&&!fixture.db.size&&!fixture.sockets.size);
   assert.deepEqual(errors,[]);
   console.log('Released',fixture.calls.leave,'visitors. No remaining documents or subscriptions.');
 }finally{
   lag.disable();
   // On a failed assertion, still let each worker release the packed module,
   // SDK timers, and visitor sessions before terminating the thread.
   leave();
   const deadline=Date.now()+2000;
   while(statuses.some(s=>!s.closed&&!s.exited)&&Date.now()<deadline)await wait(40);
   await Promise.all(workers.map(w=>w.terminate()));
   await fixture.close();
 }
}

if(isMainThread)await simulate();
else await browsers();
