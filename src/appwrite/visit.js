import {ENTRANCES,MAX_FRIENDS,isEmote,HOMAGE,RETURN_MS} from '../protocol.js';
import {chorus,LEASE,PAGE,partyTag,peerRow,selectNear,potentialPartner,unpack,visitorKey,visitorNumber,hallAt} from './nearby.js';
import {sender} from './sender.js';
import {loadAppwrite} from './store.js';

const permanent=error=>[400,401,403,405,422].includes(error?.code);

// The database is a directory and a mailbox per visitor. There is no
// collection-wide movement subscription. This adapter can also be used with
// the host's existing authenticated SDK by supplying open() -> store.
export function visit({pos,party,lite=false,receive,bow,busy,fail,
 open=loadAppwrite,clock=()=>performance.now(),random=Math.random,
 hidden=()=>document.hidden,spread=2400,stats,syncClock,stillPlaying}){
 const key=visitorKey(),id=visitorNumber(key);
 const countBow=chorus(bow);
 let tag,store,writer,timer,opening=null,closed=false,entered=false,writing=false,listing=null;
 let peers=new Map(),unsubscribe,signature='',revision=0;
 let offset=0,total=1,scanAt=0,censusAt=0,censuses=0,scans=0,expireAt=0;
 let quietUntil=0,limitedUntil=0,failures=0,lastAck=0;
 let hall=hallAt(pos),here=1,split=false,lastScan=-Infinity,lastBind=-Infinity,fillDeferred=false;
 let generation=0,recheckAt=Infinity,checking=null,byId=true,checkedAt=-Infinity;
 const pending=new Set();
 function deadline(){
   const token=setTimeout(()=>stop('retry'),10000);
   pending.add(token);
   return ()=>{pending.delete(token);clearTimeout(token)};
 }
 const now=()=>clock()+offset;
 const list=query=>{stats?.note('list');return store.list(query)};
 async function start(){
   if(closed)return;
   const done=deadline();
   try{
     store=await open();
     if(closed)return;
     writer=sender(key,tag,pos,clock(),random);
     tick();
   }catch(error){recover(error,true)}
   finally{done()}
 }

 function full(){
   const t=now(),rows=[...peers.values()];
   receive({full:true,id,slot:id%ENTRANCES,number:Math.max(total,here,rows.length+1),hall,here,
     peers:rows.map(p=>peerRow(p,t)),taken:rows.filter(p=>p.seat).map(p=>p.seat)});
   for(const p of rows)countBow(p,t);
 }
 function bind(){
   const ids=[...peers.keys()].sort(),next=ids.join(',');
   if(next===signature)return;
   signature='';unsubscribe?.();unsubscribe=undefined;
   if(ids.length)unsubscribe=store.subscribe(ids,change);
   signature=next;lastBind=clock();stats?.note('subscriptions',ids.length);
   generation++;
   // The SDK batches channel changes for 50 ms. Check a moving group
   // first so a missed stop cannot keep a long prediction alive.
   const moving=[...peers.values()].some(p=>p.vx||p.vz);
   recheckAt=ids.length&&lastBind>=limitedUntil?
     lastBind+(moving?70+random()*40:160+random()*80):Infinity;
 }
 // Changing even a single channel replaces the SDK socket. A terminal
 // pose sent during that gap has no next delta to correct it. Fetch the
 // current set once, then apply the same sequence and gesture checks as WS.
 async function recheck(){
   const bound=generation,room=hall,before=new Map(peers);
   const ids=[...before.keys()];
   recheckAt=Infinity;
   if(!ids.length)return;
   // A repair is optional. A hung read must not take a working socket
   // offline or prevent subsequent repairs. Ignore its late completion.
   const handle=setTimeout(()=>{
     pending.delete(handle);
     if(checking===handle){checking=null;stats?.note('failure',-1)}
   },4000);
   pending.add(handle);checking=handle;checkedAt=clock();
   const valid=()=>!closed&&checking===handle&&bound===generation&&room===hall;
   try{
     let docs,exact=false;
     if(byId&&store.readPeers){
       try{
         stats?.note('list');
         const result=await store.readPeers(ids);
         if(!valid())return;
         if(Array.isArray(result?.documents)&&result.documents.every(d=>before.has(d?.$id))){
           docs=result.documents;
           exact=result.total===docs.length&&new Set(docs.map(d=>d.$id)).size===docs.length;
         }else byId=false;
       }catch(error){
         if(!valid())return;
         if(error?.code!==400)throw error;
         byId=false;
       }
     }
     if(!valid())return;
     if(!docs)docs=(await directory(now()-LEASE,room,valid))?.docs;
     if(!valid()||!docs)return;
     for(const doc of docs)if(before.has(doc.$id))change(doc,false,true);
     // Only an untruncated exact-ID query can confirm a missed departure.
     // Never evict a peer that has advanced during the read.
     if(exact)for(const [k,p] of before){
       if(peers.get(k)===p&&!docs.some(d=>d.$id===k))change({$id:k},true,true);
     }
   }catch(error){
     if(valid()){
       if(error?.code===429||permanent(error))recover(error);
       else stats?.note('failure',Number(error?.code)||-1);
     }
   }finally{
     pending.delete(handle);clearTimeout(handle);
     if(checking===handle)checking=null;
   }
 }
 function roster(pool){
   const t=now(),next=selectNear(pos,pool.values(),peers,lite,id,t);
   // This SDK reconnects the WebSocket for every channel change. Preserve
   // a complete, still-local set while strangers overtake each other. Do
   // not defer a friend, a seated guest or a visitor leaving the visible
   // area. Postpone topping up an active group for at most one scan.
   const waited=fillDeferred,fill=peers.size<next.size;
   fillDeferred=false;
   if(!peers.size||clock()-lastBind>18000)return next;
   if(fill&&(waited||scans<2||peers.size<4||
     ![...peers.values()].some(p=>(p.vx||p.vz)&&now()-p.at<1250)))return next;
   // A full roster during admission can otherwise hide someone directly
   // in front of us for 18 s. Reuse this scan without adding any polling.
   for(const [k,p] of next)if(!peers.has(k)&&(p.friend||p.seat||!writer.moving&&potentialPartner(pos,p)||
     p.action===HOMAGE&&p.recipient===id&&t-p.at+p.age<RETURN_MS))return next;
   const retained=new Map();
   for(const k of peers.keys()){
     const p=pool.get(k);
     if(!p||!p.friend&&(p.hall!==hall||(p.x-pos.x)**2+(p.z-pos.z)**2>18**2))return next;
     retained.set(k,p);
   }
   fillDeferred=fill;
   return retained;
 }
 function change(doc,deleted,recheck=false){
   if(closed||!peers.has(doc?.$id))return;
   if(!recheck)stats?.note('receive');
   if(deleted){
     if(peers.get(doc.$id).hall===hall)here=Math.max(1,here-1);
     revision++;peers.delete(doc.$id);total=Math.max(1,total-1);full();
     // Wait for the directory pass to replace the subscription. The legacy
     // SDK opens a new socket whenever the channel set changes.
     return;
   }
   const t=now(),p=unpack(doc,tag,t),old=peers.get(doc.$id);
   if(!p||p.seq<=old.seq||p.at<old.at)return;
   if(recheck)stats?.note('recovered');
   if(old.hall!==p.hall){
     if(old.hall===hall)here=Math.max(1,here-1);
     if(p.hall===hall)here++;
     if(!p.friend&&p.hall!==hall){peers.delete(p.key);revision++;full();return}
   }
   peers.set(p.key,p);
   if(old.seat!==p.seat||old.friend!==p.friend)full();
   else{receive({full:false,peers:[peerRow(p,t)]});countBow(p,t)}
 }
 function recover(error,initial=false){
   if(closed)return;
   stats?.note('failure',Number(error?.code)||-1);
   if(permanent(error)||initial&&error?.code===404)return stop('unavailable');
   if(error?.code===404)return stop('retry');
   if(error?.code===429){
     if(initial)return stop('limited');
     const at=clock();
     quietUntil=at+Math.min(30000,3000*2**Math.min(4,failures++))*(1+random()*.4);
     // Avoid resuming at the old rate the instant a single write works.
     // Spread the return to normal load across visitors on a shared quota.
     limitedUntil=quietUntil+60000+random()*15000;
     recheckAt=Infinity;
     stats?.note('slow',limitedUntil-at);
     return;
   }
   if(initial||++failures>=3)return stop('retry');
   quietUntil=clock()+(500+random()*500)*failures;
 }
 // This is an ordinary listDocuments filter. It does not rely on
 // Realtime query support. Older gateways can use two equality queries.
 async function directory(since,room,valid){
   let result;
   if(!split){
     try{result=await list({since,hall:room,party:tag,limit:PAGE})}
     catch(error){
       if(!valid())return;
       if(error?.code!==400)throw error;
       split=true;
     }
     if(!valid())return;
     if(result?.documents?.some(p=>p.hall!==room&&p.party!==tag)){
       split=true;result=undefined;
     }
   }
   if(!result)result=await list({since,hall:room,limit:PAGE});
   if(!valid())return;
   if(!Number.isSafeInteger(result.total)||!Array.isArray(result.documents))
     throw Object.assign(Error('Unexpected visitor directory'),{code:400});
   let docs=result.documents,count=result.total;
   if(split||count>PAGE){
     const friends=await list({since,party:tag,limit:MAX_FRIENDS});
     if(!split)count-=friends.documents.filter(p=>p.hall!==room).length;
     docs=docs.concat(friends.documents);
   }else count-=docs.filter(p=>p.hall!==room).length;
   return {docs,count:Math.max(1,count)};
 }
 // A global count is a hint. A slow count must not hold a local roster
 // or its Realtime subscription hostage. Keep at most one count in flight.
 async function census(since){
   const started=clock();
   let early=!censuses;
   censusAt=Infinity;
   try{
     const result=await list({since,limit:1});
     if(closed)return;
     if(clock()-started>10000){stats?.note('failure',-1);return}
     if(!Number.isSafeInteger(result?.total))return stop('unavailable');
     const count=Math.max(1,result.total);
     // The first recheck can land in the middle of a launch. If the
     // crowd is still growing, use just one more early count on a normal
     // room scan. Steady-state traffic and subscription limits stay put.
     early=early||censuses===1&&count>total;
     censuses++;
     if(total===count)return;
     total=count;
     if(scans||!listing)full();
   }catch(error){
     if(closed)return;
     if(permanent(error)||error?.code===404||error?.code===429)recover(error,error?.code===404);
     else stats?.note('failure',Number(error?.code)||-1);
   }finally{
     censusAt=clock()+(early&&clock()>=limitedUntil?3300+random()*1200:16500+random()*6000);
   }
 }
 function cancelScan(){
   if(listing===null)return;
   clearTimeout(listing);pending.delete(listing);listing=null;
 }
 async function discover(){
   lastScan=clock();
   const since=now()-LEASE,version=revision,room=hall;
   // A directory timeout invalidates just this read. An acknowledged
   // visitor keeps their seat, heartbeat, and existing subscriptions.
   const handle=setTimeout(()=>{
     cancelScan();stats?.note('failure',-1);
     scanAt=clock()+1500+random()*1000;
   },6500);
   listing=handle;pending.add(handle);
   const valid=()=>!closed&&listing===handle&&room===hall;
   try{
     const request=directory(since,room,valid);
     if(clock()>=censusAt)census(since);
     const local=await request;
     if(!valid()||!local)return;
     const {docs,count}=local;
     here=count;
     const crowded=count>PAGE;
     if(closed||version!==revision)return;
     const t=now(),pool=new Map();
     for(const doc of docs){
       if(doc.$id===key)continue;
       const p=unpack(doc,tag,t);
       if(p&&p.seq>(pool.get(p.key)?.seq||0))pool.set(p.key,p);
     }
     // A REST snapshot may finish after a newer Realtime delta. Never roll
     // back a visitor or drop a live friend just outside the sample page.
     for(const [k,p] of peers){
       if(p.at>=t-LEASE&&(pool.has(k)||crowded||p.at>since+LEASE)&&
          p.seq>=(pool.get(k)?.seq||0))pool.set(k,p);
     }
     peers=roster(pool);
     bind();full();
     scans++;
   }catch(error){if(valid())recover(error,error?.code===404)}
   finally{
     if(valid()){
       cancelScan();
       const ms=clock()<limitedUntil?9000:scans<3?2200:here>PAGE?8500:here>20?6200:5200;
       scanAt=clock()+ms*(.84+random()*.32);
     }
   }
 }
 function remove(){
   if(!entered)return;
   entered=false;
   store.leave(key).catch(()=>{});
 }
 async function publish(doc){
   writing=true;
   const done=deadline();
   const first=!entered,started=clock();
   try{
     const result=await (first?store.enter(key,doc):store.write(key,doc));
     if(first)entered=true;
     if(closed){remove();return}
     // Use the database clock for TTL and action age. Visitors' laptops can
     // disagree by minutes. Never trust a timestamp inside the pose body.
     const stamp=Date.parse(result?.$updatedAt);
     if(result?.$id!==key||!Number.isFinite(stamp))return stop('unavailable');
     stats?.note('write',clock()-started);
     lastAck=clock();offset=stamp-lastAck;failures=0;
     syncClock?.(stamp);
     if(first){full();discover()}
     const p=unpack(result,tag,stamp);
     if(p)countBow(p,stamp);
   }catch(error){
     if(closed)return;
     writer.invalidate();
     if(error?.code===409&&doc.spot!==key){
       busy(Number(doc.spot.slice(1)));
     }else recover(error,first);
   }finally{done();writing=false}
   // Reconsider a coalesced stop or action immediately after the previous
   // write, without opening a second request while it is in flight.
   if(!closed&&entered&&!hidden())flushPose(clock());
 }
 function flushPose(at){
   if(writing||at<quietUntil)return;
   // Fold the latest early emote into the first authorised write. Use
   // the current pose and the original animation time. The normal sender
   // discards expired emotes and never queues a second copy.
   if(opening){
     if(!stillPlaying||stillPlaying(opening.action))writer.queue(opening.action,opening.at);
     opening=null;
   }
   const next=writer.take(at,scans?here:Infinity,at<limitedUntil);
   if(next)publish(next);
 }
 function pump(){
   if(closed||!writer||hidden())return;
   const at=clock();
   if(entered&&at-lastAck>LEASE)return stop('retry');
   const nextHall=hallAt(pos);
   if(nextHall!==hall){
     cancelScan();
     hall=nextHall;here=1;
     scanAt=Math.max(lastScan+1100,at+200);
     if(entered){
       for(const [k,p] of peers)if(!p.friend&&p.hall!==hall)peers.delete(k);
       full();
     }
   }
   writer.sample(at);
   if(at<quietUntil)return;
   flushPose(at);
   if(!entered)return;
   if(!listing&&at>=scanAt)discover();
   if(!listing&&!checking&&at>=recheckAt)recheck();
   if(at<expireAt)return;
   expireAt=at+240;
   let changed=false;
   const t=now();
   for(const [k,p] of peers){
     if(p.at<t-LEASE){peers.delete(k);changed=true}
     // One shared read for a moving peer that unexpectedly goes silent,
     // including SDK reconnects with an unchanged set of channels.
     else if(!p.checked&&(p.vx||p.vz)&&t-p.at>(here>30||at<limitedUntil?1800:1250)){
       p.checked=true;
       recheckAt=Math.min(recheckAt,Math.max(at,checkedAt+(at<limitedUntil?4000:1100)));
     }
   }
   if(changed)full();
 }
 function frame(){
   if(closed||!writer||!entered||hidden())return;
   const at=clock();
   if(writer.frame(at))flushPose(at);
 }
 function send(action=0,recipient=0){
   if(closed)return false;
   if(!entered){
     if(!isEmote(action)||hidden())return false;
     opening={action,at:clock()};return true;
   }
   writer.queue(action,clock(),recipient);pump();return true;
 }
 function close(){
   if(closed)return;
   closed=true;clearTimeout(timer);unsubscribe?.();stats?.note('subscriptions',0);stats?.note('slow',0);remove();
   for(const handle of pending)clearTimeout(handle);
   pending.clear();
 }
 function stop(phase){if(!closed){close();fail(phase)}}
 function tick(){
   pump();
   if(!closed)timer=setTimeout(tick,hidden()?1000:writer.moving?40:80);
 }
 // Stagger account lookup as well as the first insert on a public launch.
 // Rendering and local input do not wait for the directory.
 const ready=partyTag(party).then(hash=>{
   tag=hash;
   if(!closed)timer=setTimeout(start,random()*spread);
 },()=>stop('unavailable'));
 return {send,close,ready,frame};
}
