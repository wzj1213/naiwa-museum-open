import {floorAt,stairLevel,stair} from './upper.js';
import {clear} from './layout.js';
import {limit,turn,follow} from './locomotion.js';

const {sin,cos,atan2,hypot,abs,min,max,exp,PI}=Math;
const smooth=v=>v*v*(3-2*v);
const blend=(a,b,k)=>a+(b-a)*k;
const approach=(a,b,k)=>abs(a-b)<.0005?b:blend(a,b,k);
const radius=.239;
export const normalDistance=3.32;
export const closestDistance=1.55,furthestDistance=5.2;

// Sweep the whole arm of the camera, not just its end. The navigation
// index knows about the backs of frames, columns, rails and the pool.
// A final bisection keeps a slow pan along a wall free of visible steps.
export function cameraFraction(x,z,dx,dz,test=clear,level=0){
 const length=hypot(dx,dz),n=Math.ceil(length/.136);
 for(let i=1;i<=n;i++){
   if(test(x+dx*i/n,z+dz*i/n,radius,true,stairLevel(x+dx*i/n,z+dz*i/n,level)))continue;
   let lo=(i-1)/n,hi=i/n;
   for(let j=0;j<6;j++){
     const k=(lo+hi)*.5;
     if(test(x+dx*k,z+dz*k,radius,true,stairLevel(x+dx*k,z+dz*k,level)))lo=k;
     else hi=k;
   }
   return lo;
 }
 return 1;
}

function framing(camera,distance,side,seat){
 const {aspect,fov}=camera,narrow=limit((1.12-aspect)/.63,0,1);
 // Leave room for the wings on a narrow phone. The front orbit can
 // come closer, while keeping the elbows inside the frame at full zoom.
 const fit=min(2.2,.34+.562/(Math.tan(fov*PI/360)*aspect));
 const boom=max(fit,distance*(1+(.145*side-.05)*narrow));
 const shift=side*min(.612-.234*narrow,.612-.151*seat,.315*boom);
 return {boom,shift};
}
const height=(side,seat)=>.912+.55*side+seat*(.329-.221*side);
const run=(boom,pitch)=>boom*(pitch>0?max(.73,cos(pitch)):cos(pitch));
const altitude=(eye,boom,pitch)=>limit(eye-boom*sin(pitch),.685,3.55);

// Crossing the inside of a helical rail is especially easy with a
// shoulder offset. Recenter gradually while hugging that rail.
function shoulderRoom(x,z){
 if(abs(x)<stair.x-1.5||z<14||z>=30)return 1;
 const u=abs(x)-stair.x;
 const gap=hypot(max(0,u),z-stair.z)-stair.inner;
 const round=smooth(limit((gap-.32)/1.12,0,1));
 return blend(round,1,smooth(limit(-u/1.5,0,1)));
}

// Keep the reticle beside the head when a wall behind the visitor limits
// the boom. Recheck the diagonal too, so it cannot slip around a corner.
function clearance(x,z,s,c,along,shift,level){
 const dx=along*s+shift*c,dz=along*c-shift*s;
 let fraction=cameraFraction(x,z,dx,dz,clear,level);
 let extra=0;
 if(fraction<1&&shift){
   const keep=shift*min(1,along*fraction/1.18);
   const ax=along*fraction*s+keep*c,az=along*fraction*c-keep*s;
   const reach=cameraFraction(x,z,ax,az,clear,level);
   if(reach>.8){
     fraction*=reach;
     extra=keep*reach-shift*fraction;
   }
 }
 return {x,z,dx,dz,level,limit:fraction,extra};
}

// When a map route or a bench names a work, put its centre on the
// chosen lens. Only change the arrival angles. Selection and reach
// remain measured from the visitor, independently of the zoom.
export function frameWork(camera,distance,point,target,seated=false){
 const dx=point.x-target.x,dz=point.z-target.z,d=hypot(dx,dz);
 if(d<.7)return point;
 const bearing=atan2(dx,dz),{boom,shift:baseline}=framing(camera,distance,1,Number(seated));
 const shift=baseline*shoulderRoom(point.x,point.z);
 const eye=height(1,Number(seated));
 let yaw=bearing,pitch=atan2(target.y-floorAt(point)-eye,d);
 for(let i=0;i<5;i++){
   const h=run(boom,pitch);
   const {limit:f,extra}=clearance(point.x,point.z,sin(yaw),cos(yaw),h,shift,point.level);
   const side=f*shift+extra;
   yaw=bearing+Math.asin(side/d);
   const y=blend(eye,altitude(eye,boom,pitch),f);
   pitch=atan2(target.y-floorAt(point)-y,Math.sqrt(d*d-side*side)+h*f);
 }
 return {...point,yaw,pitch};
}

