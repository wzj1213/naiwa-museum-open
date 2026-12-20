import {floorAt} from './upper.js';
import {reduce,asset,canvas,isModal,readImage} from './base.js';
import {maps,replaceMap} from './fabric.js';
import {roomAt,visitFov} from './layout.js';

// Each material keeps its original Texture object. Existing shaders and the
// sculpture study therefore receive the same upgrade, without a recompile.
const edge=img=>Math.max(img.width,img.height);
async function decode(key,max){
 const img=await readImage(asset(key),'low');
 if(edge(img)<=max)return img;
 const ratio=max/edge(img),out=canvas(Math.round(img.width*ratio),Math.round(img.height*ratio));
 const ctx=out.getContext('2d',{alpha:false});
 ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,out.width,out.height);
 return out;
}
export function galleryTextures(api,exhibits,firstPaint){
 const {pos,camera,renderer,quality,request}=api;
 const gallery=new Map(exhibits.filter(q=>!q.figure).map(ex=>[ex.work.id,ex]));
 const base=new Map(),ready=new Map(),failed=new Map(),pending=new Map();
 for(const [key,tex] of Object.entries(maps)){
   if(window.tiles[key]||edge(tex.image)<tex.userData.originalSize*.993)base.set(key,tex.image);
 }
 const maxTexture=Math.min(4096,renderer.capabilities.maxTextureSize);
 const waitUntil=performance.now()+1500;
 const printSize=large=>large?3072:quality.mode==='eco'||quality.low?1440:2048;
 let settled=null,wakeup=null;
 let current=new Map(),exposure=null;
 let last=-1e5,queue=[],active=0;
 function touch(key){
   const size=ready.get(key);
   ready.delete(key);ready.set(key,size);
 }
 // Bound high-resolution textures, including masonry, gilding and sky.
 // Count RGBA mip chains above the permanent preview size; shared copies
 // with different UV transforms are backed by the same image.
 const pixels=img=>img.width*img.height;
 const extra=key=>Math.max(0,pixels(maps[key].image)-pixels(base.get(key)));
 function trim(){
   const eco=quality.mode==='eco';
   const max=quality.low||eco?4:6;
   const budget=(eco?36:quality.low?60:128)*1048576*3/16;
   let cost=0,paintings=0;
   for(const key of ready.keys()){
     cost+=extra(key);
     if(gallery.has(key))paintings++;
   }
   for(const key of ready.keys()){
     if(cost<=budget&&paintings<=max)break;
     // Never trade a visible texture for something in another room. A
     // photo can deliberately exceed the budget until the JPEG is captured.
     if(current.has(key)||exposure?.has(key)||cost<=budget&&!gallery.has(key))continue;
     cost-=extra(key);
     if(gallery.has(key))paintings--;
     settled=null;ready.delete(key);
     if(maps[key].image!==base.get(key))replaceMap(key,base.get(key));
   }
 }
 function wanted(photo,study=null,width=3840,height=2160){
   const large=photo||quality.mode==='ultra',eco=!photo&&quality.mode==='eco';
   const plan=new Map(),here=roomAt(pos.x,pos.z,pos.level);
   const pixels=photo?height:renderer.domElement.height;
   const aspect=photo?width/height:camera.aspect;
   const add=(key,size=1024)=>{
     if(!base.has(key))return;
     size=Math.min(size,maxTexture);
     if(size<=edge(base.get(key)))return;
     plan.set(key,Math.max(size,plan.get(key)||0));
   };
   const material=key=>{add(key);add(key+'Surface')};
   if(study){material('statuario');if(study.id!=='angel')material('gild');add('ivory',2048);return plan}
   const eye=api.walkUI?.exterior?camera.position:pos;
   const yaw=eye===pos?pos.yaw:camera.rotation.y;
   const forwardX=-Math.sin(yaw),forwardZ=-Math.cos(yaw);
   const tan=Math.tan((photo?visitFov(aspect):camera.fov)*Math.PI/360)/camera.zoom;
   const eyeHeight=eye===pos?floorAt(pos)+1.67:eye.y;
   const inView=[];
   for(const ex of gallery.values()){
     if(ex.work.level!==(pos.level||0)&&Math.abs(eyeHeight-ex.pt.y)>3.65)continue;
     const dx=ex.pt.x-eye.x,dz=ex.pt.z-eye.z;
     const along=dx*forwardX+dz*forwardZ;
     const w=ex.hit.geometry.parameters.width,h=ex.hit.geometry.parameters.height;
     if(along<-.06||Math.abs(dx*forwardZ-dz*forwardX)>along*tan*aspect+w*.68)continue;
     if(dx*Math.sin(ex.yaw)+dz*Math.cos(ex.yaw)>.13)continue;
     const d=Math.hypot(dx,dz);
     if(d>(large?27:ex.work.addition?20:14)||here!==ex.work.hall&&d>9)continue;
     const projected=pixels*Math.max(w,h)/(2*tan*Math.max(1,d));
     const key=ex.work.id;
     if(d<5.9||projected>edge(base.get(key)||maps[key].image)*.77)inView.push({key,d,projected});
   }
   inView.sort((a,b)=>b.projected-a.projected);
   for(const {key} of inView.slice(0,large?4:here>=5?3:2))add(key,printSize(large));
   const nearFrame=inView.some(q=>q.d<6.5);
   if(nearFrame||large&&inView.length){material('walnut');material('travertine')}
   if(here===0&&(large||Math.hypot(pos.x+.94,pos.z+2.49)<7.35||camera.zoom>1.48)){
     material('statuario');add('ivory',2048);
   }
   if(here===4||large||pos.z< -7.8){
     add('court',1024);
     add('zenith',large?4096:quality.low||eco?2048:3072);
     for(const materialName of ['ashlar','copper','terrace']){
       add(materialName,large||!quality.low&&!eco?1024:640);
       add(materialName+'Surface',large||!quality.low&&!eco?1024:480);
     }
   }
   if(here===0&&(large||pos.pitch>.26))add('canticle',large?4096:2560);
   if(here===4||here===2){
     material('gild');
   }
   if(here===1||here===3||here>=5||pos.pitch>.47||large){
     if(here===1||here===3)add('rose',2048);
     if(here!==4){add('strip',2048);add('fresco',2560);material('plaster')}
   }
   if(!eco&&(large||pos.pitch<-.24||Math.abs(pos.x)>9||pos.z>12)){
     material('pavestone');material('travertine');
     if(here!==4){material('hide');material('sawn')}
   }
   if(large){material('gild');add('ivory',2048)}
   return plan;
 }
 function pump(){
   while(active<2&&queue.length){
     const job=queue.shift();
     const {key,max,resolve}=job;
     active++;
     decode(key,max).then(img=>{
       if(edge(img)>edge(maps[key].image))replaceMap(key,img);
       // Only a downsampled canvas can benefit from another decode on a
       // change of quality. A native Image already contains every pixel.
       ready.set(key,img.naturalWidth?maxTexture:max);touch(key);trim();failed.delete(key);
       if(!isModal()||document.querySelector('.studio'))request();
       return true;
     }).catch(()=>{failed.set(key,performance.now()+15000);return false}).then(ok=>{
       active--;pending.delete(key);resolve(ok);pump();
     });
   }
 }
 function schedule(key,max,instant){
   if(ready.has(key))touch(key);
   if((ready.get(key)||0)>=max)return Promise.resolve(true);
   if(!instant&&failed.get(key)>performance.now())return Promise.resolve(false);
   const old=pending.get(key);
   if(old){
     if(instant&&!old.instant){
       old.instant=true;
       const index=queue.indexOf(old);
       if(index>0){queue.splice(index,1);queue.unshift(old)}
     }
     if(old.max>=max)return old.promise;
     // The lower-resolution request might finish after the shutter timeout
     // or a room change. Do not resurrect work for a discarded view.
     const shot=exposure;
     return old.promise.then(ok=>{
       if(!ok||(instant?shot!==exposure:!current.has(key)))return false;
       return schedule(key,max,instant);
     });
   }
   const job={key,max,instant};
   job.promise=new Promise(resolve=>job.resolve=resolve);
   pending.set(key,job);
   if(instant)queue.unshift(job);else queue.push(job);
   pump();return job.promise;
 }
 function visit(t,study){
   if(document.hidden||!study&&isModal())return;
   const next=Math.max(last+420,quality.mode==='ultra'?0:waitUntil);
   if(!study&&t<next){
     // With reduced motion the render loop sleeps as soon as input stops.
     // Coalesce turns inside the throttle window into one final check.
     if(reduce.matches&&wakeup===null){
       wakeup=setTimeout(()=>{
         wakeup=null;
         if(!document.hidden&&!isModal())request();
       },Math.ceil(next-t));
     }
     return;
   }
   if(wakeup!==null){clearTimeout(wakeup);wakeup=null}
   last=t;
   // Skip repeated visibility scans, sorting and promise creation while
   // looking at a fully loaded scene. Failed loads must remain retryable.
   const portrait=api.walkUI?.exterior;
   const view=[pos.x,pos.z,pos.level,pos.yaw,pos.pitch,camera.fov,camera.aspect,camera.zoom,
     renderer.domElement.height,quality.mode,study?.id,portrait,
     portrait&&camera.position.x,portrait&&camera.position.z,portrait&&camera.rotation.y];
   if(settled&&view.every((v,i)=>v===settled[i]))return;
   settled=null;
   const plan=current=wanted(false,study);
   // Retire work queued for a previous room before it reaches the network.
   queue=queue.filter(job=>{
     if(job.instant||plan.has(job.key))return true;
     pending.delete(job.key);job.resolve(false);return false;
   });
   let readyNow=true;
   for(const [key,max] of plan){
     if((ready.get(key)||0)<max)readyNow=false;
     schedule(key,max,false);
   }
   trim();
   if(readyNow&&!pending.size)settled=view;
 }
 async function prepare(width,height){
   const plan=exposure=wanted(true,null,width,height);
   let timer;
   try{
     return await Promise.race([
       Promise.all([...plan].map(([k,m])=>schedule(k,m,true))).then(parts=>parts.every(Boolean)),
       new Promise(done=>{timer=setTimeout(()=>done(false),8500)})
     ]);
   }finally{clearTimeout(timer)}
 }
 function release(){
   if(!exposure)return;
   // On timeout, do not spend the next half minute downloading a shot
   // that has already been saved. Preserve the two running jobs and any
   // queued work still relevant to the visitor's current room.
   queue=queue.filter(job=>{
     if(!exposure.has(job.key))return true;
     if(current.has(job.key)){job.instant=false;return true}
     pending.delete(job.key);job.resolve(false);return false;
   });
   exposure=null;
   trim();
 }
 // A direct painting link can start its one detail request immediately.
 // Other artwork and room materials still observe the normal startup delay.
 if(gallery.has(firstPaint)&&base.has(firstPaint)){
   const size=Math.min(maxTexture,printSize(quality.mode==='ultra'));
   current.set(firstPaint,size);schedule(firstPaint,size,true);
 }
 return {visit,prepare,release,ready,pending};
}
