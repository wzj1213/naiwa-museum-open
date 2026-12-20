import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as flush} from 'node:timers/promises';
import {hosting} from '../tools/hosting.mjs';
import {publicConfig,openAppwrite} from '../src/appwrite/store.js';
import {visit} from '../src/appwrite/visit.js';
import {LEASE,chorus,partyTag,peerRow,record,selectNear,unpack,visitorNumber,hallAt} from '../src/appwrite/nearby.js';
import {sender} from '../src/appwrite/sender.js';
import {syncStats} from '../src/appwrite/stats.js';
import {interpolate,track} from '../src/peer-motion.js';
import {seats} from '../src/rooms.js';
import {WAVE,LAUGH,REPLY_MS,peerPose} from '../src/protocol.js';

const cfg={endpoint:'https://museum.invalid/v1',projectId:'p',databaseId:'demo',collectionId:'visitors'};
const position=(x=.56,z=2.01)=>({x,z,yaw:.32,pitch:.1,seat:0});
const party='ABCD2345',tag=await partyTag(party),other=await partyTag('KQ32NZY5');
const key=n=>'v'+n.toString(16).padStart(10,'0');
const base=Date.parse('2026-02-01T00:00:00Z');
const documentAt=(id,record,at=base)=>({...record,$id:id,$updatedAt:new Date(at).toISOString()});
const draft=(n,seq=1,pos=position(),group=other,at=base,...extra)=>
 documentAt(key(n),record(key(n),group,seq,pos,...extra),at);

test('Appwrite is opt-in, isolates its public config and rejects credentials',()=>{
 assert.equal(hosting(['--appwrite']).mode,'appwrite');
 assert.throws(()=>hosting(['--appwrite','--static']));
 assert.throws(()=>hosting(['--appwrite'],{MUSEUM_WS_URL:'wss://live.invalid/live'}));
 assert.deepEqual(publicConfig(cfg),{...cfg,allowAnonymousSession:false});
 for(const invalid of [{apiKey:'secret'},{allowAnonymousSession:'true'},{databaseId:'a.b'},{projectId:''},
   {collectionId:'*'},{endpoint:'http://example.org/v1'},{endpoint:'https://user:pass@example.org/v1'},
   {endpoint:'https://example.org/v1?apiKey=x'},{endpoint:'https://example.org/v1#test'}]){
   assert.throws(()=>publicConfig({...cfg,...invalid}));
 }
 assert.equal(tag.length,32);assert.notEqual(tag,other);assert.ok(!tag.includes(party));
});

test('the SDK refuses a missing session by default and grants only author updates and deletes',async t=>{
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   calls.push({url:String(url),method:opts.method,data:opts.body&&JSON.parse(opts.body)});
   if(String(url).endsWith('/account'))return calls.length<=2?
     Response.json({message:'no session',code:401,type:'user_unauthorized'},{status:401}):Response.json({$id:'alice'});
   return Response.json({});
 });
 await assert.rejects(openAppwrite(cfg),e=>e.code===401);
 assert.equal(calls.length,1);
 const store=await openAppwrite({...cfg,allowAnonymousSession:true});
 assert.equal(calls[2].method,'POST');assert.match(calls[2].url,/sessions\/anonymous$/);
 await store.enter(key(1),record(key(1),tag,1,position()));
 assert.deepEqual(calls.at(-1).data.permissions,['read("users")','update("user:alice")','delete("user:alice")']);
 assert.equal(calls.at(-1).data.documentId,key(1));
 await store.list({since:base,limit:40,hall:hallAt(position()),party:tag});
 const queries=[...new URL(calls.at(-1).url).searchParams.values()].map(x=>JSON.parse(x));
 const match=queries.find(x=>x.method==='or').values;
 assert.deepEqual(match.map(x=>x.attribute),['hall','party']);
 assert.deepEqual(match[0].values,[0]);
 assert.equal(queries.find(x=>x.method==='limit').values[0],40);
 assert.equal(queries.find(x=>x.method==='greaterThan').attribute,'$updatedAt');
 await store.readPeers([key(3),key(8)]);
 const repair=[...new URL(calls.at(-1).url).searchParams.values()].map(x=>JSON.parse(x));
 assert.deepEqual(repair.map(q=>q.method),['equal','limit']);
 assert.equal(repair[0].attribute,'$id');assert.deepEqual(repair[0].values,[key(3),key(8)]);
 assert.deepEqual(repair[1].values,[2]);
 assert.throws(()=>store.readPeers([]));
 assert.throws(()=>store.readPeers(Array.from({length:11},(_,i)=>key(i+1))));
});

