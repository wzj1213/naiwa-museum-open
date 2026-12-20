import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {localDB} from '../tools/sqlite.mjs';
import {hosting} from '../tools/hosting.mjs';
import {handleSync} from '../server/sync/http.mjs';
import {LEASE_MS} from '../server/sync/world.mjs';
import {packPose,VERSION,WAVE,LAUGH,SIGN,HOMAGE,actionTime,MAX_FRIENDS,COOLDOWN,hallOf} from '../src/protocol.js';
import {seats} from '../src/rooms.js';
import vercel from '../api/sync.js';
import netlify from '../netlify/functions/sync.mjs';
import d1 from '../edge/d1.js';
import {serveFunction} from '../server/sync/turso.mjs';

const origin='https://exhibit.invalid';
const at=(x=.56,z=2.01,action=0,extra={})=>[...new Uint8Array(packPose({x,z,yaw:.32,pitch:.1,...extra},action))];
const visitor=(id,seq=1,pose=at(),party='')=>({v:VERSION,session:id.toString(16).padStart(48,'0'),seq,pose,party,lite:false});
const request=(msg,headers={})=>new Request(origin+'/api/sync',{method:'POST',
 headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(msg)});
async function call(DB,msg,status=200,env={}){
 const res=await d1.fetch(request(msg),{DB,...env});
 assert.equal(res.status,status);
 assert.equal(res.headers.get('cache-control'),'no-store');
 return res.json();
}
function memory(t){
 const DB=localDB();
 t.after(()=>DB.close());
 return DB;
}

test('static delivery and WebSocket hosting are independent decisions',()=>{
 assert.equal(hosting(['--static']).mode,'static');
 assert.equal(hosting(['--serverless']).mode,'http');
 assert.equal(hosting(['--worker']).mode,'ws');
 assert.equal(hosting(['--web']).dist,false);
 assert.equal(hosting(['--static'],{MUSEUM_WS_URL:'wss://live.example/live'}).mode,'ws');
 for(const s of ['ws://example.com/live','https://example.com','wss://a@b/live','wss://b/live?k=v','not a URL'])
   assert.throws(()=>hosting(['--serverless'],{MUSEUM_WS_URL:s}));
 assert.throws(()=>hosting(['--worker','--static']));
});

test('cold instances share a world, prayer count, party and unique seat across requests',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'naiwa-world-'));
 t.after(()=>rmSync(folder,{recursive:true,force:true}));
 const path=join(folder,'gallery.sqlite');
 const cold=async (...args)=>{
   const DB=localDB(path);
   try{return await call(DB,...args)}finally{DB.close()}
 };
 const group='ABCD2345';
 const bow=at(.56,2.01,1);
 const a=visitor(1,1,bow,group),b=visitor(2,1,bow,group);
 const opening=Date.now();
 const [x,y]=await Promise.all([cold(a),cold(b)]);
 for(const response of [x,y])assert.ok(response.epoch>=opening&&response.epoch<=Date.now());
 assert.notEqual(x.id,y.id);
 const both=await cold(a);
 assert.deepEqual(both.scores,[[1,2,2]]);
 assert.equal(both.halls[0],2);
 assert.equal(both.peers[0][6],1);
 assert.equal(both.peers[0][7],1);
 assert.equal(JSON.stringify(both).includes(a.session),false);
 const s=seats.at(-1),pose=at(s.x,s.z,0,{seat:s.id,level:s.level});
 const conflicts=await Promise.all([cold({...a,seq:2,pose}),cold({...b,seq:2,pose})]);
 assert.deepEqual(conflicts.map(s=>s.busy).sort((a,b)=>a-b),[0,s.id]);
 const [winner,other]=conflicts[0].busy?[b,a]:[a,b];
 assert.deepEqual((await cold(winner)).taken,[s.id]);
 assert.deepEqual((await cold({...winner,leave:true})),{left:true});
 assert.deepEqual((await cold({...other,seq:2,pose})).taken,[]);
 const claimed=await cold({...other,seq:3,pose});
 assert.equal(claimed.busy,0);assert.deepEqual(claimed.taken,[s.id]);
 assert.equal(claimed.halls[hallOf(s.x,s.z,s.level)],1);
 assert.equal(claimed.halls.reduce((n,m)=>n+m,0),1);
 assert.equal(claimed.scores[0][1],2);
});

