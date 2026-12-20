// End-to-end SDK + motion timing on loopback. Fixed injected delays are
// a scenario, not an estimate of the distribution on any deployment.
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {body,moveBody} from '../../src/locomotion.js';
import {hallOf} from '../../src/rooms.js';
import {packedClients} from './packed.mjs';
import {localAppwrite} from './local.mjs';

const sizes=[30,30,20,20],rooms=sizes.flatMap((n,h)=>Array(n).fill(h));
const centres=[[0,2],[-20,2],[20,2],[0,22]];
// Independent artificial delays help separate slow writes from slow events.
function delay(name,defaultMs){
 const raw=process.env[name];
 if(raw===undefined)return defaultMs;
 if(!/^\d+$/.test(raw)||Number(raw)>1000)throw Error(name+' must be an integer from 0 to 1000 ms');
 return Number(raw);
}
const latency=delay('NAIWA_WRITE_MS',200),notify=delay('NAIWA_EVENT_MS',100),now=()=>performance.now();
const service=await localAppwrite({latency,notify}),people=[],failures=[];
let loaded,draw,sim;
async function until(check,label,timeout){
 const deadline=now()+timeout;
 while(!check()){
   if(now()>deadline||failures.length)throw Error(label+' '+JSON.stringify({calls:service.calls,failures}));
   await wait(50);
 }
}
function report(group){
 const fields=['waveIn','waveVisible','startVisible','lag','stopIn','stopVisible','overshootCm'];
 return Object.fromEntries(fields.map(key=>{
   const data=group.flatMap(p=>p[key]).filter(Number.isFinite).sort((a,b)=>a-b);
   const q=f=>Math.round(data[Math.ceil(f*data.length)-1]);
   return [key,[data.length,q(.5),q(.95),q(.99)]];
 }));
}
try{
 loaded=await packedClients(rooms.length);
 for(const [i,hall] of rooms.entries()){
   const [cx,cz]=centres[hall],kit=loaded.kits[i];
   const pos={x:cx-6.8+(Math.floor(i/2)%5)*.26,z:cz-4+Math.floor((i%30)/10)*2+(i%2)*3.2,pitch:.1,yaw:0,seat:0};
   const n=Math.floor(i/2),party='TESTAA'+'ABCDEFGH'[Math.floor(n/8)]+'ABCDEFGH'[n%8];
   const p={pos,body:body(),base:pos.x,size:sizes[hall],target:i^1,kit,lag:[],overshootCm:0};
   people.push(p);
   p.link=kit.visit({pos,party,open:()=>kit.openAppwrite(service.config),hidden:()=>false,
     receive(msg){
       if(msg.full)p.here=msg.here;
       for(const row of msg.peers)if(row[6]){
         const t=now(),s=people[p.target],next=kit.peerPose(...row),m=row[9];
         if(!p.remote){p.remote={...next,into:next,from:next,sample:m,at:t*.001};continue}
         if(m.seq<=p.remote.sample.seq)continue;
         kit.track(p.remote,next,t*.001,650,m);
         if(s.waved&&next.action===kit.WAVE&&!p.waveIn){
           p.waveIn=t-s.waved;p.waveSince=t-next.age;
         }
         if(s.stop&&!m.vx&&Math.abs(next.x-s.pos.x)<.03&&!p.stopIn)p.stopIn=t-s.stop;
       }
     },bow:()=>{},busy:()=>failures.push('busy'),fail:err=>failures.push(err)
   });
 }
 const count=rooms.length;
 await until(()=>people.every(p=>p.remote&&p.here===p.size)&&service.sockets.size===count,'setup',20000);
 console.log('Visitors connected',count,'fixed write delay (ms)',latency,'event after write (ms)',notify,'total injected (ms)',latency+notify);
 const begin=now()+1600;
 let last=now();
 sim=setInterval(()=>{
   const t=now(),dt=(t-last)*.001;last=t;
   for(const [i,p] of people.entries()){
     const e=t-begin-(i*173%620);
     if(e>=0&&!p.waved){p.waved=t;p.link.send(p.kit.WAVE)}
     if(e>=2450&&!p.start)p.start=t;
     if(p.start&&t-p.start>2420+(i*269%790)&&!p.stop)p.stop=t;
     if(p.start)moveBody(p.body,p.pos,{side:p.stop?0:1,forward:0,run:false},dt);
     p.link.frame();
   }
 },16);
 draw=setInterval(()=>{
   const t=now();
   for(const p of people){
     const s=people[p.target],r=p.remote;
     const moving=p.kit.interpolate(r,t*.001);
     // Wave starts at roughly ten percent of its easing curve. Start is
     // five centimetres of visible movement. Steady lag = distance/speed.
     if(p.waveIn&&!p.waveVisible&&t-p.waveSince>=92)p.waveVisible=t-s.waved;
     if(s.start&&r.x-s.base>=.05&&!p.startVisible)p.startVisible=t-s.start;
     if(s.start&&t-s.start>1400&&!s.stop)p.lag.push((s.pos.x-r.x)/3.96*1000);
     if(s.stop){
       p.overshootCm=Math.max(p.overshootCm,100*(r.x-s.pos.x));
       if(p.stopIn&&!moving&&Math.abs(r.x-s.pos.x)<.035&&!p.stopVisible)p.stopVisible=t-s.stop;
     }
   }
 },33);
 await until(()=>people.every(p=>p.stopVisible)||now()-begin>14500,'movement',18500);
 clearInterval(sim);clearInterval(draw);
 console.log('Metrics [sample count, median, P95, P99] in ms except overshootCm, ~30 Hz pose sampling, no GPU rendering');
 for(const size of [0,20,30]){
   const group=people.filter(p=>!size||p.size===size);
   console.log(JSON.stringify({hall:size||'all',...report(group)}));
 }
 for(const [i,p] of people.entries()){
   assert.equal(hallOf(p.pos.x,p.pos.z),rooms[i]);
   assert.ok(p.waveVisible&&p.startVisible&&p.lag.length&&p.stopVisible,'incomplete motion trace for '+i);
 }
 assert.deepEqual(failures,[]);
 for(const p of people)p.link.close();
 await until(()=>!service.db.size&&!service.sockets.size,'exit',6000);
 console.log('All partners saw the wave, movement and stop. No remaining sockets or documents.');
}finally{
 clearInterval(sim);clearInterval(draw);
 for(const p of people)p.link?.close();
 await service.close();loaded?.dispose();
}