test('pose envelopes discard stale, malformed, impossible and out-of-range data',()=>{
 const a=draft(1,2,position(),tag,base,220,-120,1,2,100);
 const p=unpack(a,tag,base);
 assert.equal(p.friend,true);assert.equal(p.action,1);
 const row=peerRow(p,base+40);assert.equal(row[9].vx,2.2);assert.equal(row[8],140);
 assert.equal(peerPose(...row).x,.56);
 assert.equal(peerRow(p,base+4000)[7],0);
 assert.equal(unpack(a,tag,base+LEASE+1),undefined);
 assert.equal(unpack(a,tag,base-6000),undefined);
 assert.equal(unpack(draft(1,2,position(20,10),tag,base,0,0,1,1,0),tag,base).action,0);
 for(const delta of [{$id:'*'},{hall:-1},{spot:'s1'},{party:'x'},{state:'{'},{state:'[]'},
   {$updatedAt:'garbage'},{state:' '.repeat(180)},{state:JSON.stringify([5,1,'1',...Array(11).fill(0)])}]){
   assert.equal(unpack({...a,...delta},tag,base),undefined);
 }
 for(const b of [draft(2,1,position(80,70)),draft(2,1,position(),tag,base,901,220),
    draft(2,1,position(),tag,base,0,0,LAUGH,9,0),draft(2,1,{...position(),seat:1})])
   assert.equal(unpack(b,tag,base),undefined);
});

test('one museum keeps distant friends and adjacent bench seats under a bounded subscription cap',()=>{
 const [left,mid]=seats,at=s=>({...position(s.x,s.z),seat:s.id});
 const pool=[unpack(draft(1,1,position(30,66),tag),tag,base),unpack(draft(2,1,at(mid)),tag,base)];
 for(let i=0;i<520;i++){
   const x=left.x-8+(i%17),z=left.z-5+Math.floor(i/17)%13;
   const p=unpack(draft(10+i,1,position(x,z)),tag,base);
   if(p)pool.push(p);
 }
 for(const light of [false,true]){
   const chosen=selectNear(at(left),pool,new Map(),light);
   assert.equal(chosen.size,light?8:10);
   assert.equal(chosen.has(key(1)),true);assert.equal(chosen.has(key(2)),true);
   assert.equal(new Set([...chosen.values()].map(p=>p.x+'/'+p.z)).size,chosen.size);
   assert.deepEqual(new Set(selectNear(at(left),pool,chosen,light).keys()),new Set(chosen.keys()));
 }
});

test('movement has a finite budget, short stops take priority, and standing uses heartbeats',()=>{
 const pos=position(),out=sender(key(1),tag,pos,0,()=>.5);
 assert.ok(out.take(0));assert.equal(out.take(10000),null);assert.ok(out.take(12000));
 pos.x+=.16;
 const start=out.take(12200);assert.ok(start);
 assert.ok(unpack(documentAt(key(1),start),tag,base).vx>0);
 assert.equal(out.take(12300),null);
 const end=out.take(12530);assert.ok(end);
 assert.equal(unpack(documentAt(key(1),end),tag,base).vx,0);
 for(const n of [10,30,520]){
   const s=sender(key(1),tag,pos,0,()=>.5);
   let writes=0;
   for(let ms=0;ms<60000;ms+=80){
     pos.x+=ms%4000<2000?.22:-.22;
     if(s.take(ms,n))writes++;
   }
   assert.ok(writes>30&&writes<=(n===520?62:n===30?99:117),n+' visitors, '+writes+' writes');
 }
});

