// Self-contained loopback benchmark. The load generator is a different
// process from the server, so the server's CPU and RSS can be read separately.
import {fork} from 'node:child_process';
import {monitorEventLoopDelay} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {WebSocket} from 'ws';
import {museumServer} from '../serve.mjs';
import {packPose,FRAME,DELTA,PRAYERS,STRIDE,SYNC_MS,VERSION,SIGN,LAUGH,HOMAGE,BY_KEY} from '../src/protocol.js';
const n=Math.max(2,Math.min(1200,Number(process.argv[2])||600));
const seconds=Math.max(6,Math.min(180,Number(process.argv[3])||24));
const print=v=>console.log(JSON.stringify(v));
const round=x=>Math.round(x*100)/100;
const halls=process.argv.includes('--halls')?[
 [BY_KEY.get('angel'),0],[BY_KEY.get('creation'),Math.PI/2],
 [BY_KEY.get('nike'),-Math.PI/2],[BY_KEY.get('supper'),Math.PI]
]:[[BY_KEY.get('angel'),0]];
const spread=halls.length>1;
// Use the original wire format. A small periodic head movement distinguishes
// the last 32 samples. Measure first receipt of each pose by each observer
// in the load generator's single monotonic clock, excluding interpolation.
const visitors=new Map(),delays=new Uint32Array(5001);
let samples=0;
function arrival(client,b,offset,at){
 const id=b.readUInt16LE(offset-10),source=visitors.get(id);
 const sent=source?.recent[b[offset-3]-12];
 if(!sent||sent.xy!==b.readUInt32LE(offset-8)||sent.yaw!==b[offset-4]||
   (client.seen.get(id)??-1)>=sent.frame)return;
 client.seen.set(id,sent.frame);
 delays[Math.min(delays.length-1,Math.round(at-sent.at))]++;samples++;
}
function percentile(q){
 if(!samples)return null;
 let k=Math.ceil(q*samples);
 for(let i=0;i<delays.length;i++)if((k-=delays[i])<=0)return i;
}
if(process.argv[4]==='host'){
 const {app,ensemble,close}=museumServer({serveAssets:true,capacity:n+10,origin:'http://localhost'});
 const lag=monitorEventLoopDelay({resolution:10});lag.enable();
 let peak=0,usage,time,sent,packets;
 const meter=setInterval(()=>{peak=Math.max(peak,process.memoryUsage().rss)},250);
 app.listen(0,'127.0.0.1',()=>process.send({port:app.address().port}));
 process.on('message',async cmd=>{
   if(cmd==='begin'){
     lag.reset();time=performance.now();usage=process.cpuUsage();sent=ensemble.bytes;packets=ensemble.packets;
   }else if(cmd==='done'){
     const delta=process.cpuUsage(usage),t=(performance.now()-time)*1000;
     const data={active:ensemble.members.size,halls:ensemble.halls,bows:ensemble.total,seconds:round(t/1e6),peakRSS_MiB:round(peak/2**20),
      cpu_one_core_percent:round((delta.user+delta.system)/t*100),
      loop_p99_ms:round(lag.percentile(99)/1e6),loop_max_ms:round(lag.max/1e6),
      payload_down_Mbit_s:round((ensemble.bytes-sent)*8/t),messages_per_second:round((ensemble.packets-packets)*1e6/t)};
     process.send(data);
   }else if(cmd==='stop'){
     clearInterval(meter);await close();process.disconnect();
   }
 });
 process.on('disconnect',()=>process.exit(0));
}else{
 // Optional loopback port for a local Worker instead of the Node child.
 const emulator=Number(process.argv[4]);
 if(emulator&&(!Number.isInteger(emulator)||emulator<1||emulator>65535))throw Error('Invalid loopback port');
 const host=emulator?null:fork(fileURLToPath(import.meta.url),[n,seconds,'host'],{execArgv:['--max-old-space-size=192']});
 const clients=[],joins=[],bytes={up:0,down:0};
 let open=0,received=0,failed=0,cap=0,leaps=0,crouches=0,signs=0,laughs=0;
 try{
   const port=emulator||await new Promise(done=>host.once('message',done)).then(info=>info.port);
   const origin=emulator?'http://127.0.0.1:'+port:'http://localhost';
   let baseline=0,bows=0;
   const start=performance.now();
   for(let i=0;i<n;i++){
     const client=new WebSocket('ws://127.0.0.1:'+port+'/live',{origin,perMessageDeflate:false});
     const data={i,client,frames:0,peak:0,last:0,seen:new Map(),recent:[]};
     clients.push(data);
     const birth=performance.now();
     client.on('error',()=>{failed++});
     client.on('close',()=>open--);
     client.on('open',()=>{
       open++;client.send(JSON.stringify({v:VERSION,party:''}));
     });
     client.on('message',(b,binary)=>{
       if(!binary){
          const info=JSON.parse(b.toString());data.id=info.id;baseline=info.total;
          visitors.set(data.id,data);
          joins.push(performance.now()-birth);client.send(packPose({x:6.56,z:7.69,pitch:0,yaw:0}));return;
       }
       bytes.down+=b.length;
       if(b[0]===FRAME||b[0]===DELTA){
         data.frames++;let nearby=0;
         const at=performance.now();
         for(let offset=STRIDE;offset<b.length;offset+=STRIDE){
           if(spread)arrival(data,b,offset,at);
           const action=b[offset-2];
           nearby++;
           if(action===SIGN)signs++;
           if(action===LAUGH)laughs++;
           if(b[offset]&127)leaps++;
           if(b[offset]&128)crouches++;
           if(action===HOMAGE)offset+=2;
         }
         cap=Math.max(cap,nearby);
         if(data.last)data.delay=Math.max(data.delay||0,performance.now()-data.last);
         data.last=performance.now();received++;
       }
       if(b[0]===PRAYERS){
         for(let i=5;i+6<b.length;i+=7)data.peak=Math.max(data.peak,b.readUInt16LE(i+1));
         bows=Math.max(bows,b.readUInt32LE(1)-baseline);
       }
     });
     if(i%16===15)await sleep(16);
   }
   for(let k=0;k<200&&joins.length<n;k++)await sleep(50);
   if(joins.length!==n)throw Error('Joined '+joins.length+'/'+n);
   print({joined:n,joinMs:round(performance.now()-start),joinLatencyP95ms:round(joins.sort((a,b)=>a-b)[Math.floor(.95*n)])});
   await sleep(1200);
   received=0;bytes.down=0;
   for(const d of clients){d.frames=0;d.last=0}
   host?.send('begin');
   const begin=performance.now();
   let pulses=0;
   for(let f=0;f<seconds*8;f++){
     const action=f%40===0?SIGN:f%40===6?LAUGH:f%40===12?1:0;
     if(action===1)pulses++;
     for(let g=0;g<8;g++){
       for(let j=g;j<n;j+=8){
         const {i,client}=clients[j];
         if(client.readyState!==WebSocket.OPEN)continue;
         // Dense, continuous movement and deliberately synchronised prayers.
         // Stay in the sanctuary instead of crossing the garden doorway
         // while addressing the angel. Avoid the bench and the pool.
         const [site,angle]=halls[i%halls.length];
         const phase=angle+.043+.977*Math.sin(i*2.399963+f*.048),dist=4.18+((i*71)%97)*.0115;
         const pose={x:site.x+Math.sin(phase)*dist,z:site.z+Math.cos(phase)*dist,yaw:phase,pitch:spread?(12+f%32)/80:.2};
         // Stagger 0.5 s ballistic jumps and short crouches. The lift
         // byte should reach other visitors, including the busiest groups.
         const cycle=(i+f)%34,t=cycle*SYNC_MS*.001;
         pose.lift=Math.max(0,t*(5.54-11*t));
         pose.crouched=cycle>=21&&cycle<=25;
         const b=packPose(pose,action===1?site.code:action);
         if(spread){
           const poseView=new DataView(b);
           clients[j].recent[f%32]={frame:f,xy:poseView.getUint32(0,true),yaw:poseView.getUint8(4),at:performance.now()};
         }
         client.send(b);bytes.up+=b.byteLength;
       }
       const remaining=begin+SYNC_MS*(f+(g+1)/8)-performance.now();
       if(remaining>0)await sleep(remaining);
     }
   }
   let summary;
   if(emulator){
     const info=await fetch(origin+'/healthz',{redirect:'error'}).then(res=>res.json());
     summary={active:info.online,bows,seconds,payload_down_Mbit_s:round(bytes.down*8/seconds/1e6)};
   }else{
     const result=new Promise(done=>host.once('message',done));host.send('done');
     summary=await result;
   }
   print(summary);
   const fps=clients.map(c=>c.frames/seconds).sort((a,b)=>a-b);
   const chorus=Math.min(...clients.map(c=>c.peak));
   print({open,failed,cap,chorus,pulses,leaps,crouches,signs,laughs,bowsExpected:n*pulses,clientsMinHz:round(fps[0]),medianHz:round(fps[n>>1]),payload_up_Mbit_s:round(bytes.up*8/seconds/1e6)});
   if(spread)print({samples,poseDeliveryMs:{p50:percentile(.5),p95:percentile(.95),p99:percentile(.99)}});
   const layoutOK=!summary.halls||halls.every(([site],i)=>summary.halls[site.hall]===Math.ceil((n-i)/halls.length));
   if(open!==n||failed||summary.active!==n||chorus<Math.ceil(n/halls.length)||!layoutOK||spread&&!samples||
      summary.bows!==n*pulses||!leaps||!crouches||!signs||!laughs||cap>10||fps[0]<4)process.exitCode=1;
 }finally{
   for(const d of clients)d.client.terminate();
   host?.send('stop');
 }
}