// The camera owns its orbit. Looking around a stationary pilgrim should
// neither spin the actor nor publish a stream of turns to the other guests.
export function followView(pos,prefs,reduce){
 let yaw=pos.yaw,pitch=pos.pitch,distance=prefs.distance;
 let fraction=1,flip=null,behind=null,last=0,side=1,seat=0,fade=1,obscured=false;
 let cache=null;
 const enabled=()=>prefs.third;
 function align(){
   yaw=pos.yaw;pitch=pos.pitch;flip=behind=null;
 }
 function release(){
   pos.yaw=yaw;pos.pitch=pitch;flip=behind=null;
 }
 function reset(){
   align();distance=prefs.distance;last=0;fraction=side=1;
   seat=Number(!!pos.seat);obscured=false;fade=1;
 }
 function orbit(dx,dy){
   if(!dx&&!dy)return;
   flip=null;yaw+=dx;pitch=limit(pitch+dy,-1.42,PI/2);
 }
 function reverse(t){
   const front=flip?!flip.front:cos(pos.yaw-yaw)>=0;
   // A second tap returns to the painting the visitor was looking at,
   // including the original elevation. Walking invalidates that bookmark.
   if(front)behind={yaw,pitch};
   const angle=turn(yaw,front?pos.yaw+PI:behind?.yaw??pos.yaw);
   flip={start:t,yaw,pitch,angle,goal:front?.124:behind?.pitch??-.116,front};
   if(!front)behind=null;
 }
 function dolly(logScale){
   prefs.distance=limit(prefs.distance*exp(logScale),closestDistance,furthestDistance);
 }
 // WASD is relative to the screen, even if the player orbits through
 // 180 degrees and then starts walking. Turn the rig, never the lens.
 function steer(x,z,dt){
   if(x*x+z*z<1e-10)return;
   behind=null;
   const angle=atan2(-x,-z);
   const delta=turn(pos.yaw,angle);
   pos.yaw+=limit(delta*(1-exp(-dt*24)),-dt*15,dt*15);
   pos.pitch=approach(pos.pitch,limit(pitch,-.45,.56),1-exp(-dt*13));
 }
 // A guide knows when it will turn through a narrow doorway. Probe
 // the upcoming motion before the boom clips a door jamb. Use the same
 // integrator on copies, without changing the player or the network pose.
 function upcoming(journey,boom,shift){
   const guide={...journey},p={...pos};
   let permitted=1;
   for(let j=1;j<=30&&!guide.done;j++){
     const allowance=max(0,j-1.25)/28;
     if(allowance>=permitted)break;
     for(let k=0;k<2&&!guide.done;k++)follow(guide,p,1/120,prefs.pace);
     const fraction=clearance(p.x,p.z,sin(p.yaw),cos(p.yaw),run(boom,p.pitch),
         shift*shoulderRoom(p.x,p.z),p.level).limit;
     permitted=min(permitted,fraction+allowance);
   }
   return permitted;
 }
 function aim(camera,offset,stride,t,photo=false,journey=null){
   const fresh=!last;
   const dt=!fresh&&!photo?limit((t-last)*.001,0,.1):0;
   if(!photo)last=t;
   const k=reduce.matches?1:1-exp(-dt*14);
   if(flip){
     const f=reduce.matches?1:smooth(limit((t-flip.start)/432,0,1));
     yaw=flip.yaw+flip.angle*f;pitch=blend(flip.pitch,flip.goal,f);
     if(f===1)flip=null;
   }
   distance=approach(distance,prefs.distance,k);
   seat=approach(seat,Number(!!pos.seat),k);
   // Leave the crosshair to the right of the head when following.
   // In front, centre the face and the two hands at every distance.
   // Strafing should not move the reticle into a wing. Start to centre
   // the actor only after the orbit has crossed the shoulder line.
   const shoulder=smooth(limit((cos(yaw-pos.yaw)+.81)/.78,0,1));
   side=approach(side,shoulder,k);
   const {boom,shift:baseline}=framing(camera,distance,side,seat);
   const shift=baseline*shoulderRoom(pos.x,pos.z);
   const s=sin(yaw),c=cos(yaw);
   // After the ground stops the orbit, keep looking up without driving
   // the camera through the visitor's chin on the way to the cupola.
   const along=run(boom,pitch);
   const dx=along*s+shift*c,dz=along*c-shift*s;
   const x=pos.x+offset.x,z=pos.z+offset.z;
   if(!cache||pos.level!==cache.level||x!==cache.x||z!==cache.z||dx!==cache.dx||dz!==cache.dz){
     cache=clearance(x,z,s,c,along,shift,pos.level);
   }
   // Move in on the very frame that an obstacle would obscure the
   // visitor. Follow the surface back out with a damped extension.
   const reach=journey&&!photo?min(cache.limit,upcoming(journey,boom,baseline)):cache.limit;
   fraction=min(reach,approach(fraction,reach,journey&&!reduce.matches?1-exp(-dt*5.8):k));
   const eye=height(side,seat)+(pos.lift||0)-.204*stride.duck;
   const y=altitude(eye,boom,pitch);
   // Hysteresis avoids flicker in a doorway. Intermediate coverage is
   // temporary, so a visitor never remains stippled against a wall.
   const length=fraction*hypot(along,shift,y-eye);
   obscured=length<(obscured?1.26:1.11);
   const visible=obscured?0:1;
   if(fresh||reduce.matches||length<.8)fade=visible;
   else fade+=limit(visible-fade,-dt*12,dt*9);
   const extra=cache.limit?cache.extra*(fraction/cache.limit):0;
   const cx=x+dx*fraction+c*extra,cz=z+dz*fraction-s*extra;
   const floor=floorAt(pos),behindFloor=floorAt({x:cx,z:cz,level:pos.level});
   const cy=floor+blend(1.67+offset.y,blend(eye,y,fraction),fade);
   const doorway=pos.level&&Math.abs(cz-10.755)<2.03&&min(abs(abs(cx)-11),abs(abs(cx)-29))<.91;
   camera.position.set(cx,min(doorway?8.38:Infinity,max(behindFloor+.49,cy)),cz);
   camera.rotation.set(pitch,yaw,0,'YXZ');
   if(camera.zoom!==offset.zoom){camera.zoom=offset.zoom;camera.updateProjectionMatrix()}
   return {fade,moving:!!flip||fade!==visible||distance!==prefs.distance||side!==shoulder||fraction!==reach||seat!==Number(!!pos.seat)};
 }
 reset();
 return {align,reset,release,orbit,reverse,dolly,steer,aim,
   get enabled(){return enabled()},get yaw(){return enabled()?yaw:pos.yaw},
   get pitch(){return enabled()?pitch:pos.pitch}};
}
