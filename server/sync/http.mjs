import {CODE,POSE,VERSION,MAX_FRIENDS} from '../../src/protocol.js';
import {readPose} from '../pose.mjs';
import {syncWorld} from './world.mjs';
import {d1Store} from './store.mjs';

const bytes=512;
const reply=(status,data,extra={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...extra}});
const error=(status,reason)=>reply(status,{reason});
const bound=(n,min,max,fallback)=>Math.min(max,Math.max(min,Math.floor(Number(n))||fallback));

async function readBody(request){
 const reader=request.body?.getReader();
 if(!reader)return null;
 const data=new Uint8Array(bytes);
 let n=0;
 while(true){
   const {done,value}=await reader.read();
   if(done)break;
   if(n+value.length>bytes){await reader.cancel();return null}
   data.set(value,n);n+=value.length;
 }
 return JSON.parse(new TextDecoder().decode(data.subarray(0,n)));
}

async function parse(data){
 if(!data||typeof data.session!=='string'||!/^[a-f0-9]{48}$/.test(data.session))return null;
 // The random session is a per-tab capability, never a public visitor ID.
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data.session));
 const token=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 if(data.leave===true)return {token,leave:true};
 const {seq,party,lite,pose}=data;
 if(!Number.isSafeInteger(seq)||seq<1||seq>2147483647||typeof lite!=='boolean'||
    typeof party!=='string'||(party&&!CODE.test(party))||!Array.isArray(pose)||pose.length!==POSE||
    !pose.every(v=>Number.isInteger(v)&&v>=0&&v<=255))return null;
 const parsed=readPose(Uint8Array.from(pose),data.recipient);
 const known=seq>1&&Number.isSafeInteger(data.known)&&data.known>0?data.known:0;
 return parsed?{token,seq,party,lite,pose:parsed,known}:null;
}

// Standard Web API entry point. Only the backend sees database credentials.
// The request URL and the public page must have the same origin.
export async function handleSync(request,env={},getStore=()=>env.DB&&d1Store(env.DB)){
 if(request.method!=='POST')return reply(405,{reason:'method'},{Allow:'POST'});
 const origin=request.headers.get('Origin');
 if(!origin||origin!==(env.PUBLIC_ORIGIN||new URL(request.url).origin))return error(403,'origin');
 if(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')return error(415,'type');
 if(Number(request.headers.get('Content-Length'))>bytes)return error(413,'size');
 let input;
 try{
   const data=await readBody(request);
   if(data&&data.v!==VERSION)return error(409,'version');
   input=await parse(data);
 }catch{}
 if(!input)return error(400,'input');
 try{
   const store=getStore();
   if(!store)return error(503,'setup');
   const result=await syncWorld(store,input,{
     now:Date.now(),
     capacity:bound(env.MAX_VISITORS,1,4000,800),
     near:bound(env.VISIBLE_PEERS,MAX_FRIENDS,18,10)
   });
   if(result.reason==='expired')return error(410,'expired');
   if(result.reason==='full')return reply(429,result,{'Retry-After':'15'});
   if(!result.left)result.interval=bound(env.SYNC_INTERVAL_MS,500,2500,950);
   return reply(200,result);
 }catch{
   // Do not leak database URLs, SQL, credentials, or sessions into errors.
   return error(503,'storage');
 }
}
