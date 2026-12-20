import * as T from 'three';
import {fullDetail} from './reflection.js';
import {$,elem,clamp,ico} from './base.js';

export function sculptureStudy(api,ex,parent){
 const display=$('world'),box=elem('div','studio',parent);
 const room=new T.Scene(),focus=new T.Vector3();
 const group=ex.figure.clone();
 group.traverse(o=>{
   o.visible=true;o.layers.set(0);
   if(o.isMesh)o.geometry=fullDetail(o.geometry);
 });
 room.add(group);
 const bounds=new T.Box3().setFromObject(group,true),size=bounds.getSize(new T.Vector3());
 bounds.getCenter(focus);
 // Preserve the actual meshes and the visitor's place in the hall. Only the
 // camera and the lights are different in the conservation studio.
 focus.y-=size.y*.076;
 const night=api.atmosphere.moon.value>.5;
 room.environment=api.scene.environment;
 room.environmentIntensity=night?.22:.24;
 room.background=new T.Color(night?0x213049:0xbcc3c8);
 room.add(new T.HemisphereLight(0xf6f6fe,0xffdbb6,night?.56:.67));
 for(const [x,y,z,c,power] of [[-3,4,3,0xfff0d3,1.43],[1,3,-2,0xffe0ae,2.18],[4,2,1,0xc2deff,.36]]){
   const l=new T.DirectionalLight(c,power);l.position.set(x,y,z);room.add(l);
 }
 let heading=ex.yaw,elevation=.075,magnify=1;
 const subject={room,id:ex.work.id,aim(camera){
   const rad=1.18*Math.max(size.y*.53,Math.max(size.x,size.z)*.50/camera.aspect);
   const distance=(rad/Math.tan(camera.fov*Math.PI/360)+.65)/magnify;
   camera.position.set(Math.sin(heading)*Math.cos(elevation),Math.sin(elevation),Math.cos(heading)*Math.cos(elevation));
   camera.position.multiplyScalar(distance).add(focus);
   camera.lookAt(focus);
 }};
 box.append(display);
 const controls=elem('div','study-controls',box);
 const text=elem('span','',controls);text.textContent='拖动旋转';
 const pointers=new Map();
 let lastGap=0;
 function zoom(k){magnify=clamp(magnify*k,.74,2.23);api.request()}
 for(const [icon,label,fn] of [
  ['minus','缩小雕塑',()=>zoom(.86)],
  ['plus','放大雕塑',()=>zoom(1.16)],
  ['view','恢复正面',()=>{heading=ex.yaw;elevation=.075;magnify=1;api.request()}]
 ]){
   const btn=elem('button','icon-btn',controls);
   btn.title=label;btn.setAttribute('aria-label',label);btn.innerHTML=ico(icon);
   btn.onclick=fn;
 }
 const previous=display.getAttribute('aria-label');
 display.setAttribute('aria-label',ex.work.title+'，拖动旋转观察');
 box.onpointerdown=e=>{
   if(e.target!==display)return;
   box.setPointerCapture(e.pointerId);
   pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   lastGap=0;
 };
 box.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    const prev=pointers.get(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===1){
      heading-=(e.clientX-prev.x)*.009;
      elevation=clamp(elevation+(e.clientY-prev.y)*.006,-.38,.98);
    }else {
      const [a,b]=pointers.values(),span=Math.hypot(b.x-a.x,b.y-a.y);
      if(lastGap>0)zoom(span/lastGap);lastGap=span;
    }
    api.request();
 };
 box.onpointerup=box.onpointercancel=box.onlostpointercapture=e=>{pointers.delete(e.pointerId);lastGap=0};
 box.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-.00155*clamp(e.deltaY,-300,300)))},{passive:false});
 api.frameSubject(subject);
 return ()=>{
   $('museum').prepend(display);display.setAttribute('aria-label',previous);
   api.frameSubject(null);
   group.traverse(m=>{if(m.isInstancedMesh)m.dispose()});
   box.remove();
 };
}
