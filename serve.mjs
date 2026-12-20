import {createServer} from 'node:http';
import {createReadStream,readFileSync,statSync,existsSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {extname,join} from 'node:path';
import {WebSocketServer} from 'ws';
import {Ensemble,startRelay} from './server/ensemble.mjs';

const folder=fileURLToPath(new URL('./web/',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png',
 '.mp3':'audio/mpeg','.webp':'image/webp','.glb':'model/gltf-binary','.bin':'application/octet-stream'};
function collectAssets(root){
 const files=new Map();
 // All visitors share the exact bytes of the compressed, published files.
 // Pin the entrance assets first. The archive streams from disk once
 // the bounded cache is full, regardless of the number of galleries.
 let remaining=32*1024*1024;
 function include(route){
   const file=join(root,route);
   const type=types[extname(file)];
   if(!type)return;
   const encodings=new Map();
   for(const [enc,suffix] of [['br','.br'],['gzip','.gz'],['','']]){
     if(suffix&&!existsSync(file+suffix))continue;
     const {size,mtimeMs}=statSync(file+suffix);
     const bytes=size<=remaining?readFileSync(file+suffix):null;
     if(bytes)remaining-=size;
     encodings.set(enc,{bytes,size,file:file+suffix,type,etag:'"'+size+'-'+Math.round(mtimeMs)+'-'+enc+'"'});
   }
   files.set(route,encodings);
 }
 include('/index.html');
 const ordered=new Set();
 for(const name of ['arrival','manifest']){
   const path=join(root,name+'.json');
   if(existsSync(path))for(const key of JSON.parse(readFileSync(path)))ordered.add(key);
 }
 for(const key of ordered)include('/'+key);
 return files;
}
// Keep pending writes small when hundreds of clients request the same large
// compressed block. The backing storage is shared and a slow receiver only
// queues one slice, never an entire image per socket.
function sendBytes(res,body){
 const window=32768;
 if(body.length<=window)return res.end(body);
 let at=0;
 function write(){
    if(res.destroyed||res.writableEnded)return;
    if(at+window>=body.length)return res.end(body.subarray(at));
    const part=body.subarray(at,at+window);at+=window;
    if(res.write(part))setImmediate(write);
    else res.once('drain',write);
 }
 write();
}
const integer=(n,fallback,min,max)=>Number.isInteger(Number(n))?Math.min(max,Math.max(min,Number(n))):fallback;
export function museumServer({root=folder,capacity=process.env.MAX_VISITORS,near=process.env.VISIBLE_PEERS,
 origin=process.env.PUBLIC_ORIGIN,serveAssets=true}={}){
 let files=serveAssets?collectAssets(root):new Map();
 const ensemble=new Ensemble({near:integer(near,10,8,18)});
 const limit=integer(capacity,800,1,4000);
 const fixedOrigin=origin?new URL(origin).origin:null;
 let closing=false,streams=0;
 const pending=[];
 const maxTransfers=64;
 function sendFile(file,res,headers,bytes){
   res.writeHead(200,headers);
   let stream;
   streams++;
   res.once('close',()=>{
     streams--;stream?.destroy();
     while(streams<maxTransfers&&pending.length){
       const next=pending.shift();
       if(!next[1].destroyed)sendFile(...next);
     }
   });
   if(bytes)return sendBytes(res,bytes);
   stream=createReadStream(file,{highWaterMark:32768});
   stream.once('error',()=>res.destroy());
   stream.pipe(res);
 }
 const app=createServer({headersTimeout:12000,requestTimeout:15000,keepAliveTimeout:6500},(req,res)=>{
   res.setHeader('X-Content-Type-Options','nosniff');
   res.setHeader('Referrer-Policy','same-origin');
   const route=req.url.split('?',1)[0];
   if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{Allow:'GET, HEAD'});return res.end()}
   if(route==='/healthz'){
     res.writeHead(closing?503:200,{'Content-Type':'application/json','Cache-Control':'no-store'});
     return res.end(JSON.stringify({online:ensemble.members.size,capacity:limit,ok:!closing}));
   }
   if(route==='/favicon.ico'){res.writeHead(204);return res.end()}
   const item=files.get(route==='/'?'/index.html':route);
   if(!item){res.writeHead(404);return res.end()}
   const accepts=req.headers['accept-encoding']||'';
   const enc=['br','gzip'].find(k=>item.has(k)&&accepts.split(',').some(t=>t.trim().split(';')[0]===k&&!/;\s*q=0(?:\.0*)?$/.test(t)))||'';
   const {size,file,type,etag,bytes}=item.get(enc);
   res.setHeader('Cache-Control',route.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache');
   res.setHeader('ETag',etag);
   if(item.size>1)res.setHeader('Vary','Accept-Encoding');
   if(req.headers['if-none-match']===etag){res.writeHead(304);return res.end()}
   const headers={'Content-Type':type,'Content-Length':size,...(enc&&{'Content-Encoding':enc})};
   if(req.method==='HEAD'){res.writeHead(200,headers);return res.end()}
   if(streams<maxTransfers)sendFile(file,res,headers,bytes);
   else if(pending.length<6000)pending.push([file,res,headers,bytes]);
   else{res.writeHead(503,{'Retry-After':'2','Cache-Control':'no-store'});res.end()}
 });
 const ws=new WebSocketServer({noServer:true,maxPayload:384,perMessageDeflate:false,clientTracking:true});
 app.on('upgrade',(req,socket,head)=>{
   function reject(status){socket.end('HTTP/1.1 '+status+'\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')}
   if(closing||ws.clients.size>=limit+64)return reject('503 Busy');
   if(req.url!=='/live'||req.method!=='GET')return reject('404 Not Found');
   try{
     const site=new URL(req.headers.origin);
     if(!['http:','https:'].includes(site.protocol)||(fixedOrigin?site.origin!==fixedOrigin:site.host!==req.headers.host))return reject('403 Forbidden');
   }catch{return reject('403 Forbidden')}
   ws.handleUpgrade(req,socket,head,client=>ws.emit('connection',client,req));
 });
 ws.on('connection',client=>{
   let p=null;
   client.alive=true;
   const timeout=setTimeout(()=>{if(!p)client.terminate()},7000);
   client.on('error',()=>client.terminate());
   client.on('pong',()=>{client.alive=true});
   client.on('close',()=>{clearTimeout(timeout);ensemble.leave(p)});
   client.on('message',(data,isBinary)=>{
     if(client.readyState!==1)return;
     if(!p){
       if(ensemble.members.size>=limit)return client.close(4013,'full');
       if(isBinary)return client.close(4002,'join');
       let info;try{info=JSON.parse(data.toString())}catch{}
       p=ensemble.join(client,info);
       if(!p)return client.close(4002,'version');
       clearTimeout(timeout);return;
     }
     if(!isBinary||!ensemble.receive(p,data))client.close(4008,'invalid');
   });
 });
 const stopRelay=startRelay(ensemble);
 const pulse=setInterval(()=>{
   for(const client of ws.clients){
     if(!client.alive)client.terminate();
     else{client.alive=false;client.ping()}
   }
 },24000);
 function close(){
   closing=true;stopRelay();clearInterval(pulse);
   for(const c of ws.clients)c.terminate();
   ws.close();
   return new Promise(resolve=>{
     const force=setTimeout(()=>app.closeAllConnections(),4000);force.unref();
     app.close(()=>{clearTimeout(force);resolve()});
   });
 }
 return {app,ensemble,ws,close,limit,reload(){files=collectAssets(root)}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const host=process.env.HOST||'127.0.0.1',port=integer(process.env.PORT,4179,1,65535);
 const museum=museumServer();
 museum.app.listen({port,host,backlog:2048},()=>console.log('神圣奶蛙博物馆  http://'+host+':'+port+'/  ·  联机上限 '+museum.limit));
 process.once('SIGTERM',museum.close);process.once('SIGINT',museum.close);
}