test('a missed disconnect expires, freeing the seat and capacity',async t=>{
 const DB=memory(t),s=seats[0];
 const a=visitor(3,1,at(s.x,s.z,0,{seat:s.id,level:s.level})),b=visitor(4);
 assert.deepEqual((await call(DB,a)).taken,[1]);
 assert.equal((await call(DB,b,429,{MAX_VISITORS:1})).reason,'full');
 DB.db.prepare('UPDATE museum_visitors SET seen=?').run(Date.now()-LEASE_MS-500);
 const after=await call(DB,b,200,{MAX_VISITORS:1});
 assert.deepEqual(after.taken,[]);
 assert.equal(after.halls[0],1);
 assert.equal((await call(DB,{...a,seq:2},410)).reason,'expired');
});

test('a serverless host addresses only a nearby visitor, even on a retry or a losing seat change',async t=>{
 const DB=memory(t),group='ABCD2345';
 const p=(index,seq,z,yaw=0,action=0,recipient=0)=>
    ({...visitor(index,seq,at(-.94,z,action,{yaw}),group),recipient});
 const first=await call(DB,p(17,1,4.55));
 const second=await call(DB,p(18,1,2.5,Math.PI));
 const third=await call(DB,p(19,1,8.9));
 const invite=p(17,2,4.55,0,HOMAGE,second.id);
 await call(DB,{...invite,recipient:0},400);
 await call(DB,{...invite,recipient:1.42},400);
 await call(DB,{...invite,recipient:'2'},400);
 await call(DB,{...invite,pose:at(-.94,4.55,SIGN)},400);
 assert.deepEqual((await call(DB,invite)).scores,[]);
 const received=await call(DB,p(18,2,2.5,Math.PI));
 const bow=received.peers.find(r=>r[0]===first.id);
 assert.equal(bow[7],HOMAGE);assert.equal(bow[9],second.id);
 const state=()=>DB.db.prepare('SELECT * FROM museum_homages ORDER BY sender').all();
 const original=state();
 await call(DB,invite);await call(DB,p(17,3,4.55,0,1));
 assert.deepEqual(state(),original);
 await call(DB,p(18,3,2.5,0,HOMAGE,first.id)); // wrong direction
 await call(DB,p(19,2,8.9,0,HOMAGE,first.id)); // too far
 await call(DB,p(19,3,8.9,0,HOMAGE,third.id)); // self
 assert.deepEqual(state(),original);
 const seat=seats[0],occupied=at(seat.x,seat.z,0,{seat:seat.id,yaw:seat.yaw});
 await call(DB,visitor(20,1,occupied,group));
 const tx=seat.x-2*Math.sin(seat.yaw),tz=seat.z-2*Math.cos(seat.yaw);
 const guest=await call(DB,visitor(21,1,at(tx,tz),group));
 const attempt={...visitor(19,4,at(seat.x,seat.z,HOMAGE,{seat:seat.id,yaw:seat.yaw}),group),recipient:guest.id};
 assert.equal((await call(DB,attempt)).busy,seat.id);
 assert.deepEqual(state(),original);
 await call(DB,p(18,4,2.5,Math.PI,HOMAGE,first.id));
 const response=await call(DB,p(17,4,4.55));
 assert.deepEqual(response.scores,[]);assert.equal(state().length,2);
 assert.equal(response.peers.find(r=>r[0]===second.id)[9],first.id);
 DB.db.prepare('UPDATE museum_homages SET sent=sent-8500').run();
 assert.equal((await call(DB,p(17,5,4.55))).peers.find(r=>r[0]===second.id)[7],0);
 assert.deepEqual((await call(DB,p(17,6,4.55,0,1))).scores,[[1,1,1]]);
 await call(DB,{...invite,leave:true});assert.equal(state().length,0);
});

test('stale and repeated posts, distant bows and high frequency gestures never duplicate counts',async t=>{
 const DB=memory(t);
 const send=(seq,pose)=>call(DB,visitor(8,seq,pose));
 assert.deepEqual((await send(1,at(6.56,7.69,1))).scores,[]);
 assert.deepEqual((await send(2,at(.56,2.01,1,{yaw:Math.PI}))).scores,[]);
 const bow=at(.56,2.01,1);
 const response=await send(3,bow);
 assert.deepEqual(response.scores,[[1,1,1]]);
 assert.deepEqual((await send(4,bow)).scores,response.scores);
 DB.db.prepare('UPDATE museum_visitors SET bowed=bowed-?').run(COOLDOWN+150);
 assert.deepEqual((await send(3,bow)).scores,[[1,1,0]]);
 assert.deepEqual((await send(5,bow)).scores,[[1,2,1]]);
});

