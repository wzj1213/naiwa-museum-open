import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {openAppwrite} from '../../src/appwrite/store.js';
import {visit} from '../../src/appwrite/visit.js';
import {syncStats} from '../../src/appwrite/stats.js';
import {seats} from '../../src/rooms.js';
import {partyTag,record} from '../../src/appwrite/nearby.js';
import {HOMAGE,peerPose} from '../../src/protocol.js';
import {localAppwrite} from './local.mjs';

const deadline=async predicate=>{
 const until=Date.now()+6000;
 while(!predicate()){
   if(Date.now()>until)assert.fail('timeout waiting for local Realtime socket');
   await wait(20);
 }
};
async function setup(t,options){
 const fixture=await localAppwrite(options);
 const timers=[];
 globalThis.window={localStorage:{getItem:()=>null},setTimeout,setInterval(...args){
   const timer=setInterval(...args);timers.push(timer);return timer;
 }};
 t.after(async()=>{
   for(const timer of timers)clearInterval(timer);
   await fixture.close();delete globalThis.window;
 });
 return fixture;
}
test('official SDK uses only exact document channels over a real loopback WebSocket',async t=>{
 const fixture=await setup(t);
 const store=await openAppwrite(fixture.config);
 const a='v0123456789',b='v0111111111',tag=await partyTag('ABCDEFGH');
 const pose={x:5,z:3,yaw:0,pitch:0};
 const frame=(id,seq)=>record(id,tag,seq,pose);
 await store.enter(a,frame(a,1));
 await store.enter(b,frame(b,1));
 const roster=await store.list({since:Date.now()-35000,limit:8,party:tag});
 assert.equal(roster.total,2);
 const events=[];
 const off=store.subscribe([a],(doc,deleted)=>events.push([doc.$id,deleted]));
 await deadline(()=>fixture.sockets.size===1);
 await store.write(b,frame(b,2));
 await store.write(a,frame(a,2));
 await store.leave(a);
 await deadline(()=>events.length===2);
 assert.deepEqual(events,[[a,false],[a,true]]);
 assert.equal(fixture.calls.delivered,2);
 assert.deepEqual(fixture.channels,[['databases.demo.collections.visitors.documents.'+a]]);
 off();
 await deadline(()=>!fixture.sockets.size);
 await store.leave(b);
 assert.equal(fixture.db.size,0);
});

test('a stop sent before a replacement socket opens is repaired by one ID query',async t=>{
 const fixture=await setup(t,{latency:30,notify:80});
 const store=await openAppwrite(fixture.config),stats=syncStats();
 const id='v1111111111',tag=await partyTag('ABCD2345');
 const pos={x:2,z:3,yaw:0,pitch:0};
 await store.enter(id,record(id,tag,1,pos,396,0));
 let last,arriving;
 const errors=[];
 const local=visit({pos:{...pos,x:0},party:'ABCD2345',spread:0,random:()=>0,hidden:()=>false,stats,
   open:async()=>({...store,subscribe(ids,receive){
     // The directory captured seq 1. Commit seq 2 before the real socket
     // handshake so there is no later packet to repair it automatically.
     let off,closed=false;
     arriving=store.write(id,record(id,tag,2,{...pos,x:2.31})).then(()=>{
       if(!closed)off=store.subscribe(ids,receive);
     });
     return ()=>{closed=true;off?.()};
   }}),
   receive:msg=>{if(msg.peers.length)last=msg.peers[0]},
   fail:s=>errors.push(s),busy:()=>{},bow:()=>{}
 });
 try{
   await deadline(()=>last?.[9].seq===1);await arriving;
   await deadline(()=>last?.[9].seq===2&&fixture.sockets.size===1);
   assert.equal(last[1],231);assert.equal(last[9].vx,0);
   assert.equal(fixture.calls.delivered,0);assert.equal(fixture.calls.byId,1);
   assert.equal(stats.read().recovered,1);assert.deepEqual(errors,[]);
 }finally{
   local.close();await store.leave(id);
   await deadline(()=>!fixture.db.size&&!fixture.sockets.size);
 }
});

test('two SDK sessions can return a directed bow on the existing document subscriptions',async t=>{
 const fixture=await setup(t,{latency:15,notify:20});
 const ids=[],seen=[new Map(),new Map()],failures=[],scores=[];
 const sessions=[6.84,4.25].map((z,i)=>visit({
   pos:{x:-.94,z,yaw:i*Math.PI,pitch:-.21},party:'ABCD2345',spread:0,hidden:()=>false,
   open:()=>openAppwrite(fixture.config),
   receive:msg=>{
     if(msg.full)ids[i]=msg.id;
     for(const row of msg.peers)seen[i].set(row[0],peerPose(...row));
   },
   bow:code=>scores.push(code),busy:()=>{},fail:s=>failures.push(s)
 }));
 try{
   // Both sessions here use the same in-process SDK client. It multiplexes
   // the two document subscriptions on one socket, as during a party change.
   await deadline(()=>[...fixture.sockets.values()].some(channels=>channels.size===2)&&
     seen.every((peers,i)=>peers.has(ids[1-i])));
   const sockets=[...fixture.sockets.keys()];
   for(const i of [0,1]){
     const recipient=ids[1-i];
     assert.ok(sessions[i].send(HOMAGE,recipient));
     await deadline(()=>seen[1-i].get(ids[i])?.action===HOMAGE);
     assert.equal(seen[1-i].get(ids[i]).recipient,recipient);
   }
   assert.equal(fixture.db.size,2);
   assert.ok([...fixture.db.values()].every(doc=>doc.state.length<=160));
   assert.deepEqual([...fixture.sockets.keys()],sockets);
   assert.deepEqual(scores,[]);assert.deepEqual(failures,[]);
 }finally{
   for(const s of sessions)s.close();
   await deadline(()=>!fixture.db.size&&!fixture.sockets.size);
 }
});

test('two live visitors co-worship, resolve a seat collision, and release the winning lease',async t=>{
 const fixture=await setup(t);
 const poses=[{x:.56,z:2.01},{x:-.8,z:2.3}].map(p=>({...p,yaw:.32,pitch:.1,seat:0}));
 const heard=[[],[]],failed=[],busy=[];
 const sessions=poses.map((pos,i)=>visit({pos,party:'ABCD2345',spread:0,hidden:()=>false,
   open:()=>openAppwrite(fixture.config),receive(){},
   bow:(code,n)=>heard[i].push([code,n]),busy:seat=>{busy.push(seat);pos.seat=0},
   fail:s=>failed.push(s)}));
 try{
   await deadline(()=>[...fixture.sockets.values()].some(ids=>ids.size===2));
   for(const client of sessions)assert.ok(client.send(1));
   await deadline(()=>heard.every(r=>r.some(([,voices])=>voices===2)));
   const seat=seats[0];
   for(const p of poses)Object.assign(p,{seat:seat.id,x:seat.x,z:seat.z,yaw:seat.yaw});
   await deadline(()=>busy.length>0);
   assert.deepEqual(busy,[seat.id]);
   assert.equal([...fixture.db.values()].filter(row=>row.spot==='s1').length,1);
   assert.deepEqual(heard,[[[1,1],[1,2]],[[1,1],[1,2]]]);
   assert.deepEqual(failed,[]);
 }finally{
   for(const s of sessions)s.close();
   await deadline(()=>fixture.db.size===0&&fixture.sockets.size===0);
 }
});