test('a bow keeps its original pose and is counted once across reads, heartbeats and animation updates',()=>{
 const calls=[],receive=chorus((...args)=>calls.push(args));
 const pos=position(),out=sender(key(1),tag,pos,0);
 out.take(0);out.queue(1,30);out.queue(WAVE,60);pos.x=20;
 const a=unpack(documentAt(key(1),out.take(240)),tag,base);
 assert.equal(a.action,1);assert.equal(a.x,.56);assert.equal(a.age,210);
 receive(a,base);receive(a,base+50);receive({...a,seq:a.seq+1},base+250);
 receive({...a,id:2},base+350);
 receive({...a,id:3,at:base+REPLY_MS+1},base+REPLY_MS+1);
 assert.deepEqual(calls,[[1,1],[1,2],[1,1]]);
});

test('uncertain predictions stop within 86 cm, never rewrite authoritative poses, and discard old packets',()=>{
 const a={...position(5,7),lift:0,crouch:0},p={...a,into:a,from:a,at:0,sample:{seq:1,at:0,vx:4}};
 const b={...a,x:6};
 const at={seq:2,vx:6,vz:0,at:640,lag:85};
 assert.ok(track(p,b,.64,650,at));
 assert.ok(interpolate(p,.86));
 assert.ok(p.x>5&&p.x<6);
 assert.equal(interpolate(p,4),false);
 assert.ok(p.x>6&&p.x<=6.860001);
 assert.equal(p.into.x,6);
 assert.equal(track(p,a,4,650,{...at,seq:1}),false);
 assert.ok(track(p,b,4,650,{...at,seq:3,vx:0,at:4000}));
 assert.equal(interpolate(p,4.3),false);assert.equal(p.x,6);
 assert.equal(track(p,b,6,650,{...at,seq:4,vx:0,at:6000}),false);
 assert.equal(track(p,{...b,x:7},6.1,650,{...at,seq:5,at:6100,lag:700}),true);
 interpolate(p,10);assert.equal(p.x,7);
});

async function scene(t,overrides={},joining,stillPlaying){
 t.mock.timers.enable({apis:['setTimeout']});
 let now=0,notify=null,unsubscribed=0,active=true;
 const msg=[],writes=[],leaves=[],failures=[],listings=[],subs=[],bows=[],seatsBusy=[];
 const pos=position();
 const stamp=(id,doc)=>documentAt(id,doc,base+now);
 const store={
   async enter(id,data){writes.push(data);return stamp(id,data)},
   async write(id,data){writes.push(data);return stamp(id,data)},
   async list(q){listings.push(q);return {total:2,documents:[draft(1,1,position(2,2))]}},
   async readPeers(){return {total:1,documents:[draft(1,1,position(2,2))]}},
   subscribe(ids,fn){subs.push(ids);notify=fn;return ()=>unsubscribed++},
   async leave(id){leaves.push(id)},
   ...overrides
 };
 const client=visit({open:async()=>store,pos,party,random:()=>0,clock:()=>now,hidden:()=>!active,stillPlaying,
   receive:m=>msg.push(m),fail:s=>failures.push(s),bow:(...v)=>bows.push(v),busy:id=>{seatsBusy.push(id);pos.seat=0}});
 const tick=async(ms=0)=>{now+=ms;t.mock.timers.tick(ms);await flush()};
 t.after(()=>client.close());
 joining?.(client,pos,ms=>{now+=ms});
 for(let tries=0;tries<300&&!writes.length&&!failures.length;tries++)await tick();
 assert.ok(writes.length||failures.length,'session opened');
 return {client,pos,msg,writes,leaves,failures,listings,subs,bows,seatsBusy,store,tick,stamp,
   notify:(...v)=>notify(...v),get unsubscribed(){return unsubscribed},set hidden(v){active=!v}};
}

test('an emote during the opening stagger shares the first insert at its real age and current position',async t=>{
 const s=await scene(t,{},(c,pos,advance)=>{
   assert.equal(c.send(1),false);
   assert.equal(c.send(WAVE),true);advance(620);
   assert.equal(c.send(LAUGH),true);advance(551);
   pos.x=3.17;
 });
 const [write]=s.writes;
 const p=unpack(s.stamp(write.spot,write),tag,base+1171);
 assert.equal(p.action,LAUGH);assert.equal(p.age,551);
 assert.equal(p.x,3.17);
 await s.tick(1040);assert.equal(s.writes.length,1);
});

