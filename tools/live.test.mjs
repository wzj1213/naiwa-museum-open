// Integration coverage runs on an ephemeral loopback port with its own world.
import {test} from 'node:test';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {get} from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {brotliDecompressSync,gunzipSync} from 'node:zlib';
import {WebSocket} from 'ws';
import {museumServer} from '../serve.mjs';
import {VERSION,PRAYERS,packPose,STATUS,SEAT_BITS,BUSY,SITES,FRAME,DELTA,STRIDE,peerState,SIGN,LAUGH,HOMAGE} from '../src/protocol.js';
import {seats} from '../src/rooms.js';
const root=fileURLToPath(new URL('../web/',import.meta.url));

function load(port,path,headers={},method='GET'){
 return new Promise((resolve,reject)=>{
   get({port,host:'127.0.0.1',path,headers,method},res=>{
     const data=[];
     res.on('error',reject);
     res.on('data',b=>data.push(b));
     res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,data:Buffer.concat(data)}));
   }).once('error',reject);
 });
}
async function start(t,capacity=2){
 const m=museumServer({root,capacity,origin:'http://localhost'});
 t.after(()=>m.close());
 m.app.listen(0,'127.0.0.1');await once(m.app,'listening');
 const port=m.app.address().port;
 async function connect(party='',v=VERSION,success=true){
   const ws=new WebSocket('ws://127.0.0.1:'+port+'/live',{origin:'http://localhost'});
   await once(ws,'open');
   const ready=once(ws,success?'message':'close');
   ws.send(JSON.stringify({v,party}));
   const [data]=await ready;
   return success?{ws,hello:JSON.parse(data)}:data;
 }
 return {m,connect,port};
}

