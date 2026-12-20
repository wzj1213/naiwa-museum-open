import {floorAt,stairLevel} from './upper.js';
import * as T from 'three';
import {$,ico,announce,withdraw,clamp,reduce,isModal,touch} from './base.js';
import {exhibits} from './palace.js';
import {homeView,zones,roomAt,rayIsClear,clear,route} from './layout.js';
import {mapOfPalace} from './plan.js';
import {V} from './fabric.js';
import {galleryPicker} from './picking.js';
import {BY_KEY,withinReach,readingRanges} from './protocol.js';
import {pickSeat,nearestSeat,beside,standPosition,sitView,seatedEye,freeSeat} from './seating.js';
import {seats} from './rooms.js';
import {createPortrait} from './portrait.js';
import {followView,frameWork} from './follow-view.js';
import {preferences} from './controls.js';
import {actionFor} from './bindings.js';
import {body,halt,jump,verticalOffset,moveBody,gait,unsettled,pathTo,follow,turn} from './locomotion.js';

const approachWork='走近一些再查看展签';
const wasd=['KeyW','KeyS','KeyA','KeyD'];
const keyCodes=[...wasd,'ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','ControlLeft','ControlRight','KeyQ','KeyZ','KeyC'];
export function startWalk(api){
 const {camera,pos,scene,request}=api,screen=$('world'),stick=$('joystick'),hall=$('museum');
 const pickWork=galleryPicker(exhibits);
 const {prefs,save}=preferences(),stride=body(),keys=new Set();
 const view=followView(pos,prefs,reduce);
 const pad={x:0,y:0,rush:false,duck:false};
 const enabled=()=>document.body.dataset.ready!=='failed'&&!document.hidden&&!isModal();
 const looking=()=>document.pointerLockElement===screen;
 const chair=$('sit'),tag=$('object-tag'),abort=$('abort'),aim=$('crosshair');
 const direction=new T.Vector2(),ray=new T.Raycaster(),ground=new T.Plane(V(0,1,0),0);
 const pip=new T.Mesh(new T.RingGeometry(.22,.252,56),new T.MeshBasicMaterial({color:0xa06c30,side:T.DoubleSide,transparent:true,opacity:.87}));
 pip.visible=false;pip.rotation.x=-Math.PI/2;scene.add(pip);
 const offset={x:0,y:0,z:0,zoom:1};
 const portrait=createPortrait(api);
 function readingSpot(ex){
   const point=ex.readingSpot(readingRanges[prefs.reading]);
   return prefs.third?frameWork(camera,prefs.distance,point,ex.pt):point;
 }
 function seatLook(seat){
   const target=prefs.third&&seat.work&&exhibits.find(ex=>ex.work.id===seat.work)?.pt;
   if(!target)return sitView(seat,exhibits);
   const {yaw,pitch}=frameWork(camera,prefs.distance,seat,target,true);
   return {yaw,pitch};
 }
 const interactions={portrait,view,togglePortrait,beginWheel,bindings:()=>prefs.keys,prayerRange:()=>prefs.prayer,openWork:()=>{},catalog:()=>{},routeTo,readingSpot,start:wake,reset,stop,interrupt,
   advance,afterCamera,offset,aim:placeCamera,refresh:()=>{room=-1;view.reset();wake()},
   get third(){return view.enabled&&!portrait.active},
   get exterior(){return view.enabled||portrait.active},
   get visibility(){return visibility},get duck(){return stride.duck},get speed(){return stride.speed}};
 let visibility=0,zoomTimer=0,pinch=null,previousThird=prefs.third;
 const hips=V(),chin=V();
 let primary=false,dragging=null,joy=null,hover=null,active=null,room=-1,prev=0,journey=null;
 let closeLook=false,lastYaw=Infinity,locked=false,waiting=false,denied=false,lastExit=-Infinity;
 let fallback=false,suppress=false,mouseEpoch=-Infinity,dirty=true,turned=false;
 let guideVisible=true,pendingHover=false,pointed=null,prayerTarget=null;
 let offer=null,blockedSeatKey=false,onArrival=null,ease=null,returnFocus=null;
 const taken=()=>api.companions?.channel.taken;
 pos.seat=0;
 interactions.unavailableSeat=id=>{
   if(pos.seat!==id)return;
   const next=freeSeat(seats[id-1],taken());
   if(next){sit(next);announce('那一位刚有人坐了，已为你挪到旁边')}
   else{stand();announce('这张长凳坐满了，换一张试试')}
 };
 interactions.refreshSeats=()=>{if(!pos.seat&&offer)seatingHUD(offer,chair.firstElementChild.textContent==='E',blockedSeatKey)};
 interactions.focused=()=>active||pointed;
 // A passing cursor over another work must never retarget a gesture.
 interactions.aimedWork=()=>active&&active!==prayerTarget?null:prayerTarget;
 interactions.guiding=()=>!!journey;
 interactions.clearView=target=>rayIsClear(pos,target);
 interactions.visibleBetween=(a,b)=>rayIsClear(a,b,a.level??pos.level);
 if(__CHECK__){interactions.pick=pick;interactions.body=stride;interactions.rest=rest;interactions.stand=stand;interactions.seatLook=seatLook}
 function explore(){
   if(!guideVisible)return;
   guideVisible=false;
   hall.classList.add('exploring');
 }
 function visibleFromBoth(p,to){
   return rayIsClear(p,to)&&(!interactions.third||rayIsClear(camera.position,to,pos.level));
 }
 function pick(x,y){
  direction.set(x/screen.clientWidth*2-1,1-y/screen.clientHeight*2);
  ray.setFromCamera(direction,camera);
  if(interactions.third&&visibility>.45){
    const base=floorAt(pos)+(pos.lift||0)+(pos.seat?.347:0)-stride.duck*.154;
    hips.set(pos.x,base+.341,pos.z);chin.set(pos.x,base+1.108,pos.z);
    if(ray.ray.distanceSqToSegment(hips,chin)<.322**2)return {self:true};
  }
  // Resolve the nearest visible surface before deciding whether it
  // can be used. A far work must also block the ground click behind it.
  let {best,contact,closest}=pickWork(ray,pos,visibleFromBoth);
  const bench=pickSeat(ray.ray,pos,closest);
  ground.constant=-floorAt(pos);
  const g=ray.ray.intersectPlane(ground,V());
  if(g&&camera.position.distanceTo(g)<closest-.08)best=null;
  if(bench&&visibleFromBoth(pos,bench.seat))return {ex:null,seat:bench.seat,d:bench.distance,ground:g};
  if(best&&!withinReach(BY_KEY.get(best.work.id),pos.x,pos.z,contact,readingRanges[prefs.reading],pos.level)){
    return {ex:null,aimed:best,far:true,d:closest,ground:null};
  }
  return {ex:best,d:closest,ground:g};
 }
 // The cursor, crosshair, E and label use the same live hit test. Re-pick
 // when an action fires: the visitor may have moved since the last frame.
 function targets(){
   const center=pick(screen.clientWidth*.5,screen.clientHeight*.5);
   const over=hover&&!looking()&&!dragging?pick(hover.x,hover.y):null;
   const focus=over&&(over.self||over.seat||over.ex||over.far)?over:center;
   return {center,over,focus};
 }
 function highlight(ex){
   if(ex===active)return;
   active=ex;tag.hidden=!ex;aim.classList.toggle('ready',!!ex);
   if(ex)withdraw(approachWork);
   if(ex)tag.innerHTML=(touch.matches?ico('view'):'<kbd>E</kbd>')+'<span>'+ex.work.title+'</span>'+ico('diagonal');
 }
 function seatingHUD(seat=null,aimed=false,blocked=false){
   offer=seat;blockedSeatKey=blocked;
   const seated=pos.seat>0;
   $('portrait').hidden=!(seated||portrait.active);
   chair.hidden=!(seated||seat);
   if(chair.hidden)return;
   const main=!active&&!pointed&&!blocked;
   const far=seat&&Math.hypot(seat.x-pos.x,seat.z-pos.z)>1.65;
   const full=seat&&!freeSeat(seat,taken());
   const name=seated?'起身':full?'已坐满':far&&aimed?'走去坐下':'坐下';
   const key=!seated&&(main||aimed)?'E':'X';
   if(chair.dataset.action!==name+key){
     chair.dataset.action=name+key;
     chair.firstElementChild.textContent=key;
     chair.lastElementChild.textContent=name;
     chair.title=seated?'按 X 或移动起身':full?'三个位置都有人了':'点击长凳选择座位，也可以按 X 坐下';
   }
 }
 function updateHUD(force=false){
   const z=roomAt(pos.x,pos.z,pos.level);
   if(z!==room||force){
     const area=zones[z];room=z;
     $('zone-name').textContent=area.name;$('zone-no').textContent=(z===4?'Garden':z>=16?'I – II':pos.level?'2F · Hall':'Hall')+' '+area.roman;
     document.title='神圣奶蛙博物馆 · '+area.name;
   }
   if(view.yaw!==lastYaw){
     $('needle').setAttribute('transform','rotate('+(view.yaw*180/Math.PI)+' 22 22)');
     lastYaw=view.yaw;
   }
   if(journey||portrait.active){
     pointed=prayerTarget=null;highlight(null);seatingHUD();
     if(portrait.active)screen.style.cursor=dragging?'grabbing':'grab';
     return;
   }
   const {center,over,focus}=targets();
   pointed=focus.self||focus.seat||focus.far?null:center.ex;
   // A distant centre hit can still be in prayer range. Never expose
   // it as a readable label or let the cursor replace the centre ray.
   const target=center.ex||center.aimed,underCursor=focus.ex||focus.aimed;
   prayerTarget=focus.self||focus.seat||underCursor&&underCursor!==target?null:target||null;
   highlight(focus.ex);
   seatingHUD(pos.seat?null:focus.seat||nearestSeat(pos),!!focus.seat,focus.far);
   aim.classList.toggle('ready',!!(focus.ex||focus.seat));
   const cursor=over?.self||over?.seat?'pointer':over?.ex?'zoom-in':dragging?'grabbing':'grab';
   if(screen.style.cursor!==cursor)screen.style.cursor=cursor;
 }
 function afterCamera(){
   if(dirty&&enabled()){dirty=false;updateHUD();api.companions?.hud()}
 }
 function wake(){dirty=true;request()}
 // A hover only changes DOM. Avoid a full second scene pass for every
 // pixel the pointer moves across an otherwise stationary view.
 function hoverOnly(){
   if(pendingHover)return;
   pendingHover=true;
   requestAnimationFrame(()=>{
     pendingHover=false;
     if(!dirty&&enabled()&&!looking()&&!journey){updateHUD();api.companions?.hud()}
   });
 }
 function cancelGuide(){
   onArrival=null;
   if(journey){journey=null;abort.hidden=true;pip.visible=false;wake()}
 }
 function stop(){cancelGuide();halt(stride,pos);closeLook=false;wake()}
 function reset(){
   if(portrait.active)portrait.toggle(false);
   pos.seat=0;ease=null;
   api.companions?.cancel();resetKeys();stop();guideVisible=true;hall.classList.remove('exploring');
   Object.assign(pos,{level:0},homeView());halt(stride,pos);view.reset();hover=null;
   request();
 }
 function routeTo(point,title='',chairGoal=null){
   if(portrait.active)togglePortrait();
   if(pos.seat)stand(point.x-pos.x,point.z-pos.z);
   resetKeys();stop();
   const points=route(pos,point);
   if(!points.length){announce('请在可行走的地面上选择位置');return}
   if(prefs.third)view.release();
   explore();journey=pathTo(pos,points);onArrival=chairGoal;
   const end=points.at(-1);
   pip.visible=true;pip.position.set(end.x,floorAt(end)+.029,end.z);
   if(title){
     abort.innerHTML='<span>前往'+title+'</span>'+ico('close');
     abort.hidden=false;
   }
   prev=performance.now();wake();
 }
 // Keep the authoritative position at the selected seat while only
 // the camera eases down. Turning the mouse always wins over auto-aim.
 function relocate(x,z,id,look){
   if(portrait.active)portrait.toggle(false);
   const start=performance.now();
   const before={x:pos.x+offset.x,z:pos.z+offset.z,y:offset.y};
   if(prefs.third&&look)view.release();
   const extent=Math.hypot(x-before.x,z-before.z);
   const duration=id?Math.max(385,extent*298+235,look?Math.abs(turn(pos.yaw,look.yaw))*213:0):288;
   ease={dx:before.x-x,dz:before.z-z,dy:before.y-(id?seatedEye-1.67:0),
     start,duration,look,yaw:pos.yaw,pitch:pos.pitch};
   Object.assign(pos,{x,z,seat:id,lift:0,crouched:false});
   stride.y=0;halt(stride,pos);
   if(reduce.matches){if(look){Object.assign(pos,look);view.align()}ease=null}
   hover=null;closeLook=false;
   // A seat is part of the next regular pose. Even rapid toggles stay within the input budget.
   wake();
 }
 function stand(dx=-Math.sin(view.yaw),dz=-Math.cos(view.yaw)){
   if(!pos.seat)return;
   const point=standPosition(pos,dx,dz);
   if(!point)return;
   api.companions?.cancel();
   cancelGuide();relocate(point.x,point.z,0,null);
 }
 function sit(preferred){
   const seat=freeSeat(preferred,taken());
   if(!seat){announce('这张长凳坐满了，换一张试试');return}
   api.companions?.cancel();explore();resetKeys();stop();
   relocate(seat.x,seat.z,seat.id,seatLook(seat));
 }
 function rest(preferred){
   if(pos.seat){stand();return}
   if(!preferred){announce('请靠近长凳，或点选一个坐垫');return}
   const seat=freeSeat(preferred,taken());
   if(!seat){announce('这张长凳坐满了，换一张试试');return}
   if((pos.level||0)===seat.level&&Math.hypot(seat.x-pos.x,seat.z-pos.z)<1.65&&rayIsClear(pos,seat)){
     sit(seat);return;
   }
   const approach=beside(seat,pos);
   if(!approach){announce('请从长凳另一侧入座');return}
   routeTo(approach,'长凳',seat);
 }
 chair.onclick=()=>rest(offer);
 // The photo studio is opt-in. Gestures never change the camera, input
 // focus, pointer lock, chosen zoom or the orbit around the visitor.
 function changeView(){
   if(prefs.third===previousThird)return;
   previousThird=prefs.third;
   if(prefs.third)view.reset();
   else{view.release();portrait.hide();visibility=0}
   hover=null;primary=false;pinch=null;
   if(ease)ease.look=null;
   if(!isModal())announce(prefs.third?(touch.matches?'第三人称 · 轻点自己看正面，双指缩放':'第三人称 · 中键或 Shift + N 转换角度，滚轮调远近'):'第一人称');
   wake();
 }
 $('third-person').addEventListener('input',changeView);
 $('reset-walk').addEventListener('click',()=>{
   if(!$('walk-settings').hidden)changeView();
 });
 function toggleView(){
   if(portrait.active)togglePortrait();
   $('third-person').click();
   screen.focus({preventScroll:true});
 }
 $('perspective').onclick=toggleView;
 function reverse(){
   if(!interactions.third)return;
   if(ease)ease.look=null;
   cancelGuide();explore();hover=null;view.reverse(performance.now());wake();
 }
 function zoom(logScale){
   view.dolly(logScale);
   clearTimeout(zoomTimer);zoomTimer=setTimeout(save,220);
   wake();
 }
 function placeCamera(camera,t){
   if(portrait.active){portrait.aim(camera);return}
   if(prefs.third){
     const frame=view.aim(camera,offset,stride,t,api.photographing,journey);
     visibility=frame.fade;
     if(frame.moving)wake();
   }else{
     camera.position.set(pos.x+offset.x,floorAt(pos)+1.67+offset.y,pos.z+offset.z);
     camera.rotation.set(pos.pitch,pos.yaw,0,'YXZ');
     if(camera.zoom!==offset.zoom){camera.zoom=offset.zoom;camera.updateProjectionMatrix()}
   }
 }
 function togglePortrait(){
   if(!portrait.active){
     if(!stride.grounded){announce('落地后即可合影');return}
     returnFocus={aimed:interactions.aimedWork(),label:pointed};
     resetKeys();cancelGuide();explore();
   }
   portrait.toggle(!portrait.active,returnFocus?.aimed?.work.id);hover=null;
   if(portrait.active)release();
   else{
     // The next key may arrive before the roaming camera renders.
     // Restore the work immediately so E and F cannot miss that frame.
     pointed=returnFocus?.label||null;prayerTarget=returnFocus?.aimed||null;highlight(pointed);returnFocus=null;
   }
   api.companions?.hud();
   wake();
 }
 $('portrait').onclick=togglePortrait;
 const held=code=>Number(keys.has(code));
 function input(){
   return {
     forward:held('KeyW')+held('ArrowUp')-held('KeyS')-held('ArrowDown')-pad.y,
     side:held('KeyD')-held('KeyA')+pad.x,
     turn:held('ArrowLeft')-held('ArrowRight'),tilt:held('KeyQ')-held('KeyZ'),
     run:keys.has('ShiftLeft')||keys.has('ShiftRight')||pad.rush,
     crouch:keys.has('KeyC')||keys.has('ControlLeft')||keys.has('ControlRight')||pad.duck,
     slow:closeLook,pace:prefs.pace
   };
 }
 // Integrate up to the input edge, then use the new state for the remainder
 // of the frame. Never catch up a background tab in one huge step.
 function integrate(t){
   if(!prev){prev=t;return}
   const elapsed=clamp((t-prev)/1000,0,.085);
   prev=Math.max(t,prev);
   if(!elapsed)return;
   const controls=input();
   const n=Math.ceil(elapsed*120),dt=elapsed/n;
   for(let k=0;k<n;k++){
     let moved=0;
     if(journey){
       const x=pos.x,z=pos.z;
       follow(journey,pos,dt,prefs.pace,stride);
       if(prefs.third)view.align();
       moved=Math.hypot(pos.x-x,pos.z-z);
       if(journey.blocked>.22){stop();announce('已停在展台边')}
       else if(journey.done){
         const chairGoal=onArrival;
         cancelGuide();
         if(chairGoal){sit(chairGoal);break}
       }
     }else{
       const spin=controls.turn*dt*1.94*prefs.look,tilt=controls.tilt*dt*1.28*prefs.look;
       if(portrait.active)portrait.rotate(spin,tilt*.67);
       else if(prefs.third)view.orbit(spin,tilt);
       else{pos.yaw+=spin;pos.pitch=clamp(pos.pitch+tilt,-1.42,Math.PI*.5)}
       if(!pos.seat){
         const x=pos.x,z=pos.z;
         moved=moveBody(stride,pos,controls,dt,view.yaw);
         if(prefs.third&&moved)view.steer(pos.x-x,pos.z-z,dt);
       }
     }
     gait(stride,moved,dt,controls.run&&!controls.slow&&!controls.crouch,closeLook,reduce.matches||!prefs.gait);
   }
 }
 function advance(t){
   if(!enabled()){prev=0;turned=false;return false}
   // A settled crouch or a held Shift key is still a stationary view.
   // Looking around with a mouse or finger counts even without WASD.
   const controls=input();
   const active=ease||journey||controls.forward||controls.side||controls.tilt||controls.turn||
     unsettled(stride,closeLook,!pos.seat&&controls.crouch);
   if(active){integrate(t);dirty=true}else{prev=0;stride.speed=0}
   // No look lag. Only the physical camera origin follows the walking cycle.
   const lateral=prefs.third?0:.0085*stride.sway*Math.sin(stride.phase);
   offset.x=Math.cos(pos.yaw)*lateral;
   offset.z=-Math.sin(pos.yaw)*lateral;
   offset.y=verticalOffset(stride,reduce.matches||!prefs.gait)+.0107*stride.sway*Math.sin(2*stride.phase);
   if(pos.seat)offset.y+=seatedEye-1.67;
   if(ease){
     const v=clamp((t-ease.start)/ease.duration,0,1),q=v*v*(3-2*v);
     offset.x+=ease.dx*(1-q);offset.z+=ease.dz*(1-q);offset.y+=ease.dy*(1-q);
     if(ease.look){
        pos.yaw=ease.yaw+turn(ease.yaw,ease.look.yaw)*q;
        pos.pitch=ease.pitch+(ease.look.pitch-ease.pitch)*q;
        if(prefs.third)view.align();
     }
     if(v===1)ease=null;
   }
   offset.zoom=1+.72*stride.focus-(reduce.matches?0:.040*stride.run);
   const moving=!!active||turned;
   turned=false;
   return moving;
 }
 function shiftView(dx,dy,kind){
   if(!dx&&!dy)return;
   turned=true;
   cancelGuide();explore();hover=null;
   if(ease)ease.look=null;
   const rate=(kind==='touch'?.00515:.00242)*prefs.look/offset.zoom;
   if(portrait.active){portrait.rotate(-dx*rate*1.52,dy*rate*.77);wake();return}
   if(prefs.third){view.orbit(-dx*rate,-dy*rate);wake();return}
   pos.yaw-=dx*rate;
   pos.pitch=clamp(pos.pitch-dy*rate,-1.42,Math.PI*.5);
   wake();
 }
 function doAction({ex,far,ground,seat,self},onlyArt=false){
   if(portrait.active)return;
   if(self){if(!onlyArt)reverse();return}
   if(seat){rest(seat);return}
   if(far){announce(approachWork);return}
   if(ex){withdraw(approachWork);stop();interactions.openWork(ex.work);return}
   if(onlyArt){if(pos.seat)stand();else announce('请对准一件藏品或长凳');return}
   if(!ground||!Number.isFinite(ground.x)||!Number.isFinite(ground.z))return;
   const dx=ground.x-pos.x,dz=ground.z-pos.z,d=Math.hypot(dx,dz);
   if(d<.1)return;
   for(let dist=Math.min(27,d);dist>.15;dist-=.15){
     const goal={x:pos.x+dist*dx/d,z:pos.z+dist*dz/d};
     goal.level=stairLevel(goal.x,goal.z,pos.level);
     if(clear(goal.x,goal.z,.355,false,goal.level)&&rayIsClear(pos,goal)){routeTo(goal);return}
   }
 }
 function resetKeys(){
   keys.clear();turned=false;
   primary=false;pad.x=0;pad.y=0;pad.rush=pad.duck=false;closeLook=false;hover=null;
   $('duck').setAttribute('aria-pressed','false');stick.classList.remove('dashing');
   dragging=null;pinch=null;joy=null;fallback=false;prev=0;halt(stride,pos);
   stick.firstElementChild.style.transform='';
   wake();
 }
 const openMap=mapOfPalace(pos,routeTo,()=>api.companions?.channel.peers,seat=>{
   if(pos.seat&&seats[pos.seat-1].bench===seat.bench)return;
   if(!freeSeat(seat,taken())){announce('这张长凳坐满了，换一张试试');return}
   if(pos.seat)stand(seat.x-pos.x,seat.z-pos.z);
   rest(seat);
 },taken,readingSpot);
 function release(){
   closeLook=false;
   if(looking())document.exitPointerLock();
   wake();
 }
 function beginWheel(){
   // Keep pointer lock and the centre ray. A dialog blocks look, walk
   // and picking while the same mouse is steering the wheel. Preserve
   // a crouch or a jump while the input clock is stopped by the dial.
   portrait.cancelTimer();cancelGuide();
   stride.forward=stride.side=stride.scroll=stride.speed=0;
   prev=0;primary=false;haltLook();pad.x=pad.y=0;pad.rush=false;
   joy=null;stick.firstElementChild.style.transform='';stick.classList.remove('dashing');
   highlight(null);wake();
 }
 function interrupt(){
   portrait.cancelTimer();cancelGuide();resetKeys();highlight(null);release();api.companions?.cancel();
 }
 $('abort').onclick=stop;
 tag.onclick=()=>{
   if(!active||portrait.active||journey)return;
   const {focus}=targets();
   if(focus.ex===active)doAction(focus,true);
   else wake();
 };
 $('map').onclick=$('location').onclick=()=>{interrupt();openMap()};
 $('home').onclick=reset;
 $('help').onclick=()=>{interrupt();$('instruction').showModal();$('help-title').focus({preventScroll:true})};
 $('catalog').onclick=()=>{interrupt();interactions.catalog()};
 $('restore').onclick=toggleHUD;
 function toggleHUD(){
   const hidden=hall.classList.toggle('hidden-hud');
   $('restore').hidden=!hidden;request();
   if(hidden)announce('按 H 或轻点右下角恢复界面');
 }
 // Esc leaves the pointer usable until the next fresh movement gesture.
 // Some embedded webviews disallow pointer lock. They still allow dragging
 // and ordinary mouse motion during a WASD press.
 function unavailable(){
   waiting=false;
   if(looking()||!enabled())return;
   const first=!denied;
   denied=true;
   fallback=prefs.aim&&wasd.some(k=>keys.has(k));
   if(first)announce('当前窗口未锁定鼠标，可按住拖动环视');
   $('guidance').innerHTML='<kbd>W A S D</kbd> 行走 <i></i> 拖动转向';
   wake();
 }
 async function lock(manual=false){
   if(waiting||looking()||!enabled())return;
   if(!manual&&(touch.matches||dragging||!prefs.aim||suppress))return;
   if(denied&&!manual){fallback=true;return}
   if(!screen.requestPointerLock){unavailable();return}
   if(performance.now()-lastExit<1150&&!manual){fallback=true;return}
   waiting=true;screen.focus({preventScroll:true});
   try{await screen.requestPointerLock()}catch{unavailable()}
 }
 document.addEventListener('pointerlockerror',unavailable);
 document.addEventListener('pointerlockchange',()=>{
   waiting=false;
   const now=looking();
   if(now&&!enabled()){release();return}
   const exited=locked&&!now;
   locked=now;
   haltLook();
   hall.classList.toggle('aiming',now);aim.hidden=!now;
   if(now){
     mouseEpoch=performance.now();denied=false;suppress=false;explore();
   }else if(exited){
     lastExit=performance.now();resetKeys();
   }
   wake();
 });
 function haltLook(){dragging=pinch=hover=null;fallback=false;closeLook=false}
 document.addEventListener('mousemove',e=>{
   if(!enabled()||(!looking()&&!fallback)||dragging)return;
   if(performance.now()-mouseEpoch<65&&Math.hypot(e.movementX,e.movementY)>150)return;
   shiftView(e.movementX,e.movementY,'mouse');
 });
 screen.addEventListener('contextmenu',e=>{if(enabled())e.preventDefault()});
 screen.addEventListener('pointerdown',e=>{
   if(!enabled())return;
   if(e.button===1){if(interactions.third){e.preventDefault();reverse()}return}
   if(dragging){
     if(!pinch&&interactions.third&&e.pointerType==='touch'&&e.pointerId!==dragging.id){
       dragging.turning=true;
       pinch={id:e.pointerId,x:e.clientX,y:e.clientY,d:Math.max(12,Math.hypot(dragging.x-e.clientX,dragging.y-e.clientY))};
       screen.setPointerCapture(e.pointerId);
     }
     return;
   }
   if(looking()){
     if(e.button===0)primary=true;
     if(e.button===2){integrate(performance.now());closeLook=true;wake()}
     return;
   }
   if(e.button>2)return;
   cancelGuide();
   dragging={id:e.pointerId,x:e.clientX,y:e.clientY,turning:false,t:performance.now(),button:e.button};
   screen.setPointerCapture(e.pointerId);
 });
 screen.addEventListener('pointermove',e=>{
   if(looking()||!enabled())return;
   if(pinch&&dragging){
     const p=e.pointerId===pinch.id?pinch:dragging;
     if(e.pointerId!==p.id)return;
     p.x=e.clientX;p.y=e.clientY;
     const d=Math.max(12,Math.hypot(pinch.x-dragging.x,pinch.y-dragging.y));
     zoom(Math.log(pinch.d/d));pinch.d=d;return;
   }
   if(dragging&&e.pointerId===dragging.id){
     const dx=e.clientX-dragging.x,dy=e.clientY-dragging.y;
     if(!dragging.turning&&Math.hypot(dx,dy)<(e.pointerType==='touch'?6:3))return;
     dragging.turning=true;dragging.x=e.clientX;dragging.y=e.clientY;
     shiftView(dx,dy,e.pointerType);
   }else if(e.pointerType==='mouse'&&!journey&&!fallback){
     hover={x:e.clientX,y:e.clientY};hoverOnly();
   }
 });
 screen.addEventListener('pointerleave',()=>{
   if(!dragging&&!looking()){hover=null;hoverOnly()}
 });
 screen.addEventListener('pointerup',e=>{
   const pressed=primary;primary=false;
   if(!enabled())return;
   if(looking()){
     if(e.button===2||closeLook){closeLook=false;wake();return}
     if(pressed&&e.button===0)doAction(pick(screen.clientWidth*.5,screen.clientHeight*.5),true);
     return;
   }
   if(pinch){dropDrag(e);return}
   const down=dragging;
   if(down?.id!==e.pointerId)return;
   dragging=null;
   if(!down.turning&&down.button===0&&performance.now()-down.t<620)doAction(pick(e.clientX,e.clientY));
   wake();
 });
 // Mouse buttons can be chorded. Pointerup alone only fires on release
 // of the last button, which can leave the lens magnified.
 document.addEventListener('mouseup',e=>{
   if(e.button===2&&closeLook){closeLook=false;wake()}
 });
 function dropDrag(e){
   if(pinch?.id===e.pointerId)pinch=null;
   if(dragging?.id===e.pointerId){dragging=pinch=null;wake()}
 }
 screen.addEventListener('lostpointercapture',dropDrag);
 screen.addEventListener('pointercancel',dropDrag);
 screen.addEventListener('wheel',e=>{
   if(e.ctrlKey||!enabled()||closeLook)return;
   e.preventDefault();
   if(portrait.active){
     portrait.rotate(-e.deltaX*.004,0);
     portrait.zoom(-e.deltaY*(e.deltaMode===1?.063:.00185));wake();return;
   }
   if(Math.abs(e.deltaX)>Math.abs(e.deltaY)*1.38){
     shiftView(-e.deltaX,0,'mouse');return;
   }
   if(prefs.third){zoom(clamp(e.deltaY*(e.deltaMode===1?.063:.0017),-.48,.48));return}
   cancelGuide();explore();integrate(performance.now());hover=null;
   if(pos.seat)stand();
   const impulse=clamp(-e.deltaY*(e.deltaMode===1?.099:.0034),-.36,.36);
   stride.scroll=clamp(stride.scroll+impulse,-.418,.418);
   wake();
 },{passive:false});
 function shiftStick(e){
   const r=stick.getBoundingClientRect(),x=e.clientX-r.left-r.width*.5,y=e.clientY-r.top-r.height*.5;
   const l=Math.hypot(x,y)||1;
   const amount=clamp((l/r.width-.062)/.302,0,1)**1.25;
   integrate(performance.now());
   pad.x=x*amount/l;pad.y=y*amount/l;
   if(pos.seat&&amount>.045)stand(Math.cos(view.yaw)*pad.x+Math.sin(view.yaw)*pad.y,-Math.sin(view.yaw)*pad.x+Math.cos(view.yaw)*pad.y);
   pad.rush=l>r.width*.55&&pad.y<-.46;
   stick.classList.toggle('dashing',pad.rush);
   stick.firstElementChild.style.transform='translate('+pad.x*r.width*.30+'px,'+pad.y*r.width*.30+'px)';
   explore();wake();
 }
 stick.onpointerdown=e=>{
   if(!enabled()||joy!==null)return;
   cancelGuide();joy=e.pointerId;stick.setPointerCapture(joy);shiftStick(e);
 };
 stick.onpointermove=e=>{if(joy===e.pointerId)shiftStick(e)};
 stick.onlostpointercapture=stick.onpointercancel=stick.onpointerup=e=>{
   if(joy===e.pointerId){integrate(performance.now());pad.x=pad.y=0;pad.rush=false;stick.classList.remove('dashing');joy=null;stick.firstElementChild.style.transform='';wake()}
 };
 function leap(){
   if(!enabled())return;
   integrate(performance.now());cancelGuide();explore();hover=null;
   if(pos.seat){stand();return}
   if(portrait.active)togglePortrait();
   if(api.companions?.rite.bowing)api.companions.cancel();
   jump(stride);wake();
 }
 $('jump').onpointerdown=e=>{e.preventDefault();leap()};
 $('jump').onclick=e=>{if(!e.detail)leap()};
 $('duck').onclick=()=>{
   if(!enabled())return;
   if(pos.seat){stand();return}
   cancelGuide();explore();integrate(performance.now());pad.duck=!pad.duck;
   $('duck').setAttribute('aria-pressed',String(pad.duck));wake();
 };
 function pause(){resetKeys();cancelGuide();release()}
 window.addEventListener('blur',pause);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else wake()});
 document.addEventListener('keydown',e=>{
   if(!enabled()||e.altKey||e.metaKey||e.isComposing)return;
   const code=e.code;
   if(e.ctrlKey&&!keyCodes.includes(code)&&code!=='Space')return;
   if(keyCodes.includes(code)){
     e.preventDefault();
     if(keys.has(code)||e.repeat)return;
     cancelGuide();integrate(performance.now());
     const first=wasd.includes(code)&&!wasd.some(k=>keys.has(k));
     keys.add(code);hover=null;explore();
     if(ease)ease.look=null;
     const moves=[...wasd,'ArrowUp','ArrowDown','KeyC','ControlLeft','ControlRight'].includes(code);
     if(moves&&portrait.active)togglePortrait();
     if(pos.seat&&moves){
       const {side,forward}=input(),s=Math.sin(view.yaw),c=Math.cos(view.yaw);
       stand(c*side-s*forward,-s*side-c*forward);
     }
     if(first)lock();
     wake();return;
   }
   if(e.repeat)return;
   if(code==='KeyE'&&!portrait.active){
     const {focus}=targets();
     if(!focus.ex&&!focus.far&&!focus.seat&&(offer||pos.seat))rest(offer);
     else doAction(focus,true);
   }
   if(code==='KeyX')rest(offer||nearestSeat(pos));
   const action=actionFor(prefs.keys,code);
   if(action){
     e.preventDefault();
     if(action==='wheel')api.companions?.openWheel(code);
     else api.companions?.perform(action);
     return;
   }
   if(code==='KeyP')$('together').click();
   if(code==='KeyK')portrait.snap();
   if(code==='KeyM')$('map').click();
   if(code==='KeyG')$('catalog').click();
   if(code==='KeyH')toggleHUD();
   if(code==='Slash')$('help').click();
   if(code==='Home'){e.preventDefault();reset()}
   if(code==='Escape'){pause();if(portrait.active)togglePortrait();if(!$('restore').hidden)toggleHUD()}
   if(code==='Space'){
     if(e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible')&&!looking())return;
     e.preventDefault();leap();
   }
   if(code==='KeyB'){e.preventDefault();togglePortrait();return}
   if(code==='KeyN'){
     e.preventDefault();
     if(e.shiftKey){
       if(portrait.active)togglePortrait();
       if(!prefs.third)toggleView();
       reverse();
     }else toggleView();
     return;
   }
   if(code==='KeyV'){
     e.preventDefault();
     if(pos.seat||portrait.active){togglePortrait();return}
     if(looking()){suppress=true;pause()}else{cancelGuide();suppress=false;lock(true)}
   }
 });
 document.addEventListener('keyup',e=>{
   if(!keys.has(e.code))return;
   if(enabled())integrate(performance.now());else prev=0;
   keys.delete(e.code);
   if(!wasd.some(k=>keys.has(k)))fallback=false;
   wake();
 });
 return interactions;
}