for(const cancelled of [false,true])test('joining does not replay an '+(cancelled?'explicitly cancelled':'expired')+' emote',async t=>{
 const s=await scene(t,{},(c,pos,advance)=>{
   c.send(WAVE);advance(cancelled?138:2350);
 },()=>!cancelled);
 const [write]=s.writes;
 assert.equal(unpack(s.stamp(write.spot,write),tag,base+2400).action,0);
});

test('deltas stay deltas, old observations cannot rewind, and close detaches even queued callbacks',async t=>{
 const s=await scene(t);
 assert.deepEqual(s.subs,[[key(1)]]);
 assert.equal(s.msg.at(-1).peers.length,1);
 s.notify(draft(1,4,position(-.8,2.3),other,base+10,0,0,1,4,0));
 assert.equal(s.msg.at(-1).full,false);
 const count=s.msg.length;
 for(const d of [draft(1,4),draft(2,9),draft(1,3),draft(1,7,position(),other,base-5)])s.notify(d);
 assert.equal(s.msg.length,count);assert.deepEqual(s.bows,[[1,1]]);
 await s.tick(2400);
 assert.equal(s.msg.at(-1).peers[0][9].seq,4);
 assert.equal(s.subs.length,1);
 s.notify(draft(1),true);assert.equal(s.msg.at(-1).peers.length,0);
 s.client.close();s.client.close();const n=s.msg.length;
 s.notify(draft(1,5));await s.tick(55000);
 assert.equal(s.msg.length,n);assert.equal(s.leaves.length,1);assert.equal(s.unsubscribed,1);
 assert.equal(s.client.send(1),false);assert.equal(s.failures.length,0);
});

test('a single bounded read catches an omitted stop on a new subscription',async t=>{
 const reads=[];
 const walking=draft(1,1,position(2,2),other,base,396,0);
 const stop=draft(1,2,position(2.32,2),other,base+80);
 const s=await scene(t,{
   async list(){return {total:2,documents:[walking]}},
   async readPeers(ids){reads.push(ids);return {total:1,documents:[stop]}}
 });
 assert.equal(s.msg.at(-1).peers[0][9].vx,3.96);
 await s.tick(40);assert.equal(reads.length,0);
 await s.tick(80);
 assert.deepEqual(reads,[[key(1)]]);
 const row=s.msg.at(-1).peers[0];
 assert.equal(row[1],232);assert.equal(row[9].seq,2);assert.equal(row[9].vx,0);
 s.notify(walking);await s.tick(2500);
 assert.equal(s.msg.at(-1).peers[0][9].seq,2);
 assert.equal(reads.length,1);assert.deepEqual(s.failures,[]);
});

test('a repair cannot rewind a newer notification or drop a peer that advanced during the query',async t=>{
 let finish;
 const rows=[1,2,3,4].map(i=>draft(i,1,position(i+2,3)));
 const s=await scene(t,{
   async list(){return {total:5,documents:rows}},
   readPeers:()=>new Promise(ok=>{finish=ok})
 });
 await s.tick(240);
 s.notify(draft(1,4,position(-.8,2.3),other,base+180,0,0,1,4,0));
 s.notify(draft(2,3,position(3,4),other,base+210));
 // 1 is older, 2 is missing but has moved, 3 left, 4 is unchanged.
 finish({total:2,documents:[rows[0],rows[3]]});await flush();
 const live=s.msg.at(-1);
 assert.deepEqual(live.peers.map(r=>[r[0],r[9].seq]),[[1,4],[2,3],[4,1]]);
 assert.deepEqual(s.bows,[[1,1]]);assert.equal(live.here,4);
});

test('a missing final stop on an unchanged channel triggers only one additional check per sequence',async t=>{
 let calls=0;
 const s=await scene(t,{async readPeers(){
   ++calls;
   return {total:1,documents:[draft(1,2,position(2.8,2),other,base+125,396,0)]};
 }});
 await s.tick(200);
 s.notify(draft(1,3,position(3,2),other,base+200,396,0));
 await s.tick(1400);await s.tick(100);
 assert.equal(calls,2);
 for(let i=0;i<30;i++)await s.tick(200);
 assert.equal(calls,2);
});