test('a score hint suppresses unchanged rows only, including after a lost acknowledgement',async t=>{
 const DB=memory(t);
 const row=at(.56,2.01,1);
 const first=await call(DB,{...visitor(1,1,row),known:1});
 assert.deepEqual(first.scores,[[1,1,1]]);
 const quiet=await call(DB,{...visitor(1,2),known:1});
 assert.deepEqual(quiet.scores,[]);
 assert.equal(quiet.halls[0],1);
 // A second visitor prays after seeing the previous sum. The new score
 // travels alongside that gesture and again if its reply is lost.
 await call(DB,visitor(2));
 const prayer={...visitor(2,2,row),known:1};
 assert.deepEqual((await call(DB,prayer)).scores,[[1,2,2]]);
 assert.deepEqual((await call(DB,prayer)).scores,[[1,2,2]]);
 assert.deepEqual((await call(DB,{...visitor(1,3),known:1})).scores,[[1,2,2]]);
 assert.deepEqual((await call(DB,{...visitor(1,4),known:2})).scores,[]);
 assert.deepEqual((await call(DB,{...visitor(1,5),known:'2'})).scores,[[1,2,2]]);
 assert.deepEqual((await call(DB,visitor(1,6))).scores,[[1,2,2]]);
});

test('nearby visitors stay bounded, distant friends and their waves survive',async t=>{
 const DB=memory(t),group='ABCDEFGH';
 for(let i=1;i<=MAX_FRIENDS;i++)await call(DB,visitor(i,1,at(i-28,5,WAVE),group));
 const rejected=await call(DB,visitor(12,1,at(5,6),group));
 assert.equal(rejected.full,true);
 for(let i=1;i<=24;i++)await call(DB,visitor(20+i,1,at(i-8,4)));
 const view=await call(DB,{...visitor(1,2,at(2,6),group),lite:true});
 assert.equal(view.peers.length,8);
 assert.equal(view.peers.filter(q=>q[6]&&q[7]===WAVE).length,7);
 assert.equal(view.halls.reduce((a,b)=>a+b,0),33);
 assert.ok(view.peers.every(p=>p.length===9));
});

test('malformed frames, wrong origins, large requests and wrong versions never hit storage',async()=>{
 const msg=visitor(1);
 let queries=0;
 const check=async(req,status)=>{
   const res=await handleSync(req,{},()=>{queries++;throw Error('storage should not be consulted')});
   assert.equal(res.status,status);
 };
 await check(new Request(origin+'/api/sync'),405);
 await check(request(msg,{origin:'https://elsewhere.invalid'}),403);
 await check(request(msg,{'content-type':'text/plain'}),415);
 await check(request(msg,{'content-length':'8000'}),413);
 await check(request({...msg,large:'x'.repeat(1000)}),400);
 await check(request({...msg,v:-1}),409);
 for(const change of [{session:3},{seq:-1},{party:"' OR 1"},{lite:1},{pose:[]},{pose:at(91,91)},{pose:at(0,0,145)},
   {pose:at(1,2,0,{seat:5})},{pose:[0,0,0,0,0,0,256,0]}])await check(request({...msg,...change}),400);
 assert.equal(queries,0);
});

test('function entry points isolate credentials and degrade cleanly when unconfigured',async()=>{
 const msg=visitor(2);
 assert.equal((await vercel.fetch(new Request(origin+'/api/sync'))).status,405);
 assert.equal((await netlify(new Request(origin+'/api/sync'))).status,405);
 const missing=await handleSync(request(msg));
 assert.equal(missing.status,503);
 assert.deepEqual(await missing.json(),{reason:'setup'});
 const failure=await handleSync(request(msg),{},()=>{throw Error('hidden database details')});
 assert.equal(failure.status,503);
 assert.deepEqual(await failure.json(),{reason:'storage'});
});

