// No cloud credentials needed. Only an in-memory SQLite database or an
// explicit loopback port is allowed. Use a fresh local D1 for exact counts.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {localDB} from './sqlite.mjs';
import {handleSync} from '../server/sync/http.mjs';
import {VERSION,packPose,SIGN,LAUGH} from '../src/protocol.js';

const size=Math.min(800,Math.max(2,Number(process.argv[2])||520));
const rounds=Math.max(1,Math.min(90,Number(process.argv[3])||4));
const port=Number(process.argv[4])||0;
const db=port?null:localDB();
const origin=port?'http://127.0.0.1:'+port:'https://local.invalid';
const people=Array.from({length:size},(_,id)=>({id,session:randomBytes(24).toString('hex'),seq:0}));
const start=performance.now();
let peak=0,count=0,bytes=0,emotes=0;
async function step(p,kind){
 const bow=kind==='bow';
 const action=bow?1:kind==='move'?(p.id%2?SIGN:LAUGH):0;
 const pose=bow?{x:.56,z:2.01,yaw:.32,pitch:0}:
   {x:(p.id%25-12)*.68+.25*Math.sin(p.seq),z:Math.floor(p.id/25)*.68-7.5,yaw:p.seq*.08,pitch:.13};
 const data=kind==='leave'?{leave:true}:{seq:++p.seq,party:'',lite:p.id%3===0,
   pose:Array.from(new Uint8Array(packPose(pose,action)))};
 const req=new Request(origin+'/api/sync',{method:'POST',redirect:'error',headers:{origin,'content-type':'application/json'},
   body:JSON.stringify({...data,v:VERSION,session:p.session}),signal:AbortSignal.timeout(12000)});
 const res=port?await fetch(req):await handleSync(req,{DB:db});
 const body=await res.text();
 assert.equal(res.status,200,'sync '+res.status+' '+body.slice(0,80));
 const reply=JSON.parse(body);
 bytes+=body.length;count++;
 if(kind==='leave')return reply;
 assert(reply.id>0);
 if(p.number)assert.equal(p.number,reply.id);
 p.number=reply.id;
 assert(reply.peers.length<=(data.lite?8:10));
 for(const peer of reply.peers)if(peer[7]===SIGN||peer[7]===LAUGH)emotes++;
 peak=Math.max(peak,reply.peers.length);
 return reply;
}
async function batch(kind,visitors=people){
 const begin=performance.now();
 let index=0;
 const output=[];
 await Promise.all(Array.from({length:Math.min(48,visitors.length)},async()=>{
   while(index<visitors.length)output.push(await step(visitors[index++],kind));
 }));
 const ms=Math.ceil(performance.now()-begin);
 const numbers=output.map(row=>row.halls?.reduce((sum,n)=>sum+n,0)??0);
 if(kind==='move'||kind==='bow')assert(numbers.every(n=>n===size));
 console.log(JSON.stringify({phase:kind,ms,requests:output.length,online:Math.max(...numbers),maxPeers:peak}));
 return {ms,output};
}
const score=r=>r.scores.find(row=>row[0]===1)?.[1]||0;
try{
 const {output}=await batch('enter');
 assert.equal(new Set(output.map(r=>r.id)).size,size);
 const baseline=score(output[0]);
 for(let i=0;i<rounds;i++){
   const {ms}=await batch('move');
   if(ms<950)await sleep(950-ms);
 }
 const bows=await batch('bow');
 const last=await step(people[0],'read');
 const voices=last.scores.find(q=>q[0]===1)?.[2];
 assert.equal(score(last)-baseline,size);
 assert(emotes>0);console.log(JSON.stringify({emotes,acceptedBows:score(last)-baseline,voices,allWithinFourSeconds:voices===size,bowTimeMs:bows.ms}));
 assert(peak>0);
}finally{
 await batch('leave');
 db?.close();
}
console.log(JSON.stringify({requests:count,responseBytes:bytes,elapsedSeconds:(performance.now()-start)/1000}));