test('legacy gateways with no ID filter use the hall and party, never an unrestricted resubscribe',async t=>{
 let calls=0;
 const s=await scene(t,{async readPeers(){calls++;throw {code:400}}});
 s.store.list=async q=>{
   assert.equal(q.hall,0);assert.equal(q.party,tag);assert.equal(q.limit,40);
   return {total:2,documents:[draft(1,2,position(3,2),other,base+80)]};
 };
 await s.tick(240);
 assert.equal(calls,1);assert.equal(s.msg.at(-1).peers[0][9].seq,2);
 assert.equal(s.subs.length,1);assert.deepEqual(s.failures,[]);
});

test('expired or closed repairs do not revive a retired socket',async t=>{
 const replies=[];
 const s=await scene(t,{readPeers:()=>new Promise(ok=>replies.push(ok))});
 await s.tick(200);
 await s.tick(4200);
 const update={total:1,documents:[draft(1,6,position(3,2),other,base+4000)]};
 replies[0](update);await flush();
 assert.equal(s.msg.at(-1).peers[0][9].seq,1);
 s.notify(draft(1,2,position(2,2),other,base+4100,300,0));
 await s.tick(1600);await s.tick(100);
 assert.equal(replies.length,2);
 s.client.close();const n=s.msg.length;
 replies[1](update);await flush();
 assert.equal(s.msg.length,n);assert.deepEqual(s.failures,[]);
});

test('slow writes serialize and coalesce movement while preserving a pending action',async t=>{
 const s=await scene(t);
 let finish;
 s.store.write=async(id,doc)=>{
   s.writes.push(doc);
   if(s.writes.length===2)await new Promise(r=>{finish=r});
   return s.stamp(id,doc);
 };
 s.pos.x=1;await s.tick(600);
 s.client.send(LAUGH);s.pos.x=4;await s.tick(650);
 s.pos.x=6;await s.tick(650);
 assert.equal(s.writes.length,2);
 finish();await flush();await s.tick(100);
 assert.equal(s.writes.length,3);
 const p=unpack(documentAt(key(9),{...s.writes.at(-1),spot:key(9)}),tag,base);
 assert.equal(p.action,LAUGH);assert.equal(p.x,1);
 await s.tick(800);assert.equal(s.writes.length,4);
 assert.equal(s.failures.length,0);
});

test('a 429 backs off both reads and writes, seat collisions resolve, stale visitors disappear',async t=>{
 const s=await scene(t);
 let attempt=0;
 s.store.write=async(id,data)=>{
   attempt++;
   if(attempt===1)throw {code:429};
   if(data.spot==='s1')throw {code:409};
   return s.stamp(id,data);
 };
 s.pos.x=1.5;await s.tick(600);
 s.pos.x=6;await s.tick(2400);
 assert.equal(attempt,1);assert.equal(s.listings.length,2);
 await s.tick(1000);assert.equal(attempt,2);
 Object.assign(s.pos,{x:seats[0].x,z:seats[0].z,seat:1});
 await s.tick(600);assert.deepEqual(s.seatsBusy,[1]);
 await s.tick(800);
 await s.tick(18000);await s.tick(18000);
 assert.equal(s.msg.at(-1).peers.length,0);
 assert.ok(!s.failures.length);
});

test('after a 429, successful writes stay at a reduced rate for a minute before recovering',async t=>{
 const s=await scene(t);
 let attempts=0;
 s.store.write=async(id,data)=>{
   if(!attempts++)throw {code:429};
   return s.stamp(id,data);
 };
 const move=async ticks=>{
   const before=attempts;
   for(let i=0;i<ticks;i++){
     s.pos.x+=.008;await s.tick(40);
   }
   return attempts-before;
 };
 // Refill enough credit to start, then hit a limit on the first update.
 await s.tick(1200);await move(8);
 assert.equal(attempts,1);
 assert.equal(await move(60),0);
 const reduced=await move(250);
 assert.ok(reduced>=8&&reduced<=10,'reduced writes in ten seconds: '+reduced);
 await move(1300);
 const normal=await move(250);
 assert.ok(normal>=14&&normal<=17,'restored writes in ten seconds: '+normal);
 assert.deepEqual(s.failures,[]);
});

