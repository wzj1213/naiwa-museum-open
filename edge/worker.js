import {Ensemble,startRelay} from '../server/ensemble.mjs';

const number=(value,fallback,min,max)=>Math.max(min,Math.min(max,Math.floor(Number(value))||fallback));

// Every connection, including those from other regions, is forwarded to
// one named Durable Object. The front-door Worker has no visitor state.
export default {
 fetch(request,env){
   const url=new URL(request.url);
   if(url.pathname!=='/live'&&url.pathname!=='/healthz')return env.ASSETS.fetch(request);
   if(request.method!=='GET')return new Response(null,{status:405});
   if(url.pathname==='/live'){
     if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response(null,{status:426});
     if(request.headers.get('Origin')!==(env.PUBLIC_ORIGIN||url.origin))return new Response(null,{status:403});
   }
   const id=env.MUSEUM.idFromName('naiwa');
   return env.MUSEUM.get(id).fetch(request);
 }
};

// The real-time world is ephemeral, exactly like the Node server. A live
// simulation needs a timer only while there are connected viewers.
export class Museum{
 constructor(_state,env){
   this.world=new Ensemble({near:number(env.VISIBLE_PEERS,10,8,18)});
   this.limit=number(env.MAX_VISITORS,800,1,4000);
   this.pending=0;
   this.stopRelay=null;
 }
 fetch(request){
   const world=this.world;
   if(new URL(request.url).pathname==='/healthz'){
     return Response.json({online:world.members.size,capacity:this.limit,ok:true},{headers:{'Cache-Control':'no-store'}});
   }
   if(this.pending+world.members.size>=this.limit+64)return new Response(null,{status:503});
   const [client,socket]=Object.values(new WebSocketPair());
   let visitor=null,closed=false;
   this.pending++;
   const timeout=setTimeout(()=>finish(4008,'timeout'),7000);
   const finish=(code,reason)=>{
     if(closed)return;
     closed=true;clearTimeout(timeout);
     if(visitor)world.leave(visitor);
     else this.pending--;
     if(!world.members.size){this.stopRelay?.();this.stopRelay=null;world.tick()}
     try{socket.close(code,reason)}catch{}
   };
   const peer={
     get readyState(){return socket.readyState},
     get bufferedAmount(){return socket.bufferedAmount||0},
     send(frame){try{socket.send(frame)}catch{queueMicrotask(()=>finish(4008,'closed'))}},
     terminate(){finish(4008,'congested')}
   };
   socket.binaryType='arraybuffer';
   socket.accept();
   socket.addEventListener('close',()=>finish(1000,'bye'));
   socket.addEventListener('error',()=>finish(4008,'closed'));
   socket.addEventListener('message',event=>{
     if(closed)return;
     if(!visitor){
       if(world.members.size>=this.limit)return finish(4013,'full');
       if(typeof event.data!=='string'||event.data.length>384)return finish(4002,'join');
       let info;
       try{info=JSON.parse(event.data)}catch{}
       visitor=world.join(peer,info);
       if(!visitor)return finish(4002,'version');
       clearTimeout(timeout);this.pending--;
       if(!this.stopRelay)this.stopRelay=startRelay(world);
       return;
     }
     if(!(event.data instanceof ArrayBuffer)||!world.receive(visitor,new Uint8Array(event.data)))finish(4008,'invalid');
   });
   return new Response(null,{status:101,webSocket:client});
 }
}
