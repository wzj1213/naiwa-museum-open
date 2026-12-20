// Loopback test fixture, not an Appwrite server. Implements the narrow REST
// and Realtime contract used by the static bundle. Does not verify identity.
import {createServer} from 'node:http';
import {createReadStream,readFileSync} from 'node:fs';
import {WebSocketServer} from 'ws';

const web=new URL('../../dist-appwrite/',import.meta.url);
const docs='/v1/databases/demo/collections/visitors/documents';
const prefix='databases.demo.collections.visitors.documents.';
const json=(res,data,code=200)=>{
 res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});
 res.end(JSON.stringify(data));
};
export async function localAppwrite({serve=false,latency=0,notify=0,noConfig=false}={}){
 const files=serve?new Set(['index.html',...JSON.parse(readFileSync(new URL('manifest.json',web)))]):null;
 const db=new Map(),sockets=new Map(),channels=[],events=[];
 const calls={account:0,enter:0,write:0,leave:0,list:0,byId:0,delivered:0};
 const wss=new WebSocketServer({noServer:true});
 function publish(doc,action){
   const channel=prefix+doc.$id;
   events.push([action,doc]);
   const frame=JSON.stringify({type:'event',data:{events:[channel+'.'+action],
     channels:[channel,prefix.slice(0,-1)],timestamp:doc.$updatedAt,payload:doc}});
   const targets=[];
   for(const [socket,ids] of sockets)if(ids.has(channel))targets.push(socket);
   const deliver=()=>{
     for(const socket of targets)if(socket.readyState===1){socket.send(frame);calls.delivered++}
   };
   if(notify&&targets.length)setTimeout(deliver,notify);
   else deliver();
 }
 const server=createServer(async(req,res)=>{
   const url=new URL(req.url,'http://localhost'),path=url.pathname;
   if(path==='/appwrite.json')return json(res,noConfig?{}:config);
   if(serve&&files.has(path==='/'?'index.html':path.slice(1))){
     const mime={html:'text/html; charset=utf-8',js:'text/javascript',mp3:'audio/mpeg',webp:'image/webp',woff2:'font/woff2',jpg:'image/jpeg'};
     const name=path==='/'?'index.html':path.slice(1);
     res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)]||'application/octet-stream'});
     createReadStream(new URL(name,web)).pipe(res);return;
   }
   if(path==='/favicon.ico'){res.writeHead(204);res.end();return}
   if(req.headers['x-appwrite-project']!=='test')return json(res,{message:'Bad project'},401);
   if(path==='/v1/account'){calls.account++;return json(res,{$id:'local-user'})}
   if(path!==docs&&!path.startsWith(docs+'/'))return json(res,{message:'Not found'},404);
   let body='';
   for await(const chunk of req)body+=chunk;
   if(latency)await new Promise(r=>setTimeout(r,latency));
   if(req.method==='GET'){
     calls.list++;
     let rows=[...db.values()],limit=25;
     for(const value of url.searchParams.values()){
       const q=JSON.parse(value),field=q.attribute,arg=q.values?.[0];
       if(q.method==='equal'&&field==='$id')calls.byId++;
       if(q.method==='greaterThan')rows=rows.filter(d=>d[field]>arg);
       if(q.method==='or')rows=rows.filter(d=>q.values.some(v=>v.values.includes(d[v.attribute])));
       if(q.method==='equal')rows=rows.filter(d=>q.values.includes(d[field]));
       if(q.method==='orderDesc')rows.sort((a,b)=>b[field].localeCompare(a[field]));
       if(q.method==='limit')limit=arg;
     }
     return json(res,{total:rows.length,documents:rows.slice(0,limit)});
   }
   const {documentId,data,permissions}=body?JSON.parse(body):{};
   const create=req.method==='POST',id=create?documentId:path.slice(docs.length+1);
   if(!create&&!db.has(id))return json(res,{message:'Not found'},404);
   if(req.method==='DELETE'){
     calls.leave++;const old=db.get(id);db.delete(id);publish(old,'delete');
     res.writeHead(204);res.end();return;
   }
   if(create&&db.has(id)||[...db.values()].some(d=>d.$id!==id&&d.spot===data.spot))
     return json(res,{message:'Unique constraint'},409);
   const doc={...data,$id:id,$updatedAt:new Date().toISOString(),$permissions:permissions||db.get(id)?.$permissions};
   db.set(id,doc);calls[create?'enter':'write']++;publish(doc,create?'create':'update');
   return json(res,doc,create?201:200);
 });
 server.on('upgrade',(req,socket,head)=>{
   const u=new URL(req.url,'http://localhost');
   const ids=u.searchParams.getAll('channels[]');
   channels.push(ids);
   if(u.pathname!=='/v1/realtime'||u.searchParams.get('project')!=='test'||!ids.length||ids.length>10||
     ids.some(k=>!k.startsWith(prefix)||!/^v[0-9a-f]{10}$/.test(k.slice(prefix.length)))){
     socket.destroy();return;
   }
   wss.handleUpgrade(req,socket,head,ws=>{
     sockets.set(ws,new Set(ids));
     ws.on('close',()=>sockets.delete(ws));
     ws.send(JSON.stringify({type:'connected',data:{user:{$id:'local-user'}}}));
   });
 });
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const config={endpoint:origin+'/v1',projectId:'test',databaseId:'demo',collectionId:'visitors'};
 async function close(){
   for(const ws of sockets.keys())ws.terminate();
   wss.close();server.closeAllConnections();
   await new Promise(r=>server.close(r));
 }
 return {origin,config,close,db,calls,channels,sockets,events};
}