test('busy halls use a bounded local page and a separate query for friends. No global realtime channel',async t=>{
 const docs=Array.from({length:36},(_,i)=>draft(i+1,1,position(i%10-5,Math.floor(i/10)+3)));
 const friend=draft(88,1,position(22,66),tag);
 const s=await scene(t,{async list({party,hall,limit}){
   if(limit===1)return {total:100,documents:[]};
   if(party&&hall===undefined){assert.equal(limit,8);return {total:1,documents:[friend]}}
   assert.equal(hall,0);assert.equal(limit,40);return {total:100,documents:docs};
 }});
 const last=s.msg.at(-1);
 assert.equal(last.number,100);assert.equal(last.peers.length,10);
 assert.equal(last.peers[0][0],visitorNumber(friend.$id));
 assert.equal(s.subs.length,1);assert.equal(s.subs[0].length,10);
 assert.ok(s.subs[0].every(id=>/^v[0-9a-f]{10}$/.test(id)));
 assert.ok(!s.failures.length);
});

test('a late directory response after going solo cannot reopen a subscription',async t=>{
 let reply;
 const s=await scene(t,{list:({limit})=>limit===1?{total:2}:new Promise(done=>{reply=done})});
 s.client.close();reply({total:2,documents:[draft(1,1,position(2,3))]});await flush();
 assert.equal(s.subs.length,0);assert.equal(s.leaves.length,1);
 assert.equal(s.msg.length,1);
});

test('optional cleanup refuses HTTP execution, defaults to dry run and rechecks each stale lease',async()=>{
 const {default:main,prune}=await import('../tools/appwrite/cleanup/main.mjs');
 const env={APPWRITE_FUNCTION_API_ENDPOINT:'https://internal.invalid/v1',
  APPWRITE_FUNCTION_PROJECT_ID:'p',NAIWA_DATABASE_ID:'d',NAIWA_COLLECTION_ID:'c'};
 const res={json:(data,status)=>({data,status})};
 assert.equal((await main({req:{headers:{'x-appwrite-trigger':'http'}},res})).status,403);
 await assert.rejects(prune(env,null),/Setup/);
 const old=id=>draft(id,1,position(),tag,base-121000);
 const docs=[old(1),old(2),draft(3),{...old(4),state:'invalid'},{...old(5),$id:'unrelated'}];
 const removed=[],reads=[];
 const request=async(url,{method,headers,redirect})=>{
   assert.equal(redirect,'error');assert.equal(headers['X-Appwrite-Project'],'p');
   if(url.includes('?'))return Response.json({documents:docs});
   const id=url.split('/').at(-1);
   if(method==='DELETE'){removed.push(id);return new Response(null,{status:204})}
   reads.push(id);
   return Response.json(id===key(1)?old(1):draft(2,5));
 };
 assert.deepEqual(await prune(env,'test',request,base),{dryRun:true,scanned:5,eligible:2,deleted:0});
 assert.deepEqual(reads,[]);assert.deepEqual(removed,[]);
 const result=await prune({...env,NAIWA_DELETE_STALE:'1'},'test',request,base);
 assert.deepEqual(result,{dryRun:false,scanned:5,eligible:2,deleted:1});
 assert.deepEqual(reads,[key(1),key(2)]);assert.deepEqual(removed,[key(1)]);
 await assert.rejects(prune(env,'test',async()=>new Response('',{status:401}),base),e=>e.status===401);
});

test('local diagnostics expose only rolling counts, write acknowledgement P95 and status codes',()=>{
 let time=0;
 const stats=syncStats(()=>time);
 for(let i=20;i>0;i--)stats.note('write',i*10);
 stats.note('subscriptions',8);stats.note('receive');stats.note('list');stats.note('failure',429);
 stats.note('recovered');
 stats.note('slow',70000);
 assert.deepEqual(stats.read(),{writes:20,p95:190,subscribed:8,received:1,recovered:1,reads:1,limited:1,lastError:429,slowSeconds:70});
 time+=30001;
 assert.deepEqual(stats.read(),{writes:0,p95:null,subscribed:8,received:0,recovered:0,reads:0,limited:0,lastError:429,slowSeconds:40});
 time+=40000;assert.equal(stats.read().slowSeconds,0);
});

