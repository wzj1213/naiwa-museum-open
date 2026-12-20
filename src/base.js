export const $=id=>document.getElementById(id);
export const $$=css=>[...document.querySelectorAll(css)];
export const ico=(name,cls='')=>'<svg class="ico '+cls+'" aria-hidden="true"><use href="#'+name+'"/></svg>';
export const elem=(tag,cls,parent)=>{
 const el=document.createElement(tag); if(cls)el.className=cls;if(parent)parent.append(el);return el;
};
// Network assets and multiplayer are independent. A static site loads
// external files exactly like a live museum, without a socket or API.
export const online=typeof __ONLINE__!=='undefined'&&__ONLINE__;
export const visitMode=typeof __VISIT_MODE__==='undefined'?'file':__VISIT_MODE__;
export const multiplayer=visitMode==='http'||visitMode==='ws'||visitMode==='appwrite';
const urls=new Map();
const unpackedFrom=new Map();
const requestOptions=retry=>({
 ...(retry?{cache:'reload'}:{}),
 ...(globalThis.AbortSignal?.timeout?{signal:AbortSignal.timeout(45000)}:{})
});
export async function loadBlocks(loaded){
 if(!online)return;
 const {unpack}=await import('./models.js');
 await Promise.all(['prayer.bin','relief.bin','angel.glb','frog.glb','bronze.glb'].map(async id=>{
   const path=window.files[id];
   let buffer;
   for(let i=0;i<3;i++){
     try{
       const response=await fetch(path,requestOptions(i));
       if(!response.ok)throw Error('Model '+response.status);
       buffer=await response.arrayBuffer();
       if(id!=='relief.bin')buffer=await unpack(buffer,id==='prayer.bin');
       break;
     }catch(error){
       if(i===2)throw error;
       await new Promise(done=>setTimeout(done,340+i*550+Math.random()*600));
     }
   }
   window.files[id]=buffer;
   loaded?.();
 }));
}
function binary(value){
 const comma=value.indexOf(',');
 const chars=atob(value.slice(comma+1));
 const bytes=new Uint8Array(chars.length);
 for(let i=0;i<chars.length;i++)bytes[i]=chars.charCodeAt(i);
 return bytes;
}
// Each record is a little-endian length followed by one WebP. Validate
// the entire collection before handing any URLs to the texture loader.
function unpackPrints(bytes,ids){
 const source=new Blob([bytes]),v=new DataView(bytes),images=[];
 let i=0;
 for(const key of ids){
   const n=v.getUint32(i,true);i+=4;
   if(n<16||i+n>bytes.byteLength||v.getUint32(i)!==0x52494646||v.getUint32(i+8)!==0x57454250||
      v.getUint32(i+4,true)!==n-8)throw Error('Incomplete artwork '+key);
   images.push([key,source.slice(i,i+n,'image/webp')]);i+=n;
 }
 if(i!==bytes.byteLength)throw Error('Incorrect artwork pack');
 for(const [key,img] of images){
   if(window.tiles[key])unpackedFrom.set(key,window.tiles[key]);
   window.tiles[key]=URL.createObjectURL(img);
 }
}
// The pack header can be intact even when an individual WebP is damaged.
// Prefer the small standalone preview. Only request the full image as a
// last resort, and keep the corrected URL for the catalogue as well.
export function discardTile(key,src){
 if(window.tiles[key]!==src)return;
 if(src.startsWith('blob:'))URL.revokeObjectURL(src);
 if(unpackedFrom.has(key))window.tiles[key]=unpackedFrom.get(key);
 else delete window.tiles[key];
 unpackedFrom.delete(key);
}
export async function readImage(src,priority='auto',timeout=30000){
 const img=new Image();
 img.decoding='async';img.fetchPriority=priority;
 img.src=src;
 let timer;
 try{
   const deadline=new Promise((_,reject)=>{
     timer=setTimeout(()=>{
       reject(Error('Image timed out'));
       img.removeAttribute('src');
     },timeout);
   });
   await Promise.race([img.decode(),deadline]);
   return img;
 }finally{clearTimeout(timer)}
}
// Decode the main paintings as soon as their own pack arrives, without
// waiting for a slow texture download or a retry in a different wing.
export function loadPrints(loaded){
 const packs=new Map();
 for(const [file,ids] of Object.entries(window.packs)){
   const ready=load(file,ids).then(loaded);
   for(const id of ids)packs.set(id,ready);
 }
 return packs;
 async function load(file,ids){
   if(!online)return unpackPrints(takeBuffer(file),ids);
   for(let attempt=0;attempt<2;attempt++){
     try{
       const response=await fetch(asset(file),requestOptions(attempt));
       if(!response.ok)throw Error('Gallery previews '+response.status);
       unpackPrints(await response.arrayBuffer(),ids);return;
     }catch(e){
       if(!attempt)await new Promise(done=>setTimeout(done,230+Math.random()*250));
       // On a second failure keep the individual WebP URLs in window.tiles.
     }
   }
 }
}
export function asset(key,arrival=false) {
 if(arrival&&window.tiles[key])return window.tiles[key];
 if(online)return window.files[key];
 if(!urls.has(key)){
   const s=window.files[key];
   if(!s)throw Error('Missing '+key);
   const blob=new Blob([binary(s)],{type:s.slice(5,s.indexOf(';'))});
   urls.set(key,URL.createObjectURL(blob));
   delete window.files[key];
 }
 return urls.get(key);
}
export function picture(id,alt,parent,mini=false){
 const img=elem('img','',parent);img.alt=alt;img.draggable=false;
 if(mini)img.loading='lazy';img.src=asset(id,mini);return img;
}
export function takeBuffer(file){
 const data=window.files[file];
 delete window.files[file];
 return online?data:binary(data).buffer;
}
export function takeGLB(name){return takeBuffer(name+'.glb')}
let noticeTimer;
export function announce(s){
 clearTimeout(noticeTimer);$('status').textContent=s;$('status').classList.add('on');
 noticeTimer=setTimeout(()=>$('status').classList.remove('on'),2300);
}
export function withdraw(message){
 const bar=$('status');
 if(bar.textContent!==message)return;
 clearTimeout(noticeTimer);bar.classList.remove('on');bar.textContent='';
}
export function canvas(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const isModal=()=>!!document.querySelector('dialog[open]');
export const reduce=matchMedia('(prefers-reduced-motion: reduce)');
export const touch=matchMedia('(pointer:coarse)');
export const num=n=>String(n).padStart(2,'0');
