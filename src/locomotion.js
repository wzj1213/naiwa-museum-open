import {walk,clear,support} from './layout.js';

import {floorAt,stairLevel} from './upper.js';
const {abs,hypot,exp,sin,cos,atan2,min,max,sqrt,PI}=Math;
export const limit=(v,a,b)=>max(a,min(b,v));
export const turn=(a,b)=>atan2(sin(b-a),cos(b-a));
const blend=(from,to,dt,tau)=>to+(from-to)*exp(-dt/tau);
const smooth=v=>v*v*(3-2*v);

export function body(){
 return {side:0,forward:0,distance:0,sway:0,run:0,focus:0,scroll:0,phase:0,step:0,speed:0,y:0,vy:0,grounded:true,buffer:0,coyote:0,duck:0,impact:0,yaw:null};
}
export function halt(b,pos){
 b.side=b.forward=b.speed=b.scroll=b.sway=b.run=b.focus=0;
 b.vy=b.impact=b.coyote=b.buffer=b.duck=0;
 b.grounded=true;b.yaw=null;
 b.y=pos?support(pos,b.y):0;
 if(pos){pos.lift=b.y;pos.crouched=false}
}
export function jump(b){
 // A press at the end of a fall carries to the next contact, once.
 b.buffer=.126;
}
const gravity=22,launchSpeed=5.54;
function takeOff(b){
 if(b.buffer<=0||!b.grounded&&b.coyote<=0)return;
 b.grounded=false;b.buffer=b.impact=b.coyote=0;b.vy=launchSpeed;
}
function airborne(b,pos,dt,duck){
 const floor=support(pos,b.y);
 if(b.grounded&&floor<b.y){
   b.grounded=false;b.coyote=.083;
 }
 b.buffer=max(0,b.buffer-dt);b.coyote=max(0,b.coyote-dt);
 b.impact=max(0,b.impact-dt);
 if(!b.grounded){
   b.y+=b.vy*dt-.5*gravity*dt*dt;
   b.vy-=gravity*dt;
   if(b.y<=floor&&b.vy<=0){
     if(b.vy< -2.8)b.impact=.172;
     b.grounded=true;b.y=floor;b.vy=0;
     takeOff(b);
   }
 }
 b.duck=blend(b.duck,duck?1:0,dt,duck?.048:.064);
 if(b.duck<.002)b.duck=0;else if(b.duck>.998)b.duck=1;
 pos.lift=b.y;pos.crouched=!!duck;
}
export function verticalOffset(b,still){
 const phase=1-b.impact/.172;
 const pulse=still?0:.045*sin(PI*phase)*exp(-phase*.8);
 return b.y-.55*b.duck-pulse;
}
// Exact integral of a decaying velocity. A short press is still a step even
// when both its input edges land between two animation frames.
function stride(v,want,seconds,air=false){
 const release=abs(want)<.001;
 const tau=air?(release?.49:.164):release?.019:v*want<0?.021:abs(want)<abs(v)?.046:.039;
 const next=blend(v,want,seconds,tau);
 const travel=want*seconds+(v-next)*tau;
 return [release&&abs(next)<.004?0:next,travel];
}
export function moveBody(b,pos,input,dt,yaw=pos.yaw){
 const {side,forward,run,slow,pace=1,crouch=false}=input;
 takeOff(b);
 // Preserve momentum in world space as the visitor turns in mid-air.
 if(!b.grounded&&b.yaw!==null){
   const r=yaw-b.yaw,c=cos(r),s=sin(r);
   const sx=b.side*c+b.forward*s;
   b.forward=b.forward*c-b.side*s;b.side=sx;
 }
 b.yaw=yaw;
 const strength=hypot(side,forward);
 const speed=(crouch?1.79:slow?1.16:run?6.68:3.96)*pace/max(1,strength);
 const [ss,ds]=stride(b.side,side*speed,dt,!b.grounded);
 const [ff,df]=stride(b.forward,forward*speed,dt,!b.grounded);
 const coast=blend(b.scroll,0,dt,.062);
 const approach=df+b.scroll-coast;
 b.scroll=abs(coast)<.0005?0:coast;
 const c=cos(yaw),s=sin(yaw);
 const dx=c*ds-s*approach,dz=-s*ds-c*approach;
 const x=pos.x,z=pos.z;
 b.side=ss;b.forward=ff;
 if(dx||dz)walk(pos,dx,dz,b.y);
 airborne(b,pos,dt,crouch);
 const mx=pos.x-x,mz=pos.z-z;
 // Remove only the velocity pointing into the obstacle. The visitor slides
 // along a plinth or a wall without storing up an impulse behind it.
 const hx=dx-mx,hz=dz-mz,d=hypot(hx,hz);
 if(d>1e-7){
   const U=(c*hx-s*hz)/d,V=(-s*hx-c*hz)/d;
   const lost=max(0,b.side*U+b.forward*V);
   b.side-=U*lost;b.forward-=V*lost;
   if(abs(b.side)<.001)b.side=0;
   if(abs(b.forward)<.001)b.forward=0;
   if(abs(V)>.67)b.scroll=0;
 }
 return hypot(mx,mz);
}
// A tiny distance-based camera movement, with no change to the aiming
// direction. It settles independently of the keyboard's release.
export function gait(b,travel,dt,sprinting,focus,still){
 const v=travel/max(.00001,dt);
 b.speed=v;
 b.distance+=travel;
 b.phase+=travel*PI/(1.04+.123*v);
 b.sway=still?0:blend(b.sway,limit(v/3.96,0,1.22)*(b.grounded?1:0)*(focus?.15:1)*(1-.44*b.duck),dt,v>.02?.09:.026);
 b.run=still?0:blend(b.run,sprinting&&!focus?limit((v-4)/2.6,0,1):0,dt,.125);
 b.focus=blend(b.focus,+focus,dt,still?.016:.056);
 for(const key of ['sway','run','focus'])if(b[key]<.001)b[key]=0;
 if(1-b.focus<.001)b.focus=1;
}
export function unsettled(b,focus,duck=false){
 return !!(b.side||b.forward||b.scroll||b.sway||b.run||b.focus!==+focus||!b.grounded||b.duck!==+duck||b.buffer||b.impact);
}
const mix=(a,b,k)=>a+(b-a)*k;
const length=(a,b)=>hypot(b.x-a.x,b.z-a.z);
function point(a,b,k){
 const x=mix(a.x,b.x,k),z=mix(a.z,b.z,k);
 return {x,z,level:stairLevel(x,z,a.level)};
}
// Keep rounded corners inside the museum's walkable area. Tight gaps use
// progressively smaller turns. Preserve the original waypoint if needed.
export function pathTo(start,waypoints){
 const first={x:start.x,z:start.z,level:start.level||0},points=[first,...waypoints];
 const path=[{...first,s:0}];
 function add(p){
   const last=path[path.length-1],d=length(p,last);
   if(d>.0001)path.push({x:p.x,z:p.z,level:p.level||0,s:last.s+d});
 }
 for(let i=1;i<points.length-1;i++){
   const a=points[i-1],b=points[i],c=points[i+1];
   let trim=min(1.39,.41*length(a,b),.41*length(b,c)),rounded=false;
   while(trim>.085){
     const p=point(b,a,trim/length(a,b)),q=point(b,c,trim/length(b,c));
     const n=Math.ceil(trim*16)+1;
     const curve=[];
     for(let j=0;j<=n;j++){
       const t=j/n,o=point(point(p,b,t),point(b,q,t),t);
       if(!clear(o.x,o.z,.334,false,o.level))break;
       curve.push(o);
     }
     if(curve.length===n+1){curve.forEach(add);rounded=true;break}
     trim*=.5;
   }
   if(!rounded)add(b);
 }
 add(points.at(-1));
 const total=path.at(-1).s;
 function at(d){
   if(d<=0)return first;
   if(d>=total)return path.at(-1);
   let i=1,last=path.length-1;
   while(i<last){
     const at=(i+last)>>>1;
     if(path[at].s<d)i=at+1;
     else last=at;
   }
   const prev=path[i-1],next=path[i];
   return point(prev,next,(d-prev.s)/(next.s-prev.s));
 }
 return {path,total,at,along:0,velocity:0,angular:0,blocked:0,done:false,goal:waypoints.at(-1)};
}
export function follow(path,pos,dt,pace=1,legs){
 const {at,total,goal}=path;
 const remaining=max(0,total-path.along);
 const look=at(path.along+1.63);
 const dx=look.x-pos.x,dz=look.z-pos.z;
 const face=hypot(dx,dz)>.042?atan2(-dx,-dz):pos.yaw;
 const align=goal.yaw!==undefined;
 const bias=align?smooth(limit(1-remaining/3.9,0,1)):0;
 const angle=align?face+turn(face,goal.yaw)*bias:face;
 const slope=limit(Math.atan2(floorAt(look)-floorAt(pos),1.63)*.72,-.35,.32)-.009;
 const horizon=align?mix(slope,goal.pitch,bias):slope;
 // Keep head speed bounded even if a route starts immediately behind us.
 const diff=turn(pos.yaw,angle);
 const speed=limit(diff*5.68,-2.43,2.43);
 const change=limit((speed-path.angular)*(1-exp(-dt/.045)),-11.8*dt,11.8*dt);
 path.angular+=change;
 pos.yaw+=path.angular*dt;
 pos.pitch=blend(pos.pitch,horizon,dt,.19);
 const strain=1-.86*smooth(limit((abs(diff)-.38)/1.93,0,1))*(1-bias);
 const target=min(4.48*sqrt(pace)*strain,sqrt(14.4*remaining),remaining*8);
 path.velocity=blend(path.velocity,target,dt,target>path.velocity?.14:.06);
 if(remaining>.00001){
   path.along=min(total,path.along+min(.125,path.velocity*dt));
   if(total-path.along<.0018)path.along=total;
   const q=at(path.along);
   const moved=length(q,pos);
   if(moved>0)walk(pos,q.x-pos.x,q.z-pos.z,legs?.y);
   path.blocked=length(pos,q)>.10?path.blocked+dt:0;
 }
 // A guide may start atop a seat. Use the same foot support and fall
 // as manual movement rather than snapping the eye to floor height.
 if(legs)airborne(legs,pos,dt,false);
 if(path.along>=total){
   if(length(pos,goal)>.082)path.blocked=1;
   if(!align||(abs(turn(pos.yaw,goal.yaw))+abs(pos.pitch-goal.pitch)<.0008&&abs(path.angular)<.009)){
     if(align){pos.yaw=goal.yaw;pos.pitch=goal.pitch}
     path.done=true;
   }
 }
}