test('delivery serves the exact release, with compressed assets and no private paths',async t=>{
 const {port}=await start(t);
 const base=await load(port,'/');
 assert.equal(base.status,200);
 assert.equal(base.headers['cache-control'],'no-cache');
 for(const [algorithm,unpack] of [['br',brotliDecompressSync],['gzip',gunzipSync]]){
   const encoded=await load(port,'/index.html',{'Accept-Encoding':algorithm});
   assert.deepEqual(unpack(encoded.data),base.data);
   assert.equal(encoded.headers.vary,'Accept-Encoding');
   assert.equal(encoded.headers['content-encoding'],algorithm);
   assert.equal((await load(port,'/',{'Accept-Encoding':algorithm,'If-None-Match':encoded.headers.etag})).status,304);
 }
 const coding=await load(port,'/',{'Accept-Encoding':'gzip, br;q=0'});
 assert.equal(coding.headers['content-encoding'],'gzip');
 for(const view of ['fountain','cupola','ambulatory','aurora','laurel','cantata','cosmos'])assert.deepEqual((await load(port,'/?view='+view)).data,base.data);
 const contents=base.data.toString('utf8');
 const packs=JSON.parse(contents.split('window.packs=')[1].split(';')[0]);
 const tiles=JSON.parse(contents.split('window.tiles=')[1].split(';')[0]);
 assert.deepEqual(Object.values(packs).flat().sort(),Object.keys(tiles).sort());
 assert.equal(packs['prints.bin'].length,107);
 assert.equal(packs['nave.bin'].length,21);
 assert.ok(['copper','ashlar','walnut','pavestone','gild'].every(k=>packs['surfaces.bin'].includes(k)));
 const entries=JSON.parse(readFileSync(root+'arrival.json'));
 const manifest=JSON.parse(readFileSync(root+'manifest.json'));
 assert.ok(entries.length>=10&&entries.length<=15&&entries.every(k=>manifest.includes(k)));
 const assets=JSON.parse(contents.split('window.files=')[1].split(';')[0]);
 const editions=Object.keys(assets).filter(key=>/-imagegen-[a-f0-9]{16}\.webp$/.test(assets[key]));
 assert.ok(editions.length>=12,'missing painted editions');
 for(const id of editions){
   assert.deepEqual((await load(port,'/?view='+id)).data,base.data);
   const original=assets[id+'-source'],paint=assets[id];
   assert.ok(tiles[id]&&!(id+'-source' in tiles));
   assert.match(paint,/-imagegen-[a-f0-9]{16}\.webp$/);
   assert.notEqual(original,paint);
   for(const path of [original,paint]){
     assert.ok(manifest.includes(path)&&!entries.includes(path),'comparison files must load on demand');
     const response=await load(port,'/'+path);
     assert.equal(response.status,200);
     assert.match(response.headers['content-type'],/^image\/(jpeg|webp)$/);
   }
 }
 for(const [id,type] of [['laughter','audio/mpeg'],['wheel','image/webp']]){
   const path=assets[id];
   assert.ok(manifest.includes(path)&&!entries.includes(path));
   const part=await load(port,'/'+path);
   assert.equal(part.status,200);
   assert.equal(part.headers['content-type'],type);
   assert.deepEqual(part.data,readFileSync(root+path));
 }
 for(const name of ['nave','prints','surfaces']){
   const key=entries.find(k=>k.startsWith('assets/'+name+'-'));
   assert.ok(key);
   const ids=packs[name+'.bin'];
   const packed=readFileSync(root+key);
   const blob=await load(port,'/'+key,{'Accept-Encoding':'br'});
   assert.deepEqual(brotliDecompressSync(blob.data),packed);
   let pos=0,n=0;
   while(pos<packed.length){
     const size=packed.readUInt32LE(pos);pos+=4;
     assert.equal(packed.toString('ascii',pos,pos+4),'RIFF');
     assert.equal(packed.readUInt32LE(pos+4)+8,size);
     assert.equal(packed.toString('ascii',pos+8,pos+12),'WEBP');
     const fallback=tiles[ids[n]];
     assert.ok(manifest.includes(fallback),'missing individual tile '+ids[n]);
     assert.deepEqual(packed.subarray(pos,pos+size),readFileSync(root+fallback),'preview mismatch for '+ids[n]);
     pos+=size;n++;
   }
   assert.equal(pos,packed.length);assert.equal(n,ids.length);
 }
 for(const key of manifest){
   const res=await load(port,'/'+key+'?v=1',{},'HEAD');
   assert.equal(res.status,200);assert.equal(res.data.length,0);
   assert.ok(+res.headers['content-length']>0);assert.ok(res.headers['cache-control'].includes('immutable'));
 }
 for(const key of ['/../serve.mjs','/src/main.js','/manifest.json','/assets/','/review/index.html','/%2e%2e/index.html','/live']){
   assert.equal((await load(port,key)).status,404);
 }
 assert.equal((await load(port,'/',{},'POST')).status,405);
 assert.deepEqual(JSON.parse((await load(port,'/healthz')).data),{online:0,capacity:2,ok:true});
});
test('other origins are refused, incompatible clients do not consume seats',async t=>{
 const {port,connect}=await start(t);
 const ws=new WebSocket('ws://127.0.0.1:'+port+'/live',{origin:'https://invalid.example'});
 const [,res]=await once(ws,'unexpected-response');res.resume();assert.equal(res.statusCode,403);
 assert.equal(await connect('',VERSION+1,false),4002);
 assert.equal(await connect('invalid',VERSION,false),4002);
 assert.equal(JSON.parse((await load(port,'/healthz')).data).online,0);
});
test('full visitors can load artwork, then join when a slot opens',async t=>{
 const {port,connect}=await start(t,1);
 const a=await connect();
 assert.equal(await connect('',VERSION,false),4013);
 assert.equal((await load(port,'/')).status,200);
 const gone=once(a.ws,'close');a.ws.close();await gone;
 const b=await connect();
 assert.equal(b.hello.number,1);
 const closed=once(b.ws,'close');b.ws.send('bad-pose');
 assert.equal((await closed)[0],4008);
});
test('two real WebSockets hear the same altar and report one shared attendance', {timeout:6000},async t=>{
 const {connect,port}=await start(t);
 const [a,b]=await Promise.all([connect('ABCD2345'),connect('ABCD2345')]);
 const listen=ws=>new Promise(resolve=>ws.on('message',msg=>{
   if(msg[0]===PRAYERS&&msg.readUInt16LE(6)===2)resolve(msg);
 }));
 const heard=Promise.all([listen(a.ws),listen(b.ws)]);
 for(const {ws} of [a,b])ws.send(packPose({x:.56,z:2.01,yaw:.32,pitch:.25},1));
 const [first,second]=await heard;
 assert.deepEqual(first,second);assert.equal(first.readUInt32LE(1),2);
 assert.equal(JSON.parse((await load(port,'/healthz')).data).online,2);
});