test('a failed stop is retransmitted after backoff instead of waiting for a heartbeat',async t=>{
 const s=await scene(t);
 const sent=[];
 s.store.write=async(id,data)=>{
   sent.push(data);
   if(sent.length===2)throw {code:429};
   return s.stamp(id,data);
 };
 await s.tick(1500);
 s.pos.x+=.3;await s.tick(100);
 await s.tick(350);
 await s.tick(1800);
 assert.equal(sent.length,2);
 await s.tick(1500);
 assert.equal(sent.length,3);
 const [lost,retry]=sent.slice(-2).map(d=>JSON.parse(d.state));
 assert.equal(retry[1],lost[1]+1);
 assert.deepEqual(lost.slice(2),retry.slice(2));
});

test('a slow global count never delays a local subscription or disconnects an active visitor',async t=>{
 let finish,counts=0;
 const s=await scene(t,{async list(q){
   if(q.limit===1){counts++;return new Promise(ok=>finish=ok)}
   return {total:2,documents:[draft(1,1,position(2,2))]};
 }});
 assert.deepEqual(s.subs,[[key(1)]]);
 await s.tick(10300);
 assert.equal(counts,1);
 assert.deepEqual(s.failures,[]);
 assert.deepEqual(s.leaves,[]);
 finish({total:124});await flush();
 assert.equal(s.msg.at(-1).number,2);
 s.notify(draft(1,3,position(3,2),other,base+10300));
 assert.equal(s.msg.at(-1).peers[0][9].seq,3);
});

test('a second arrival wave updates the public count without waiting for a quiet-period refresh',async t=>{
 let attendance=40,counts=0;
 const s=await scene(t,{async list(q){
   if(q.limit===1){counts++;return {total:attendance}}
   return {total:2,documents:[draft(1,1,position(2,2))]};
 }});
 const latest=()=>s.msg.findLast(m=>m.full).number;
 assert.equal(latest(),40);
 await s.tick(1900);
 attendance=76;
 await s.tick(2000);
 assert.equal(latest(),76);
 attendance=100;
 await s.tick(5200);
 assert.equal(latest(),100);
 for(let i=0;i<3;i++)await s.tick(4900);
 assert.equal(counts,3,'return to the normal quota after the initial catch-up');
});

test('a failed directory scan is retried independently and cannot replace a newer roster',async t=>{
 let finish,reads=0;
 const s=await scene(t,{async list(q){
   if(q.limit===1)return {total:100};
   if(++reads===2)return new Promise(ok=>finish=ok);
   return {total:2,documents:[draft(reads,1,position(2,2))]};
 }});
 await s.tick(2200);await s.tick(6600);await s.tick(1800);
 assert.deepEqual(s.subs,[[key(1)],[key(3)]]);
 finish({total:2,documents:[draft(2,1,position(2,2))]});await flush();
 assert.equal(s.subs.length,2);
 assert.equal(s.msg.at(-1).peers[0][0],3);
 assert.deepEqual(s.failures,[]);assert.deepEqual(s.leaves,[]);
});

test('a blocked scan of the previous hall cannot stall or overwrite the next hall',async t=>{
 let reject,queries=0;
 const s=await scene(t,{async list(q){
   if(q.limit===1)return {total:100};
   queries++;
   if(q.hall===0)return new Promise((_,no)=>reject=no);
   return {total:2,documents:[draft(3,1,position(-18,4))]};
 }});
 s.pos.x=-20;await s.tick(1200);await s.tick(300);
 assert.deepEqual(s.subs,[[key(3)]]);
 reject({code:400});await flush();
 assert.equal(queries,2,'a stale OR response must not start another fallback query');
 assert.equal(s.msg.at(-1).hall,1);
 assert.deepEqual(s.failures,[]);
});

test('a write timeout releases a visitor and ignores a late completion',async t=>{
 const s=await scene(t);
 let resolve;
 s.store.write=(id,doc)=>new Promise(done=>{resolve=()=>done(s.stamp(id,doc))});
 s.pos.x=2.5;await s.tick(650);
 await s.tick(10200);
 assert.deepEqual(s.failures,['retry']);assert.equal(s.leaves.length,1);
 const n=s.msg.length;
 resolve();await flush();
 assert.equal(s.msg.length,n);assert.equal(s.leaves.length,1);
});

