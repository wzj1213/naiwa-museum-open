import * as T from 'three';
import {$,reduce,isModal,touch,loadBlocks,loadPrints,online} from './base.js';
import {loadMaterials,bake,materials,maps,V} from './fabric.js';
import {palace,exhibits} from './palace.js';
import {countryside} from './countryside/valley.js';
import {lightGallery,pavement} from './pavilion.js';
import {works} from './collection.js';
import {homeView,arrivalView,arrivalPainting,visitFov,zones,roomAt,solids,walk,route,clear} from './layout.js';
import {startWalk} from './walk.js';
import {wallVisibility} from './visibility.js';
import {prepareMirror} from './reflection.js';
import {waterTime} from './water.js';
import {mountClocks} from './horology.js';
import {gardenLOD} from './garden.js';
import {daylight,ambience} from './daylight.js';
import {fellowship} from './fellowship.js';
import {wheelPortraits} from '../tools/wheel-portraits.js';
import {bakeCourtyard} from '../tools/courtyard-probe.js';
import {setupViewer} from './viewer.js';
import {outputModes} from './quality.js';
import {galleryTextures} from './stream.js';
import {linkedExhibit} from './bookmarks.js';
async function start(){
 const display=$('world');
 const mark=stage=>{if(__CHECK__)performance.mark('museum:'+stage)};
 mark('start');
 const bar=$('arrival-bar'),stage=$('arrival-stage'),percent=$('arrival-percent');
 const report=(value,text)=>{
   const x=Math.round(value);
   if(bar.value!==x){bar.value=x;percent.textContent=x+'%'}
   if(text&&stage.textContent!==text)stage.textContent=text;
 };
 const progress=async (value,text)=>{
   if(document.body.dataset.ready==='failed')throw Error('Interrupted startup');
   report(value,text);
   if(value<100)await (globalThis.scheduler?.yield?.()??new Promise(done=>setTimeout(done,0)));
 };
 if(document.body.dataset.ready==='failed')return;
 $('arrival-retry').hidden=true;
 $('arrival-help').textContent=touch.matches?'左下摇杆行走　·　滑动环视　·　右下跳跃':'W A S D 行走　·　空格跳跃　·　Shift 冲刺　·　C 蹲下';
 await progress(7);
 const scene=new T.Scene();
 // The root is always at the origin. Updating it by default forces the
 // world matrices of every static object to be rebuilt in both passes.
 scene.matrixAutoUpdate=false;
 let renderer;
 try{
   renderer=new T.WebGLRenderer({canvas:display,antialias:false,powerPreference:'high-performance',alpha:false});
 }catch(error){
   window.museumUnavailable('浏览器无法启动三维画面。请启用硬件加速，或使用支持 WebGL 2 的浏览器。');
   throw error;
 }
 const camera=new T.PerspectiveCamera(56,innerWidth/innerHeight,.102,3550);
 camera.layers.enable(1);
 const params=new URLSearchParams(location.search),view=params.get('view');
 const viewpoint=arrivalView(view);
 const pos=viewpoint||homeView();
 const lighting=lightGallery(renderer,scene),{small,soft,sun}=lighting;
 const cameraLight=daylight(renderer,scene,camera,small,soft);
 let atmosphere,study=null,cull=null,companions=null;
 let pendingPeer=false,stream=null;
 const peerMove=()=>{pendingPeer=true};
 let ready=false,dirty=true,lastDraw=0;
 display.addEventListener('webglcontextlost',event=>{
   event.preventDefault();ready=false;
   companions?.channel.stop();
   if(document.pointerLockElement===display)document.exitPointerLock();
   for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
   window.museumUnavailable('显卡连接已中断。可以关闭其他占用显存的页面，再重新入馆。');
 },{once:true});
 let walkUI=null;
 function request(){dirty=true}
 function render(interactive=false){
   camera.rotation.order='YXZ';
   camera.position.set(pos.x,1.67,pos.z);
   if(study)study.aim(camera);
   else{
     const lens=walkUI.portrait.still?.lens;
     if(lens){
       camera.position.copy(lens.position);
       camera.quaternion.copy(lens.rotation);
       if(camera.zoom!==lens.zoom){camera.zoom=lens.zoom;camera.updateProjectionMatrix()}
     }else walkUI.aim(camera,performance.now());
     gardenDetail(camera.position,camera.zoom,api.photographing||quality.mode==='ultra');
   }
   const t=performance.now()*.001;
   floor.refl.material.uniforms.time.value=reduce.matches?0:t;
   setClocks(atmosphere.dial);
   atmosphere.paint(t);waterTime(reduce.matches?0:t,atmosphere.moon.value);
   if(!study&&companions&&!isModal()&&companions.before(t))request();
   camera.updateMatrixWorld();
   valley.paint(reduce.matches?0:t,camera);
   if(!study){cull?.(camera);if(!api.photographing)walkUI.afterCamera()}
   const conserve=quality.mode==='eco'||quality.mode==='auto'&&(small||quality.low||quality.adapted);
   floor.refl.userData.reuse=interactive&&conserve&&!api.photographing?request:null;
   cameraLight.draw(t,study?.room,api.photographing?(small||quality.low?2:4):1);
 }
 // One frame owns input, simulation, the camera, hit testing and rendering.
 // Keep the idle sampling rate separate from movement and pointer response.
 function tick(){
   if(!ready)return;
   requestAnimationFrame(tick);
   if(document.hidden)return;
   const now=performance.now();
   if(!dirty&&(isModal()||(!pendingPeer&&reduce.matches)||now-lastDraw<(pendingPeer?quality.peers:quality.idle)))return;
   dirty=pendingPeer=false;lastDraw=now;
   const walking=!study&&walkUI.advance(now);
   if(walking)request();
   quality.motion(now,walking);
   stream?.visit(now,study);
   render(true);
 }
 function projection(w,h,x,y,samples,moving=false){
   if(w<1||h<1)return;
   camera.aspect=w/h;
   camera.fov=study?36:visitFov(camera.aspect);
   camera.zoom=study?1:walkUI?.offset.zoom||1;
   camera.updateProjectionMatrix();
   if(display.width!==x||display.height!==y)renderer.setDrawingBufferSize(x,y,1);
   cameraLight.resize(x,y,samples,moving);
 }
 function resize(){
   const {width:w,height:h}=display.getBoundingClientRect();
   if(w<1||h<1)return;
   const {x,y,samples}=quality.size(w,h);
   projection(w,h,x,y,samples,quality.adapted&&!study);request();
 }
 const quality=outputModes({renderer,small,soft,resize,prepare:(w,h)=>stream.prepare(w,h),release:()=>stream.release(),freeze:()=>walkUI.portrait.freeze(),capture});
 function capture(w,h){
   try{
     api.photographing=true;
     projection(w,h,w,h,0);
     const gl=renderer.getContext();
     if(gl.isContextLost()||gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h)throw Error('Unsupported output size');
     render();
     // Snapshot the real drawing buffer before restoring the interactive view.
     return new Promise(resolve=>display.toBlob(resolve,'image/jpeg',.965));
   }finally{
     api.photographing=false;resize();render();request();
   }
 }
 new ResizeObserver(resize).observe(display);resize();
 mark('renderer');
 await progress(14,'载入馆藏与材质');
 let loaded=0;
 const advance=()=>report(14+19*(++loaded)/(Object.keys(window.packs).length+(online?5:0)));
 const packs=loadPrints(advance);
 // A stalled font server should never prevent a visit. The canvas labels
 // can use the system serif fallback while CSS finishes loading the faces.
 const faces=Promise.allSettled([document.fonts.load('650 60px Palace','神圣奶蛙博物馆'),document.fonts.load('500 25px Inscription','SACRUM')]);
 let fontTimer;
 const fonts=Promise.race([faces,new Promise(done=>{fontTimer=setTimeout(done,4500)})]).finally(()=>clearTimeout(fontTimer));
 await Promise.all([loadBlocks(advance),fonts,loadMaterials(works.filter(x=>!x.figure).map(w=>w.id),small,packs)]);
 mark('assets');
 await progress(36,'布置圣殿与回廊');
 const root=new T.Group();
 const floor=pavement(scene,root,small);
 await palace(root,scene,progress);
 const setClocks=mountClocks(root,scene);
 mark('palace');
 await progress(60,'安放造像与画作');
 for(const ex of exhibits)if(ex.figure){
   const group=new T.Group();
   await bake(group,ex.figure);root.remove(ex.figure);ex.figure=group;scene.add(group);
 }
 await bake(scene,root,f=>progress(63+f*13));
 scene.updateMatrixWorld(true);

 mark('batches');
 await progress(77,'计算光影与倒影');
 atmosphere=ambience({cameraLight,lighting,renderer,scene,request,camera});
 mark('light');
 const warmup=cameraLight.warm?.();
 mark('compile');
 await prepareMirror(floor.refl,scene,atmosphere.moon,f=>progress(78+f*9));
 mark('mirror');
 await progress(88,'铺设花园与远景');
 const gardenDetail=gardenLOD(scene,small||quality.low);
 const valley=countryside(scene,atmosphere.moon,small||quality.low,renderer,maps.zenith);
 mark('landscape');
 await progress(91);
 function frameSubject(subject){study=subject;resize();request()}
 const api={valley,fixedEntrance:!!viewpoint,photographing:false,frameSubject,atmosphere,cameraLight,lighting,renderer,scene,camera,pos,request,peerMove,render,floor,small,soft,quality,photo:quality.photo};
 // Only registered works may override the entrance. Reuse the route planner's
 // reachable, front-facing destinations and the visitor's reading distance.
 const featured=linkedExhibit(params.get('work'),exhibits)??arrivalPainting(view,exhibits);
 stream=api.stream=galleryTextures(api,exhibits,featured?.work.id);
 walkUI=startWalk(api);api.walkUI=walkUI;
 mark('walk');
 if(featured){
   api.fixedEntrance=true;
   Object.assign(pos,walkUI.readingSpot(featured));walkUI.refresh();
 }
 await progress(94,'准备入馆');
 await warmup;
 if(document.body.dataset.ready==='failed'||renderer.getContext().isContextLost())return;
 mark('warm');
 setupViewer(walkUI,api);
 mark('controls');
 render();
 if(document.body.dataset.ready==='failed'||renderer.getContext().isContextLost())return;
 mark('first-frame');
 // Keep the first static sun shadow pass independent of the visitor.
 cull=wallVisibility(scene);
 mark('visibility');
 companions=api.companions=fellowship(api);companions.hud();
 if(__CHECK__)window.check={...api,cull,wheelPortraits,bakeCourtyard:()=>bakeCourtyard({...api,exhibits}),zones,exhibits,solids,route,clear,walk,roomAt,works,walkUI,materials,sun};
 mark('ready');
 report(100);
 $('loading').hidden=true;
 document.body.dataset.ready='yes';
 ready=true;
 requestAnimationFrame(tick);
}
start().catch(error=>{
 console.error(error);
 if(document.body.dataset.ready==='failed')return;
 const assets=$('arrival-bar').value;
 window.museumUnavailable(assets>=14&&assets<36?
   online?'部分馆藏资源没有载入。请检查网络连接后重试。':'馆藏资源无法读取。请检查离线文件是否完整。':
   '展馆暂时无法打开。请重新入馆，若仍有问题可尝试刷新浏览器。');
})
