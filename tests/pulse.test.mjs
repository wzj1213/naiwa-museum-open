import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as flush} from 'node:timers/promises';
import {pulse} from '../src/pulse.js';
import {VERSION} from '../src/protocol.js';

function browser(t,fetchImpl){
 const pos={x:.56,z:2.01,yaw:.32,pitch:.1,seat:0};
 const posts=[],failures=[],received=[];
 t.mock.timers.enable({apis:['setTimeout','setInterval']});
 globalThis.location={href:'https://museum.invalid/hall/?view=cupola#join=ABCD2345'};
 globalThis.document={hidden:false};
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   posts.push({url:url.href,body:JSON.parse(options.body),keepalive:options.keepalive});
   return fetchImpl(posts.length);
 });
 const client=pulse({pos,party:'ABCD2345',lite:false,receive:msg=>received.push(msg),
   fail:phase=>{failures.push(phase);client.close()}});
 t.after(()=>{client.close();delete globalThis.location;delete globalThis.document});
 async function tick(ms=0){t.mock.timers.tick(ms);await flush()}
 return {tick,pos,posts,failures,received,client};
}
const ok=()=>Response.json({v:VERSION,id:4,interval:950,peers:[]});

test('polling is serialized, retries keep the same sequence and actions retain their original pose',async t=>{
 let pending;
 const {tick,client,pos,posts,received,failures}=browser(t,n=>{
   if(n===1)return new Promise(r=>{pending=r});
   if(n===2)throw Error('lost response');
   return ok();
 });
 await tick();await tick(4400);assert.equal(posts.length,1);
 pending(ok());await flush();
 assert.equal(received.length,1);
 client.send(1);pos.x=12;
 await tick(225);
 assert.deepEqual(posts[1],posts[2]);
 assert.equal(posts[1].url,'https://museum.invalid/hall/api/sync');
 assert.equal(posts[1].body.seq,2);
 assert.equal(posts[1].body.pose[0],56);
 assert.equal(posts[1].body.pose[6],1);
 assert.equal(received.length,2);
 client.close();
 await tick(14000);
 assert.equal(posts.length,4);
 assert.equal(posts[3].keepalive,true);
 assert.equal(posts[3].body.leave,true);
 assert.equal(posts[3].body.session,posts[0].body.session);
 assert.deepEqual(failures,[]);
});

test('HTTP clients keep a score receipt through empty updates, retry and refresh it',async t=>{
 const {posts,tick,failures}=browser(t,n=>{
   if(n===3)throw Error('lost after prayer');
   const scores=n===1?[[1,7,1],[2,2,0]]:n===4||n===66?[[1,8,2],[2,2,0]]:[];
   return Response.json({v:VERSION,id:5,interval:950,peers:[],scores});
 });
 await tick();
 for(let i=0;i<65;i++)await tick(4000);
 assert.equal(posts.length,67);
 assert.equal(posts[0].body.known,undefined);
 assert.equal(posts[1].body.known,9);
 assert.equal(posts[2].body.known,9);
 assert.deepEqual(posts[3],posts[2]);
 assert.equal(posts[4].body.known,10);
 assert.equal(posts[64].body.known,10);
 assert.equal(posts[65].body.known,undefined);
 assert.equal(posts[66].body.known,10);
 assert.deepEqual(failures,[]);
});

test('an absent function, missing database or HTML fallback stops background requests',async t=>{
 for(const [name,response] of [
   ['not found',()=>new Response(null,{status:404})],
   ['no binding',()=>Response.json({reason:'setup'},{status:503})],
   ['rewrite',()=>new Response('<html></html>',{headers:{'content-type':'text/html'}})]
 ])await t.test(name,async t=>{
   const {tick,posts,failures}=browser(t,response);
   await tick();await tick(20000);
   assert.equal(posts.length,1);
   assert.deepEqual(failures,['unavailable']);
 });
});

test('a reply received after changing to a solo visit cannot resurrect the old group',async t=>{
 let finish;
 const {tick,client,received,failures}=browser(t,()=>new Promise(resolve=>{finish=resolve}));
 await tick();
 client.close();finish(ok());await flush();await tick(15000);
 assert.deepEqual(received,[]);
 assert.deepEqual(failures,[]);
});