function nextMessage(socket,accept){
 return new Promise(resolve=>{
   function receive(data,binary){
     if(!binary||!accept(data))return;
     socket.off('message',receive);resolve(data);
   }
   socket.on('message',receive);
 });
}
test('unrelated visitors can exchange bows while a third sees both recipients in one frame',{timeout:6000},async t=>{
 const {connect,m}=await start(t,3);
 const a=await connect(),b=await connect();
 const north={x:0,z:6.5,yaw:0,pitch:-.22},south={x:0,z:4,yaw:Math.PI,pitch:-.22};
 const sight=[a,b].map(p=>nextMessage(p.ws,m=>m[0]===FRAME&&m.length===1+STRIDE));
 a.ws.send(packPose(north));b.ws.send(packPose(south));
 await Promise.all(sight);
 function addressed(peer){
   return nextMessage(peer.ws,m=>(m[0]===DELTA||m[0]===FRAME)&&m.length===1+STRIDE+2&&
     m[9]===HOMAGE&&m.readUInt16LE(1+STRIDE)===peer.hello.id);
 }
 const sent=addressed(b);
 a.ws.send(packPose(north,HOMAGE,b.hello.id));await sent;
 const back=addressed(a);
 b.ws.send(packPose(south,HOMAGE,a.hello.id));await back;
 const c=await connect();
 const seen=nextMessage(c.ws,m=>m[0]===FRAME&&m.length===1+2*(STRIDE+2));
 c.ws.send(packPose({...north,x:2.5,z:5.25,yaw:Math.PI/2}));
 const frame=await seen,view=new DataView(frame.buffer,frame.byteOffset,frame.length);
 const pair=[peerState(view,1),peerState(view,1+STRIDE+2)];
 assert.ok(pair.every(p=>p.action===HOMAGE&&!p.friend));
 assert.deepEqual(pair.map(p=>p.recipient),pair.map(p=>p.id).reverse());
 assert.equal(m.ensemble.total,0);
});
test('two sockets contest seat 120, then reclaim it after standing up and disconnecting',{timeout:7000},async t=>{
 const {connect}=await start(t);
 const a=await connect(),b=await connect(),s=seats.at(-1);
 const pose=packPose({x:s.x,z:s.z,level:s.level,seat:s.id,yaw:s.yaw,pitch:.2});
 const occupied=client=>nextMessage(client.ws,b=>b[0]===STATUS&&(b[SEAT_BITS+14]&128));
 const vacant=client=>nextMessage(client.ws,b=>b[0]===STATUS&&!(b[SEAT_BITS+14]&128));
 const taken=occupied(b);a.ws.send(pose);await taken;
 const denied=nextMessage(b.ws,msg=>msg[0]===BUSY);b.ws.send(pose);
 assert.equal((await denied)[1],s.id);
 const released=vacant(b);
 a.ws.send(packPose({x:s.x,z:s.z-1,level:s.level,yaw:s.yaw,pitch:0}));await released;
 const acquired=occupied(a);b.ws.send(pose);await acquired;
 const left=vacant(a);b.ws.close();await left;
 const again=occupied(a);a.ws.send(pose);await again;
});
test('the last hanging has its own shared prayer event',{timeout:6000},async t=>{
 const {connect}=await start(t);
 const site=SITES.at(-1);
 const a=await connect(),b=await connect();
 const delivered=nextMessage(a.ws,d=>d[0]===PRAYERS&&d[5]===site.code&&d.readUInt16LE(6)===2);
 for(const {ws} of [a,b])ws.send(packPose({x:site.x+1,z:site.z,yaw:1.57,pitch:.1},site.code));
 const ev=await delivered;
 assert.equal(ev[5],144);assert.equal(ev.readUInt32LE(8),2);
});

test('a visitor joining mid-gesture sees both actions and their elapsed times', {timeout:6000},async t=>{
 const {connect,m}=await start(t,3);
 const party='TYY3ZFTS';
 const [a,b]=await Promise.all([connect(party),connect(party)]);
 a.ws.send(packPose({x:-22.52,z:8.43,yaw:4.93,pitch:.09},SIGN));
 b.ws.send(packPose({x:-22.52,z:7.03,yaw:4.49,pitch:.09},LAUGH));
 await nextMessage(a.ws,packet=>packet[0]===FRAME&&packet.length===1+STRIDE&&packet[9]===LAUGH);
 const viewer=await connect(party);
 const observed=new Map();
 const both=nextMessage(viewer.ws,packet=>{
   if(packet[0]!==FRAME&&packet[0]!==DELTA)return false;
   const data=new DataView(packet.buffer,packet.byteOffset,packet.length);
   for(let i=1;i<packet.length;i+=STRIDE){
     const actor=peerState(data,i);
     if(actor.friend&&actor.action)observed.set(actor.id,actor);
   }
   return observed.size===2;
 });
 viewer.ws.send(packPose({x:-20.1,z:7.73,yaw:Math.PI/2,pitch:-.106}));
 await both;
 assert.equal(observed.get(a.hello.id).action,SIGN);
 assert.equal(observed.get(b.hello.id).action,LAUGH);
 for(const actor of observed.values())assert.ok(actor.age>0&&actor.age<2950);
 assert.equal(m.ensemble.total,0);
});