test('hall changes replace strangers, keep distant friends and keep the same connection for the global count',async t=>{
 const log=[];
 const s=await scene(t,{async list(q){
   log.push(q);
   if(q.limit===1)return {total:100,documents:[]};
   const local=q.hall===0?draft(1,1,position(2,4)):draft(2,1,position(-18,4));
   return {total:3,documents:[local,draft(8,1,position(22,68),tag)]};
 }});
 assert.deepEqual(s.subs[0],[key(1),key(8)]);
 assert.equal(s.msg.at(-1).here,2);
 assert.equal(s.msg.at(-1).number,100);
 assert.equal(log[0].hall,0);assert.equal(log[0].party,tag);
 s.pos.x=-20;
 await s.tick(800);
 assert.deepEqual(s.msg.at(-1).peers.map(p=>p[0]),[8]);
 await s.tick(400);
 assert.deepEqual(s.subs.at(-1),[key(2),key(8)]);
 assert.equal(s.msg.at(-1).hall,1);
 assert.equal(log.at(-1).hall,1);
 assert.equal(log.filter(q=>q.limit===1).length,1);
 assert.equal(s.failures.length,0);
});

test('an old gateway rejecting OR falls back to two indexed filters without a global movement feed',async t=>{
 const calls=[];
 const s=await scene(t,{async list(q){
   calls.push(q);
   if(q.limit===1)return {total:100,documents:[]};
   if(q.hall!==undefined&&q.party)throw {code:400};
   if(q.party)return {total:2,documents:[draft(2,1,position(22,66),tag)]};
   if(q.hall===0)return {total:2,documents:[draft(1,1,position(3,4))]};
   throw Error('unfiltered request');
 }});
 assert.deepEqual(s.subs,[[key(1),key(2)]]);
 await s.tick(2600);
 assert.equal(calls.filter(q=>q.hall!==undefined&&q.party).length,1);
 assert.equal(s.unsubscribed,0);assert.deepEqual(s.failures,[]);
});

test('re-ranking an occupied hall avoids socket churn but a new companion joins immediately',async t=>{
 const rows=Array.from({length:11},(_,i)=>draft(i+1,1,position(i-4,6)));
 const s=await scene(t,{async list(){return {total:rows.length+1,documents:rows}}});
 const chosen=s.subs[0];
 assert.equal(chosen.length,10);
 const extra=rows.findIndex(p=>!chosen.includes(p.$id));
 rows[extra]=draft(extra+1,2,position(2,3));
 await s.tick(2600);
 assert.equal(s.subs.length,1);
 rows.push(draft(21,1,position(-21,6),tag));
 await s.tick(2600);
 assert.equal(s.subs.length,2);
 assert.ok(s.subs.at(-1).includes(key(21)));
});

test('a stationary bow partner is visible on the next scan even if earlier arrivals filled every slot',async t=>{
 const docs=Array.from({length:10},(_,i)=>draft(i+1,1,position(i-4,6)));
 const s=await scene(t,{async list(){return {total:docs.length+1,documents:docs}}});
 assert.equal(s.subs[0].length,10);
 const near={...position(-.25,-.45),yaw:Math.PI+.32};
 docs.push(draft(11,1,near,other,base+900));
 await s.tick(2600);
 assert.equal(s.subs.length,2);
 assert.ok(s.subs.at(-1).includes(key(11)));
 assert.equal(s.subs.at(-1).length,10);
 await s.tick(2600);
 assert.equal(s.subs.length,2,'unchanged pair does not reopen its socket');
});

test('one scan can defer topping up a moving group without dropping a friend or freezing the roster',async t=>{
 const docs=Array.from({length:8},(_,i)=>draft(i+1,1,position(i-4,6)));
 const s=await scene(t,{
   async list(){return {total:docs.length+1,documents:docs}},
   async readPeers(ids){return {total:ids.length,documents:docs.filter(d=>ids.includes(d.$id))}}
 });
 await s.tick(2200);
 assert.equal(s.subs[0].length,8);
 docs.push(draft(9,1,position(4,6)),draft(10,1,position(5,6)));
 await s.tick(1700);
 s.notify(draft(1,2,position(-4.2,6),other,base+3880,-396,0));
 await s.tick(200);
 assert.equal(s.subs.length,1);assert.equal(s.msg.at(-1).here,11);
 await s.tick(4100);
 s.notify(draft(1,3,position(-4.5,6),other,base+8180,-396,0));
 await s.tick(400);
 assert.equal(s.subs.length,2);assert.equal(s.subs.at(-1).length,10);
});
