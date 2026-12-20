import {visitMode,multiplayer,isModal} from './base.js';
import {pulse} from './pulse.js';
import {FRAME,DELTA,PRAYERS,STATUS,STRIDE,VERSION,peerCount,peerState,peerPose,HOMAGE,isEmote,CODE,SITES,BUSY,hallCount,SEAT_BITS,STATUS_TOTAL} from './protocol.js';
import {socketMotion} from './socket-motion.js';
import {seats} from './rooms.js';
import {track,interpolate} from './peer-motion.js';

const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>alphabet[v&31]).join('');
export function partyKey(value=''){
 const raw=value.trim().toUpperCase().split('JOIN=').at(-1).split('&')[0].replace(/[-\s]/g,'');
 return CODE.test(raw)?raw:'';
}
export function choir(api,events){
 const {pos,request,small}=api;
 const peers=new Map(),taken=new Set();
 const counts={number:1,total:0,scores:SITES.map(()=>0),halls:Array(hallCount).fill(0),id:0,phase:multiplayer?'joining':visitMode,party:partyKey(location.hash.slice(1))||makeCode()};
 let socket=null,transport=null,stats,retry=0,backoff=0,solo=!multiplayer,active=true,initial=true;
 let frame=0,paused=false,motion=null,idleTimer;
 const refresh=()=>events.status(counts,peers);
 const status=s=>{counts.phase=s;refresh()};
 function clear(){
   motion?.clear();motion=null;
   for(const p of peers.values())events.leave(p);
   peers.clear();counts.number=1;counts.halls.fill(0);taken.clear();request();
 }
 function send(action=0,force=false,recipient=0){
   if(counts.phase!=='live'){
     return counts.phase==='joining'&&visitMode==='appwrite'&&isEmote(action)&&!!transport?.send?.(action);
   }
   if(transport)return transport.send(action,recipient);
   return motion?.send(action,force,recipient)??false;
 }
 function snapshot(view,full,now,ms=0){
   const count=ms?view.length:peerCount(view);
   if(count<0)return;
   const mark=++frame;
   let changed=false,positions=false,gesture=false;
   let offset=1,directed;
   for(let i=0;i<count;i++){
     const next=ms?peerPose(...view[i]):peerState(view,offset);
     offset+=STRIDE+(next.action===HOMAGE?2:0);
     const sample=ms&&view[i][9]?.seq?view[i][9]:undefined;
     let peer=peers.get(next.id);
     if(!peer){
       peer={...next,from:next,into:next,at:now,since:-1e6,dt:.118,sample};
       peers.set(next.id,peer);events.enter(peer);changed=true;
     }else{
       if(sample&&sample.seq<=peer.sample?.seq){peer.mark=mark;continue}
       if(track(peer,next,now,ms,sample))positions=true;
     }
     peer.mark=mark;
     if(next.action!==peer.action)gesture=true;
     const start=now-next.age/1000;
     if(next.action&&(sample?peer.gesture!==sample.gesture:next.action!==peer.action||next.recipient!==peer.recipient||Math.abs(peer.since-start)>.24)){
       peer.gesture=sample?.gesture;
       peer.since=start;
       // A spectator may receive both visitors together for the first
       // time. Resolve directed actions only after both poses are known.
       if(next.action===HOMAGE)(directed??=[]).push([peer,next]);
       else events.gesture(peer,next);
       gesture=true;
     }
     peer.action=next.action;peer.recipient=next.recipient;
     peer.seat=next.seat;
   }
   if(full)for(const [id,p] of peers){
     if(p.mark!==mark){events.leave(p);peers.delete(id);changed=true}
   }
   if(directed)for(const [peer,next] of directed)events.gesture(peer,next);
   if(changed)refresh();
   if(changed||positions)events.positions(peers);
   if((changed||positions||gesture)&&!document.hidden&&!isModal())api.peerMove();
 }
 function disconnect(){
   clearTimeout(retry);clearTimeout(idleTimer);
   transport?.close();transport=null;
   const old=socket;socket=null;
   if(old){old.onclose=old.onmessage=old.onopen=null;old.close()}
   clear();
 }
 function reconnect(phase='retry'){
   disconnect();status(phase);
   if(!solo&&active&&!paused){
     const delay=(phase==='limited'?30000:phase==='full'?14000:Math.min(25000,650*2**Math.min(backoff++,6)))*(.8+Math.random()*.6);
     retry=setTimeout(connect,delay);
   }
 }
 function connect(){
   if(solo||!active||socket||transport||!multiplayer||paused)return;
   clearTimeout(retry);
   // Use the compile-time mode directly so other hosts never ship a
   // polling client or the Appwrite SDK, even with no network available.
   if(__VISIT_MODE__==='http'||__VISIT_MODE__==='appwrite'){
     status('joining');
     const options={pos,party:counts.party,lite:!!(small||api.quality.low),fail(phase){
       if(phase==='unavailable'||phase==='stale'){
         disconnect();solo=true;status(phase);
       }else reconnect(phase);
     }};
     if(__VISIT_MODE__==='http'){
       function receiveHTTP(msg,ms){
         api.atmosphere.syncClock(msg.epoch);
         const now=performance.now()/1000,first=counts.phase!=='live';
         counts.id=msg.id;counts.halls=msg.halls;
         counts.number=msg.halls.reduce((a,b)=>a+b,0);
         taken.clear();for(const id of msg.taken)taken.add(id);
         if(first){
           counts.scores.fill(0);
           if(msg.full){counts.party='';events.message('同行小组已满，你仍然在同一座馆内')}
           if(initial){events.arrive(msg.slot);initial=false}
           backoff=0;
         }
         if(first)counts.total=0;
         for(const [code,score,voices] of msg.scores){
           const diff=score-counts.scores[code-1];
           if(!diff)continue;
           if(!first&&voices&&diff>0)events.prayer(code,voices,score,now);
           counts.scores[code-1]=score;counts.total+=diff;
         }
         status('live');
         if(msg.busy&&pos.seat===msg.busy)api.walkUI?.unavailableSeat(msg.busy);
         snapshot(msg.peers,true,now,ms);
       }
       transport=pulse({...options,receive:receiveHTTP});
     }else{
       function receiveNearby(msg){
         if(msg.full){
           const first=counts.phase!=='live';
           if(first){
             counts.scores.fill(0);counts.total=0;backoff=0;
             if(initial){events.arrive(msg.slot);initial=false}
           }
           counts.id=msg.id;counts.number=msg.number;counts.halls[msg.hall]=msg.here;
           taken.clear();for(const seat of msg.taken)taken.add(seat);
           status('live');
         }
         snapshot(msg.peers,msg.full,performance.now()/1000,650);
       }
       const pending=transport={close(){}};
       import('./appwrite/index.js').then(({visit,syncStats})=>{
         if(transport!==pending)return;
         if(!stats&&new URLSearchParams(location.search).get('syncStats')==='1')stats=syncStats();
         transport=visit({...options,stats,spread:initial?2400:400,receive:receiveNearby,syncClock:api.atmosphere.syncClock,
           stillPlaying:action=>api.companions?.rite.action===action,
           busy(id){taken.add(id);if(pos.seat===id)api.walkUI?.unavailableSeat(id)},
           bow(code,voices){
             const score=++counts.scores[code-1];counts.total++;
             events.prayer(code,voices,score,performance.now()/1000);refresh();
           }});
       }).catch(()=>{if(transport===pending)options.fail('unavailable')});
     }
     return;
   }
   if(__VISIT_MODE__==='ws'){
     function receive(data){
       const now=performance.now()/1000;
       if(typeof data==='string'){
         const msg=JSON.parse(data);
         if(msg.v!==VERSION||!msg.id)return;
         api.atmosphere.syncClock(msg.epoch);
         const {id,number,halls,scores,total}=msg;
         taken.clear();for(const id of msg.taken) taken.add(id);
         Object.assign(counts,{id,number,halls,scores,total});
         if(msg.full){
            counts.party='';events.message('同行小组已满，你仍然在同一座馆内');
         }
         if(initial){events.arrive(msg.slot);initial=false}
         motion?.clear();
         motion=socketMotion(pos,data=>{
           if(!socket||socket.readyState!==1||socket.bufferedAmount>4096)return false;
           socket.send(data);return true;
         });
         backoff=0;status('live');send(0,true);
         return;
       }
       const v=new DataView(data),kind=v.getUint8(0);
       if(kind===FRAME||kind===DELTA)snapshot(v,kind===FRAME,now);
       if(kind===PRAYERS){
         counts.total=v.getUint32(1,true);
         for(let i=5;i+6<v.byteLength;i+=7){
            const code=v.getUint8(i),voices=v.getUint16(i+1,true),score=v.getUint32(i+3,true);
            counts.scores[code-1]=score;
            events.prayer(code,voices,score,now);
         }
         refresh();
       }
       if(kind===BUSY){
         const id=v.getUint8(1);
         taken.add(id);
         if(pos.seat===id)api.walkUI?.unavailableSeat(id);
       }
       if(kind===STATUS){
         counts.number=v.getUint16(1,true);
         for(let i=0;i<hallCount;i++)counts.halls[i]=v.getUint16(3+2*i,true);
         counts.total=v.getUint32(STATUS_TOTAL,true);
         taken.clear();
         for(let i=0;i<seats.length;i++)if(v.getUint8(SEAT_BITS+(i>>3))&(1<<(i&7)))taken.add(i+1);
         refresh();
       }
     }
     const u=new URL(__SOCKET_URL__||'./live',location.href);
     if(!__SOCKET_URL__)u.protocol=location.protocol==='https:'?'wss:':'ws:';
     let ws;
     try{ws=new WebSocket(u)}catch{return reconnect()}
     socket=ws;ws.binaryType='arraybuffer';
     ws.onopen=()=>{if(socket===ws)ws.send(JSON.stringify({v:VERSION,party:counts.party,lite:small||api.quality.low}))};
     ws.onmessage=e=>{if(socket===ws)receive(e.data)};
     ws.onclose=e=>{
       if(socket!==ws)return;
       if(e.code===4002){disconnect();status('stale');return}
       reconnect(e.code===4013?'full':'retry');
     };
   }
 }
 function separate(){
   if(!multiplayer)return;
   solo=!solo;disconnect();backoff=0;
   if(solo){status('solo');counts.scores.fill(0);counts.total=0;refresh()}
   else{status('joining');connect()}
 }
 function join(value){
   const key=partyKey(value);
   if(!multiplayer||!key)return false;
   if(key===counts.party&&counts.phase==='live')return true;
   solo=false;disconnect();counts.party=key;backoff=0;
   status('joining');connect();return true;
 }
 function leaveGroup(){join(makeCode());history.replaceState(null,'',location.pathname+location.search)}
 function update(t){
   motion?.sample();
   transport?.frame?.();
   let moving=false;
   for(const p of peers.values())if(interpolate(p,t))moving=true;
   return moving;
 }
 function stop(){active=false;disconnect()}
 window.addEventListener('pagehide',stop);
 window.addEventListener('pageshow',()=>{if(!active&&document.body.dataset.ready!=='failed'){active=true;connect()}});
 window.addEventListener('offline',()=>{paused=true;if(!solo)reconnect()});
 window.addEventListener('online',()=>{paused=false;connect()});
 window.addEventListener('hashchange',()=>{const key=partyKey(location.hash.slice(1));if(key)join(key)});
 document.addEventListener('visibilitychange',()=>{
   clearTimeout(idleTimer);
   if(!document.hidden){connect();send(0,true);request()}
   else if(visitMode==='appwrite'&&!solo){
     // Leave before the presence lease expires. Brief tab switches keep
     // their current seat and socket.
     idleTimer=setTimeout(()=>{if(document.hidden&&!solo){disconnect();status('joining')}},12000);
   }
 });
 if(multiplayer)connect();
 return {peers,counts,taken,send,update,separate,join,leaveGroup,refresh,stop,diagnostics:()=>stats?.read()};
}
