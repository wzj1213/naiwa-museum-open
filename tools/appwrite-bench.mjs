// Deterministic client traffic model. No URLs, HTTP requests, credentials,
// paid quotas or server performance claims. Run the actual visitor state
// machine, including its discovery requests, SDK subscription changes and
// backpressure, against a virtual clock and a local document directory.
import {mock} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as flush} from 'node:timers/promises';
import {visit} from '../src/appwrite/visit.js';
import {hallAt} from '../src/appwrite/nearby.js';

const epoch=Date.parse('2026-01-01T00:00:00Z');
const step=40,seconds=60,warmup=12000;
const centres=[[-.94,-2.49],[-20,1],[20,1],[0,22]];
async function model(halls,active){
 const rooms=halls.flatMap((n,h)=>Array(n).fill(h));
 const n=rooms.length;
 let ms=0,seed=734091,connections=0,peak=0,bytes=0;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32);
 const clients=[],db=new Map(),subscriptions=new Map(),errors=[];
 const buckets=Array.from({length:seconds+warmup/1000},()=>({writes:0,reads:0,events:0,rebinds:0}));
 const current=()=>buckets[Math.floor(ms/1000)];
 const later=fn=>new Promise(resolve=>setTimeout(()=>resolve(fn()),130+random()*140));
 function save(id,doc){
   current().writes++;
   return later(()=>{
     const row={...doc,$id:id,$updatedAt:new Date(epoch+ms).toISOString()};
     db.set(id,row);
     const receivers=[...(subscriptions.get(id)||[])];
     current().events+=receivers.length;
     if(ms>=warmup)bytes+=receivers.length*Buffer.byteLength(row.state);
     setTimeout(()=>{for(const recv of receivers)recv(row,false)},40+100*random());
     return row;
   });
 }
 const store={
   enter:save,write:save,
   async leave(id){db.delete(id)},
   list({since,hall,party,limit}){
     current().reads++;
     return later(()=>{
       const cut=new Date(since).toISOString();
       const rows=[...db.values()].filter(p=>p.$updatedAt>cut&&
         ((hall===undefined&&!party)||hall===p.hall||party===p.party));
       rows.sort((a,b)=>b.$updatedAt.localeCompare(a.$updatedAt));
       return {total:rows.length,documents:rows.slice(0,limit)};
     });
   },
   readPeers(ids){
     current().reads++;
     return later(()=>{
       const documents=ids.map(id=>db.get(id)).filter(Boolean);
       return {total:documents.length,documents};
     });
   },
   subscribe(ids,fn){
     assert.ok(ids.length<=10);
     current().rebinds++;
     for(const id of ids){
       if(!subscriptions.has(id))subscriptions.set(id,new Set());
       subscriptions.get(id).add(fn);
     }
     connections+=ids.length;peak=Math.max(peak,connections);
     return ()=>{for(const id of ids)subscriptions.get(id).delete(fn);connections-=ids.length};
   }
 };
 mock.timers.enable({apis:['setTimeout']});
 try{
   const moves=rooms.map((_,i)=>active===1||i%5===0);
   const moving=moves.filter(Boolean).length;
   for(let i=0;i<n;i++){
     const pos={x:0,z:0,yaw:0,pitch:.1,seat:0};
     const client=visit({pos,party:'DEMO'+String(i%(n/2)).padStart(4,'0'),
       lite:false,open:async()=>store,clock:()=>ms,random,hidden:()=>false,
       receive:msg=>{assert.ok(msg.peers.length<=10)},busy:()=>{},bow:()=>{},fail:e=>errors.push(e)});
     clients.push({pos,client});
   }
   await Promise.all(clients.map(c=>c.client.ready));
   for(ms=0;ms<warmup+seconds*1000;ms+=step){
     for(let i=0;i<n;i++){
       const {pos}=clients[i],r=Math.min(rooms[i]===3?7.6:8.3,4.7+(i%11)*.36);
       const [cx,cz]=centres[rooms[i]];
       const a=i*2.399963+(moves[i]?ms*.00396/r:0);
       pos.x=cx+r*Math.cos(a);pos.z=cz+r*Math.sin(a);pos.yaw=-a+Math.PI;
       assert.equal(hallAt(pos),rooms[i]);
     }
     mock.timers.tick(step);await flush();
   }
   assert.equal(db.size,n);assert.deepEqual(errors,[]);assert.ok(peak<=10*n&&peak>0);
   const sample=buckets.slice(warmup/1000);
   const rate=key=>+(sample.reduce((sum,r)=>sum+r[key],0)/seconds).toFixed(1);
   return {halls:halls.join('/'),moving,baselineWrites:moving*2,baselineEvents:moving*2*n,
     writes:rate('writes'),directoryReads:rate('reads'),events:rate('events'),
     subscriptionsPeak:peak,subscriptionChanges:rate('rebinds'),
     firstSecondWrites:buckets[0].writes,peakWrites:Math.max(...buckets.map(b=>b.writes)),
     poseKiBPerSec:+(bytes/1024/seconds).toFixed(2)};
 }finally{
   for(const {client} of clients)client.close();
   assert.equal(connections,0);mock.timers.reset();
 }
}
console.log('Local model • 60 s after 12 s warmup • operations/s • half as many invite codes as visitors');
console.log('Assumes exact document delivery. Counts pose bytes only. No production traffic.');
const results=[];
for(const halls of [[10],[20],[30],[30,30,20,20],[100]])results.push(await model(halls,1));
results.push(await model([30,30,20,20],.2));
console.table(results);
