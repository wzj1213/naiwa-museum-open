// Run against an isolated local build, never an external hostname. Each
// virtual visitor has an independent, empty cache and an HTTP/1.1 agent.
import {fork} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Agent,get} from 'node:http';
import {monitorEventLoopDelay} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {WebSocket} from 'ws';
import {museumServer} from '../serve.mjs';
import {arrivalPose,packPose,VERSION,PRAYERS,FRAME,peerCount} from '../src/protocol.js';

const visitors=Math.min(800,Math.max(2,Math.floor(+process.argv[2]||520)));
const parallel=Math.min(6,Math.max(1,Math.floor(+process.argv[3]||3)));
const folder=process.argv[4]==='review'?'review':'web';
const root=fileURLToPath(new URL('../'+folder+'/',import.meta.url));
const round=n=>Math.round(n*100)/100;
if(process.argv[5]==='host'){
 const service=museumServer({root,origin:'http://localhost',capacity:800});
 const lag=monitorEventLoopDelay({resolution:10});lag.enable();
 let peak=0,cpu,clock;
 const monitor=setInterval(()=>peak=Math.max(peak,process.memoryUsage().rss),50);
 service.app.listen({port:0,host:'127.0.0.1',backlog:2048},()=>{
   lag.reset();clock=performance.now();cpu=process.cpuUsage();
   process.send({port:service.app.address().port});
 });
 process.on('message',async cmd=>{
   if(cmd==='stats'){
     const used=process.cpuUsage(cpu);
     process.send({online:service.ensemble.members.size,peakRSS_MiB:round(peak/2**20),
       cpu_one_core_percent:round((used.user+used.system)/(performance.now()-clock)/10),
       loop_p99_ms:round(lag.percentile(99)/1e6),loop_max_ms:round(lag.max/1e6)});
   }
   if(cmd==='stop'){
     clearInterval(monitor);await service.close();process.disconnect();
   }
 });
 process.on('disconnect',()=>process.exit(0));
}else{
 const paths=JSON.parse(readFileSync(root+'arrival.json'));
 const server=fork(fileURLToPath(import.meta.url),[visitors,parallel,folder,'host'],{execArgv:['--max-old-space-size=192']});
 const receive=()=>new Promise(resolve=>server.once('message',resolve));
 const {port}=await receive();
 let requests=0,bytes=0,httpErrors=0,wsErrors=0,retries=0,maxNearby=0;
 const all=[],errors=[],categories={};
 const expected=new Map(['',...paths].map(k=>{
   const name=root+(k||'index.html');
   let data;try{data=readFileSync(name+'.br')}catch{data=readFileSync(name)}
   return [k,createHash('sha256').update(data).digest('hex')];
 }));
 async function load(agent,path){
   for(let k=0;k<3;k++){
     try{
       return await new Promise((resolve,reject)=>{
         let settled=false;
         const fail=err=>{settled=true;reject(err)};
         const req=get({host:'127.0.0.1',port,path:'/'+path,agent,headers:{'Accept-Encoding':'gzip, br'}},res=>{
           let size=0;
           const digest=createHash('sha256');
           res.on('data',b=>{size+=b.length;digest.update(b)});
           res.on('error',fail);
           res.on('end',()=>{
             if(settled)return;
             if(res.statusCode!==200||!size||size!==+res.headers['content-length'])return fail(Error('HTTP '+res.statusCode+' '+path));
             if(digest.digest('hex')!==expected.get(path))return fail(Error('Checksum mismatch '+path));
             bytes+=size;requests++;resolve();
           });
         });
         req.setTimeout(12000,()=>req.destroy(Error('timeout')));
         req.once('error',e=>{
           if(!settled){
             if(errors.length<4)errors.push({file:path,code:e.code,parse:e.bytesParsed,reused:req.reusedSocket,packet:e.rawPacket?.subarray(0,24).toString('hex')});
             fail(e);
           }
         });
       });
     }catch(err){
       const code=err.code||err.message;categories[code]=(categories[code]||0)+1;
       if(!err.code&&errors.length<4)errors.push(err.message);
       if(k===2){httpErrors++;throw err}
       retries++;await delay(120+k*240);
     }
   }
 }
 const start=performance.now();
 async function visit(index){
   const agent=new Agent({keepAlive:true,maxSockets:parallel,maxFreeSockets:parallel});
   const item={agent,voices:0,index};
   all.push(item);
   await load(agent,'');await load(agent,paths[0]);
   let step=1;
   await Promise.all(Array.from({length:parallel},async()=>{
     while(step<paths.length)await load(agent,paths[step++]);
   }));
   item.fetched=performance.now()-start;
   const ws=item.ws=new WebSocket('ws://127.0.0.1:'+port+'/live',{origin:'http://localhost',perMessageDeflate:false,handshakeTimeout:14000});
   await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(Error('WS hello timeout')),18000);timer.unref();
     ws.on('open',()=>ws.send(JSON.stringify({v:VERSION,party:''})));
     ws.on('error',err=>{clearTimeout(timer);wsErrors++;reject(err)});
     ws.on('message',(msg,bin)=>{
       if(!bin){
         const {id,slot}=JSON.parse(msg.toString());
         item.pose=arrivalPose(slot,16/9)||{x:6.56,z:7.69,yaw:.307,pitch:.159};
         ws.send(packPose(item.pose));item.id=id;item.joined=performance.now()-start;
         clearTimeout(timer);resolve();
       }else if(msg[0]===PRAYERS){item.voices=Math.max(item.voices,msg.readUInt16LE(6))}
       else if(msg[0]===FRAME)maxNearby=Math.max(maxNearby,peerCount(new DataView(msg.buffer,msg.byteOffset,msg.byteLength)));
     });
   });
 }
 try{
   const result=await Promise.allSettled(Array.from({length:visitors},(_,i)=>visit(i)));
   const bad=result.filter(x=>x.status==='rejected');
   const pct=(key,fraction)=>{
     const x=all.filter(v=>v[key]).map(v=>v[key]).sort((a,b)=>a-b);
     return round(x[Math.floor((x.length-1)*fraction)]);
   };
   const summary=receive();server.send('stats');
   console.log(JSON.stringify({visitors,parallel,requests,expected:visitors*(paths.length+1),bytes,perVisitor:bytes/visitors,
     httpErrors,retries,wsErrors,failed:bad.length,errors,categories,fetch_p50_ms:pct('fetched',.50),fetch_p95_ms:pct('fetched',.95),
     join_p95_ms:pct('joined',.95),join_last_ms:pct('joined',1),...await summary}));
   if(bad.length)throw bad[0].reason;
   await delay(650);
   // Move from the distributed entrance positions to the rim of the pool.
   for(const item of all){
     const yaw=(item.id*2.39996)%6.2831853,d=4.25+(item.id%22)*.048;
     item.ws.send(packPose({x:-.94+d*Math.sin(yaw),z:-2.49+d*Math.cos(yaw),yaw,pitch:.27},1));
   }
   for(let k=0;k<32&&!all.every(q=>q.voices===visitors);k++)await delay(125);
   const received=all.filter(q=>q.voices===visitors).length;
   const open=all.filter(q=>q.ws.readyState===WebSocket.OPEN).length;
   console.log(JSON.stringify({open,maxNearby,simultaneousBows:visitors,receivedFullChorus:received}));
   if(retries||wsErrors||received!==visitors||open!==visitors||maxNearby>10||requests!==visitors*(paths.length+1))process.exitCode=1;
 }finally{
   for(const q of all){q.agent.destroy();q.ws?.terminate()}
   server.send('stop');
   const exit=setTimeout(()=>server.kill('SIGTERM'),8000);exit.unref();
   server.once('exit',()=>clearTimeout(exit));
 }
}
