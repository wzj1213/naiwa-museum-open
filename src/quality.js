import {$,$$,announce,isModal} from './base.js';

const storeKey='naiwa.museum.resolution.v1',pixels4k=3840*2160;
const notes={
  auto:'根据设备和走动时的帧率调整分辨率，停下后恢复细节。',
  eco:'降低漫游时的显卡负担。仍可看原图、拍摄 4K 照片。',
  ultra:'用约 829 万像素渲染每一帧。若行走不够流畅，可切回自动。'
};
export function dimensions(width,height,dpr,edge,pixelLimit){
  const ratio=Math.min(dpr,Math.sqrt(pixelLimit/(width*height)),edge/width,edge/height);
  return [Math.max(1,Math.round(width*ratio)),Math.max(1,Math.round(height*ratio))];
}

export function outputModes({renderer,small,soft,resize,capture,prepare,release,freeze}){
 const gl=renderer.getContext();
 const edge=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),gl.getParameter(gl.MAX_TEXTURE_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
 const low=!!(soft||navigator.deviceMemory<=4||navigator.hardwareConcurrency<=4);
 const buttons=$$('#quality button'),save=$('save-picture');
 let mode='auto',busy=false;
 let prev=0,streak=0,lastMotion=0,adapted=false,restoreTimer;
 function cancelRestore(){
   if(restoreTimer!==undefined){clearTimeout(restoreTimer);restoreTimer=undefined}
 }
 function restore(){
   cancelRestore();
   if(!adapted)return;
   adapted=false;
   if(!gl.isContextLost())resize();
 }
 try{
   const choice=localStorage.getItem(storeKey);
   if(Object.hasOwn(notes,choice))mode=choice;
 }catch{}
 if(edge<3840){
    mode=mode==='ultra'?'auto':mode;
    save.disabled=true;save.title='当前浏览器不支持 3840 像素的画布';
    buttons.find(el=>el.dataset.quality==='ultra').disabled=true;
 }
 function status(){
   for(const b of buttons)b.setAttribute('aria-pressed',String(mode===b.dataset.quality));
   $('render-note').textContent=notes[mode]+(edge<3840?' 当前设备暂不支持 4K。':'');
 }
 function change(value){
   if(value===mode)return;
   cancelRestore();mode=value;prev=0;streak=0;adapted=false;
   try{localStorage.setItem(storeKey,value)}catch{}
   status();resize();
 }
 for(const b of buttons)b.onclick=()=>change(b.dataset.quality);
 function size(w,h){
   const native=mode==='ultra',economy=mode==='eco';
   const dpr=native?Infinity:economy?Math.min(devicePixelRatio,1.13):Math.min(devicePixelRatio,soft?1:small?1.5:1.8);
   const ceiling=native?pixels4k:economy?860000:adapted?(low?940000:1680000):small?1400000:low?2210000:3320000;
   const [x,y]=dimensions(w,h,dpr,edge,ceiling);
   const samples=native||economy||soft?0:small||low||adapted?2:4;
   $('pixels').value=x+' × '+y;
   return {x,y,samples};
 }
 // Only continuous local movement informs the quality governor. Idle frames
 // and delayed packets from a slow network are intentionally ignored.
 function motion(now,active){
   if(mode!=='auto')return;
   if(active){
     cancelRestore();
     const dt=now-prev;
     if(prev&&dt>0&&dt<500)streak=dt>30?streak+(dt>=90?2:1):Math.max(0,streak-1);
     else streak=0;
     lastMotion=prev=now;
     if(!adapted&&streak>=10&&renderer.domElement.width*renderer.domElement.height>(low?1050000:1880000)){
       adapted=true;resize();
     }
   }else{
     prev=streak=0;
     // One idle frame may be the last one when reduced motion is enabled.
     // Restore still detail without polling or keeping the render loop awake.
     if(adapted&&restoreTimer===undefined)restoreTimer=setTimeout(restore,Math.max(0,890-(now-lastMotion)));
   }
 }
 async function photo(){
   if(busy||save.disabled)return;
   if($('instruction').open)$('instruction').close();
   if(isModal())return;
   busy=true;save.disabled=true;
   let snapshot;
   try{
     snapshot=freeze?.();
     announce('已定格，正在生成 4K 照片…');
     const portrait=innerWidth<innerHeight;
     const width=portrait?2160:3840,height=portrait?3840:2160;
     const sharp=await prepare(width,height);
     if(document.hidden||isModal()||gl.isContextLost())return;
     if(snapshot&&!snapshot.valid()){announce('视角已切换，本次拍摄已取消');return}
     const blob=await capture(width,height);
     if(document.hidden||isModal()||gl.isContextLost()||snapshot&&!snapshot.valid())return;
     if(!blob||blob.size<1024)throw Error('Empty frame');
     const link=document.createElement('a');
     const stamp=new Date().toISOString().slice(0,19).replace(/[T:]/g,'-');
     link.href=URL.createObjectURL(blob);link.download='神圣奶蛙博物馆-'+stamp+'-4K.jpg';
     document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
     snapshot?.saved?.();
     announce(sharp?'已拍摄 4K 照片':'已拍摄 4K 照片，部分纹理仍在加载');
   }catch(error){
     console.warn(error);announce('未能生成照片，请在硬件加速可用时再试');
   }finally{release();snapshot?.release();busy=false;save.disabled=false}
 }
 save.onclick=photo;
 $('reset-walk').addEventListener('click',()=>{if(!$('walk-settings').hidden)change('auto')});
 status();
 return {motion,size,photo,get mode(){return mode},get low(){return low},get adapted(){return adapted},
   get idle(){return soft?230:mode==='eco'?94:small||low?63:42},
   get peers(){return soft?55:mode==='eco'||low?40:31}};
}