test('Turso driver sends one atomic batch per poll and returns the same world across functions',async t=>{
 // Run the installed HTTP driver against a local substitute for its SQL
 // pipeline. No real URL, cloud token or network connection is required.
 const {db}=memory(t),requests=[];
 const env={TURSO_DATABASE_URL:'libsql://database.invalid',TURSO_AUTH_TOKEN:'test-only'};
 const encode=v=>v==null?{type:'null'}:{type:typeof v==='string'?'text':'integer',value:String(v)};
 t.mock.method(globalThis,'fetch',async (url,options)=>{
   const {requests:[first]}=JSON.parse(options.body);
   const {steps}=first.batch;
   requests.push([url,options.headers.Authorization,steps[0].stmt.sql,steps.at(-2).stmt.sql]);
   const step_results=steps.map(({stmt})=>{
     if(stmt.sql==='ROLLBACK')return null;
     const prepared=db.prepare(stmt.sql);
     const args=stmt.args.map(a=>a.type==='integer'?Number(a.value):a.value??null);
     const rows=prepared.all(...args);
     const cols=prepared.columns().map(c=>({name:c.name}));
     return {cols,rows:rows.map(row=>cols.map(c=>encode(row[c.name])))};
   });
   const result={step_results,step_errors:steps.map(()=>null)};
   return Response.json({baton:null,results:[
     {type:'ok',response:{type:'batch',result}},
     {type:'ok',response:{type:'get_autocommit',is_autocommit:true}}
   ]});
 });
 for(let i=1;i<=2;i++){
   const res=await serveFunction(request(visitor(i,1,at(.56,2.01,1))),env);
   assert.equal(res.status,200);
   const data=await res.json();
   assert.equal(data.halls[0],i);
   assert.deepEqual(data.scores,[[1,i,i]]);
   assert.equal(JSON.stringify(data).includes(env.TURSO_AUTH_TOKEN),false);
 }
 assert.deepEqual(requests,Array(2).fill(['https://database.invalid/v3/pipeline','Bearer test-only','BEGIN IMMEDIATE','COMMIT']));
});

test('HTTP replicas relay each emote, expire it and keep the prayer trigger independent',async t=>{
 const DB=memory(t),group='CD34EF56',s=seats[2];
 let seq=0,watcher=0;
 const pose=code=>at(s.x,s.z,code,{seat:s.id,yaw:s.yaw});
 const send=code=>call(DB,visitor(900,++seq,pose(code),group));
 const observe=async()=>{
   const state=await call(DB,visitor(901,++watcher,at(1,2),group));
   assert.equal(state.peers.length,1);
   assert.deepEqual(state.taken,[s.id]);
   return state.peers[0];
 };
 for(const code of [SIGN,LAUGH,WAVE]){
   const state=await send(code);
   assert.deepEqual(state.scores,[]);
   let peer=await observe();
   assert.equal(peer[5],255);
   assert.equal(peer[7],code);
   assert.ok(peer[8]>=0&&peer[8]<actionTime(code));
   await send(code===LAUGH?SIGN:LAUGH);
   assert.equal((await observe())[7],code,'throttled');
   DB.db.prepare('UPDATE museum_visitors SET waved=waved-4000 WHERE waved>0').run();
   peer=await observe();assert.equal(peer[7],0);assert.equal(peer[8],0);
 }
 const bow=z=>call(DB,visitor(900,++seq,at(-.94,z,1,{yaw:0}),group));
 assert.deepEqual((await bow(5.21)).scores,[]);
 assert.deepEqual((await bow(4.88)).scores,[[1,1,1]]);
 assert.deepEqual((await send(LAUGH)).scores,[[1,1,1]]);
 assert.equal((await observe())[7],1);
 await call(DB,visitor(900,++seq,pose(252),group),400);
});

test('an HTTP party sees the upper gallery and its high-numbered prayers on fresh requests',async t=>{
 const db=memory(t),party='TOWER234'.replace('O','P');
 const {BY_KEY,peerPose}=await import('../src/protocol.js');
 const site=BY_KEY.get('oath');
 const a=visitor(110,1,at(site.x-3,site.z,site.code,{level:1,yaw:-Math.PI/2}),party);
 const b=visitor(111,1,at(-20,11,0,{level:1}),party);
 await call(db,a);
 const state=await call(db,b),peer=peerPose(...state.peers[0]);
 assert.equal(state.halls[13],1);assert.equal(state.halls[15],1);
 assert.equal(peer.level,1);assert.equal(peer.friend,true);assert.equal(peer.action,site.code);
 assert.equal(peer.x,Math.round((site.x-3)*100)/100);assert.equal(peer.z,site.z);
 assert.ok(state.scores.some(s=>s[0]===site.code&&s[1]===1));
 await call(db,{...a,seq:2,pose:at(0,0,0,{level:1})},400);
});
