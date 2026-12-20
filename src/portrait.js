import {floorAt,stairLevel} from './upper.js';
import {clear} from './layout.js';
import {seats} from './rooms.js';
import {pilgrim} from './pilgrims.js';
import {clamp,$,isModal,announce} from './base.js';
import {stagePhoto,neighbours} from './group-shot.js';
import {closeBy} from './encounters.js';
import {WAVE,LAUGH} from './protocol.js';

// Orbit the visitor or the bench without sending the camera's position,
// gaze or turn to the other visitors. Only rescan the static walls on yaw.
export function createPortrait(api){
 const {pos,scene}=api;
 let origin=null,seat=null,work=null,spin=0,rise=0,scale=1,limit=0,me=null,identity=null,requested=0;
 let photo=null;
 let group=null,countdown=0;
 const timer=$('group-timer');
 const button=$('portrait'),shutter=$('shutter');
 function clearance(angle){
   const s=Math.sin(angle),c=Math.cos(angle);
   const max=seat?6.65:5.15;
   let d=0;
   while(d<max-.001){
     const step=Math.min(d+.113,max);
     if(!clear(origin.x-step*s,origin.z-step*c,.254,true,stairLevel(origin.x-step*s,origin.z-step*c,pos.level)))break;
     d=step;
   }
   // A column on the terrace can push the camera past a sitter's head.
   // Keep every seat clear even when an empty one becomes occupied.
   if(seat&&d<2.36){
     for(const q of seat.bench.slots){
       if(Math.hypot(origin.x-d*s-q.x,origin.z-d*c-q.z)<1.19)return 0;
     }
   }
   return d;
 }
 function initialView(){
   const start=origin.yaw-.304;
   spin=start;limit=clearance(start);
   // Near a wall start on the nearest open side of the visitor.
   // A head-on shot of the whole row fits a shaded alcove too.
   const wanted=seat?2.681:1.92;
   for(let i=1;i<=12&&limit<wanted;i++){
     for(const sign of [1,-1]){
       const angle=start+sign*i*Math.PI/12;
       const d=clearance(angle);
       if(d>limit){limit=d;spin=angle}
       if(limit>=wanted)break;
     }
   }
   rise=.093;scale=1;requested=spin;
 }
 function hide(){if(me)me.p.visible=false}
 function toggle(value=!origin,focus){
   cancelTimer();
   group=null;$('museum').classList.remove('group-portrait');
   shutter.lastElementChild.textContent='拍照';shutter.title='保存 4K 合影';
   photo=null;
   seat=value?seats[pos.seat-1]:null;
   origin=!value?null:seat?seat.bench:{x:pos.x,z:pos.z,level:pos.level,yaw:pos.yaw};
   work=value?seat?.work||focus:null;
   const active=!!origin;
   if(active)initialView();
   else hide();
   $('museum').classList.toggle('portrait',active);
   button.setAttribute('aria-pressed',String(active));
   button.firstElementChild.textContent=active&&!seat?'B':'V';
   button.lastElementChild.textContent=active?'返回':'合影';
   button.title=active?'返回漫游视角':'在长凳上合影，拖动旋转视角';
   button.hidden=!(active||pos.seat);
   $('selfie').lastElementChild.textContent=active?'返回漫游':'合影';
   shutter.hidden=!active;
   api.request();
 }
 function rotate(dx,dy){
   if(group)return;
   if(dx){
     // A narrow blocked interval used to trap the camera: a series
     // of small mouse moves never got beyond the first blocked angle.
     // Preserve the requested azimuth and resume at the far edge.
     if((requested-spin)*dx<0)requested=spin;
     requested+=dx;
     const next=clearance(requested);
     if(next>=Math.min(1.29,limit)){spin=requested;limit=next}
   }
   rise=clamp(rise+dy,-.1,.69);
 }
 // Keep the group shot wide on a bench. A standing portrait can zoom
 // all the way to the hands without moving the camera through a wall.
 function zoom(v){if(!group)scale=clamp(scale*Math.exp(v),.71,seat?1.62:2.85)}
 function aim(camera){
   if(group){
     const {lens,center,distance,width,lineup}=group;
     const two=lineup.length>4;
     const h=two?.92:.86,margin=two?.77:.25;
     const tan=Math.tan(camera.fov*Math.PI/360);
     const span=(distance-margin)*tan;
     const zoom=Math.min(span*camera.aspect/(width+.38),span/(two?1.48:1.32));
     if(Math.abs(camera.zoom-zoom)>.0001){camera.zoom=zoom;camera.updateProjectionMatrix()}
     // Keep the foreground feet in shot while leaving headroom for the
     // architecture. A tall frame can include more of the vaulted ceiling.
     const height=h+(two?.172:.072)*distance;
     const level=Math.atan2(h-height,distance);
     const feet=Math.atan2(-height,distance-margin-.23);
     const pitch=Math.min(level+Math.atan((camera.aspect<1?.31:.215)*tan/zoom),
       feet+Math.atan(.805*tan/zoom));
     camera.position.set(lens.x,floorAt(center)+height,lens.z);
     camera.lookAt(center.x,floorAt(center)+height+distance*Math.tan(pitch),center.z);return;
   }
   const tan=Math.tan(camera.fov*Math.PI/360)*camera.aspect;
   const reach=seat?clamp(1.962/tan,3.411,6.65):clamp(.969/tan,2.035,5.15);
   const d=Math.min(limit,reach);
   const height=seat?1.155:.827+(pos.lift||0);
   const lift=seat?clamp((2.43-d)*.94,0,.52):clamp((1.84-d)*.56,0,.28);
   const zoom=scale*Math.max(.422,d/reach)*api.walkUI.offset.zoom;
   if(Math.abs(camera.zoom-zoom)>.0001){camera.zoom=zoom;camera.updateProjectionMatrix()}
   camera.position.set(origin.x-Math.sin(spin)*d,floorAt(origin)+Math.max(.734,height+rise*d+lift),origin.z-Math.cos(spin)*d);
   camera.lookAt(origin.x,floorAt(origin)+height,origin.z);
 }
 // Texture preparation on a slow link can take longer than a gesture.
 // Pin the pose at shutter time, leaving the live multiplayer clock alone.
 function freeze(){
   const {rite,channel}=api.companions,{camera,walkUI}=api;
   const t=performance.now()*.001,exterior=walkUI.exterior;
   const glowAt=rite.guests.glow(channel.counts.id);
   // Keep the actual lens and a handful of scalar poses, never the actors
   // or their geometry. The visitor is free to walk during a slow download.
   const partners=new Map();
   for(const p of channel.peers.values()){
     const {id,x,z,level,yaw,pitch,seat,lift,crouch,action,since,echoAt}=p;
     partners.set(id,{id,x,z,level,yaw,pitch,seat,lift,crouch,action,since,echoAt,glowAt:rite.guests.glow(id)});
   }
   if(group){
     const cast=group;
     const shot=photo={t,partners,glowAt};
     return {valid:()=>photo===shot&&group===cast&&present(),
       saved:()=>api.companions.events.book.award('photo','群蛙小像',cast.lineup.length+' 人合照已拍摄'),
       release(){if(photo===shot){cancelTimer();photo=null;api.request()}}};
   }
   const shot=photo={t,partners,glowAt,action:rite.action,started:rite.started,
     lens:{position:camera.position.clone(),rotation:camera.quaternion.clone(),zoom:camera.zoom},
     pose:{...pos},duck:walkUI.duck,visibility:walkUI.visibility};
   return {
     valid:()=>photo===shot&&walkUI.exterior===exterior,
     release(){if(photo===shot){photo=null;api.request()}}
   };
 }
 function draw(t,dt,channel,rite){
   const id=channel.counts.id||1;
   if(id!==identity){
     me?.dispose();identity=id;
     me=pilgrim(scene,{id,seat:pos.seat,friend:false},api.atmosphere.moon);
   }
   if(group){
     const frame=photo?.t??t;
     for(const [i,slot] of group.lineup.entries()){
       const peer=i?channel.peers.get(slot.id):null;
       if(i&&!peer)continue;
       if(peer&&!peer.actor)peer.actor=pilgrim(scene,{...slot,friend:peer.friend},api.atmosphere.moon);
       const pose=peer||rite;
       let action=pose.action,since=peer?pose.since:pose.started;
       // A private pose for this shutter only, not a network emote.
       if(photo||countdown&&frame>group.shotAt-.85){
         action=i%3===1?LAUGH:WAVE;since=photo?frame-(action===LAUGH?.78:.91):group.shotAt-.85;
       }
       const glowAt=photo?(i?photo.partners.get(slot.id)?.glowAt:photo.glowAt):rite.guests.glow(slot.id);
       (peer?.actor||me).animate({...slot,action,since,glowAt},frame,dt,3,0,false,0,1,api.photographing,channel.taken);
     }
     if(countdown)api.request();
     return;
   }
   const still=api.photographing&&photo,pose=still||rite,walk=api.walkUI;
   const place=still?.pose??pos;
   const third=walk.third;
   const visibility=third?(still?.visibility??walk.visibility):1;
   if(!visibility){hide();return false}
   const live=me.animate({...place,id,pitch:Math.min(.106,place.pitch),action:pose.action,since:pose.started,
     crouch:third?(still?.duck??walk.duck):0,visibility,glowAt:still?pose.glowAt:rite.guests.glow(id)},
     pose.t??t,dt,3,third&&!still?walk.speed:0,false,0,1,api.photographing,channel.taken);
   return live;
 }
 function present(){
   const channel=api.companions?.channel;
   return !!group&&channel.counts.phase==='live'&&group.lineup[0].id===channel.counts.id&&
     group.lineup.slice(1).every(p=>{
       const peer=channel.peers.get(p.id);
       return peer&&closeBy(pos,peer.into,8.5);
     });
 }
 function cancelTimer(){
   clearTimeout(countdown);countdown=0;
   timer.hidden=true;shutter.disabled=false;
 }
 function gather(){
   const channel=api.companions.channel;
   const ids=neighbours(pos,channel.peers);
   if(!ids.length){announce('请和同厅的访客走到 8 米以内');return}
   const cast=stagePhoto(pos,[channel.counts.id,...ids]);
   if(!cast){announce('这里不够宽敞，往厅中央走几步再试');return}
   if(origin)api.walkUI.togglePortrait();
   api.walkUI.togglePortrait();if(!origin)return;
   group=cast;seat=null;work=null;
   $('museum').classList.add('group-portrait');
   button.firstElementChild.textContent='B';
   shutter.lastElementChild.textContent='3 秒合照';
   shutter.title='倒数 3 秒后保存 4K 合照';
   api.request();
   announce(cast.lineup.length+' 人入镜 · 点「3 秒合照」拍摄，移动即可退出');
 }
 function checkGroup(){
   if(group&&!present()){
     api.walkUI.togglePortrait();announce('有访客离开了镜头，请重新集合');
   }
   return !!group;
 }
 function snap(){
   if(!group)return api.photo();
   if(countdown||photo||!checkGroup())return;
   if($('save-picture').disabled){announce('这个浏览器暂不支持 4K 拍摄');return}
   group.shotAt=performance.now()*.001+3;
   shutter.disabled=true;
   function step(){
     if(document.hidden||isModal()||!checkGroup()){cancelTimer();return}
     const remaining=group.shotAt*1000-performance.now();
     if(remaining<=0){cancelTimer();api.photo();return}
     timer.textContent=Math.ceil(remaining/1000);timer.hidden=false;
     countdown=setTimeout(step,Math.min(remaining,1000));api.request();
   }
   step();
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelTimer()});
 shutter.onclick=snap;
 return {toggle,aim,draw,hide,rotate,zoom,freeze,gather,snap,checkGroup,cancelTimer,
   get still(){return api.photographing?photo:null},
   get group(){return !!group},
   get active(){return !!origin},get work(){return work}
 };
}
