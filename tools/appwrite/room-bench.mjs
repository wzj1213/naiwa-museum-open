// Repeatable loopback check of the current or packed SDK module. Only a local
// fixture is accepted. No external endpoint or project credentials.
import {strict as assert} from 'node:assert';
import {monitorEventLoopDelay} from 'node:perf_hooks';
import {packedClients} from './packed.mjs';
import {setTimeout as wait} from 'node:timers/promises';
import {localAppwrite} from './local.mjs';
import {hallOf} from '../../src/rooms.js';
import {crowdPlan} from './crowd-plan.mjs';

const twoFloors=process.argv.includes('--upper');
const staggered=process.argv.includes('--staggered');
const {n,party,move,hall,headcount}=crowdPlan(twoFloors);
const fixture=await localAppwrite({latency:110});
const clients=[],errors=[];
const within=async(condition,message,timeout=16000)=>{
 const due=Date.now()+timeout;
 while(!condition()){
   if(Date.now()>due)throw Error(message+' '+JSON.stringify(fixture.calls)+' '+errors.slice(0,3));
   await wait(100);
 }
};
let moveTimer,loaded;
const lag=monitorEventLoopDelay({resolution:20});
try{
 loaded=await packedClients(n);
 const {kits}=loaded;
 const start=Date.now();
 for(let i=0;i<n;i++){
   const kit=kits[i],pos={pitch:.1,seat:0},stats=kit.syncStats();
   const state={pos,stats,friend:false,heardWave:false,ready:false,changes:0,peak:0};
   move(i,pos,Date.now()-start);
   state.link=kit.visit({pos,party:party(i),stats,spread:staggered?8000:2400,open:()=>kit.openAppwrite(fixture.config),
     hidden:()=>false,fail:phase=>errors.push(phase),busy:()=>errors.push('busy'),bow:()=>{},
     receive(msg){
       if(msg.full){
         state.ready=true;state.friend=msg.peers.some(q=>q[6]);
         state.here=msg.here;state.number=msg.number;state.peak=Math.max(state.peak,msg.peers.length);
       }else state.changes++;
       for(const row of msg.peers){
         const p=kit.peerPose(...row);
         if(!p.friend&&hallOf(p.x,p.z,p.level)!==hall(i))errors.push('cross-room stranger');
         if(p.friend){
           if(twoFloors&&p.level===(pos.level||0))errors.push('friend on wrong floor');
           if(p.action===kit.WAVE)state.heardWave=true;
         }
       }
     }
   });
   clients.push(state);
 }
 moveTimer=setInterval(()=>clients.forEach((s,i)=>move(i,s.pos,Date.now()-start)),40);
 await within(()=>fixture.db.size===n&&clients.every(s=>s.ready&&s.friend&&s.changes>0)&&
   fixture.sockets.size===n,'not all visitors connected');
 console.log('Connected',fixture.db.size,'visitors,',fixture.sockets.size,'sockets. Every pair discovered across rooms.');
 const before={...fixture.calls},from=Date.now();
 lag.enable();
 for(const [i,s] of clients.entries())assert.ok(s.link.send(kits[i].WAVE));
 try{
   await within(()=>clients.every(s=>s.heardWave),'missed friend gesture',10000);
 }finally{
   lag.disable();
   const sent=new Set(fixture.events.filter(([,d])=>JSON.parse(d.state)[8]===kits[0].WAVE)
     .map(([,d])=>parseInt(d.$id.slice(1),16)));
   // Separate generator starvation from a lost subscription. Keep the
   // original elapsed-action cutoff and still fail on any missed gesture.
   const missed=clients.filter(s=>!s.heardWave);
   console.log('Friend waves', {written:sent.size,received:n-missed.length,
     loopMaxMs:Math.round(lag.max/1e6),loopP95Ms:Math.round(lag.percentile(95)/1e6),
     slowestWriteP95ms:Math.max(...clients.map(s=>s.stats.read().p95||0))});
 }
 await wait(8000);
 clearInterval(moveTimer);
 const seconds=(Date.now()-from)/1000;
 const rates=Object.fromEntries(['write','list','delivered'].map(k=>[k,+((fixture.calls[k]-before[k])/seconds).toFixed(1)]));
 const roomsSeen=clients.filter((s,i)=>s.here===headcount(i)).length;
 if(roomsSeen!==n)console.log('Hall count mismatches',clients.flatMap((s,i)=>s.here!==headcount(i)?[[i,hall(i),s.here]]:[]));
 console.log('Per second on simulated loopback service (includes waves)',rates);
 console.log('Correct hall estimates',roomsSeen,'of',n,'peak subscriptions',Math.max(...clients.map(c=>c.peak)));
 assert.ok(clients.every(c=>c.peak<=10&&c.stats.read().limited===0));
 assert.equal(roomsSeen,n);
 try{
   await within(()=>clients.every(s=>s.number===n),'attendance estimate did not converge',8000);
 }finally{
   const estimates={};
   for(const {number} of clients)estimates[number]=(estimates[number]||0)+1;
   console.log('Museum estimates (visitor count: clients)',estimates);
 }
 assert.deepEqual(errors,[]);
 await wait(1100);
 for(const c of clients)c.link.close();
 await within(()=>!fixture.sockets.size&&!fixture.db.size,'stale visitors');
 console.log('Released all documents and subscriptions',fixture.calls);
}finally{
 lag.disable();
 clearInterval(moveTimer);
 for(const c of clients)c.link.close();
 await fixture.close();loaded?.dispose();
}
