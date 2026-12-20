import {clear,radius} from './layout.js';

import {stairLevel,floorAt} from './upper.js';
const limit=(v,min,max)=>Math.min(max,Math.max(min,v));
const pose=p=>({x:p.x,z:p.z,level:p.level||0,yaw:p.yaw,pitch:p.pitch,lift:p.lift,crouch:p.crouch});
function changed(a,b){
 return (a.level||0)!==(b.level||0)||a.x!==b.x||a.z!==b.z||a.yaw!==b.yaw||a.pitch!==b.pitch||
   a.lift!==b.lift||a.crouch!==b.crouch||a.seat!==b.seat;
}

// Keep the authoritative pose intact for maps, seating and invitations.
// Only sparse packets with measured velocity may predict beyond that point.
export function track(peer,next,now,ms,sample,canStand=clear){
 const last=peer.sample,previous=peer.into;
 if(sample&&last&&sample.seq<=last.seq)return false;
 peer.sample=sample;
 const moving=sample&&!next.seat&&(sample.vx||sample.vz);
 if(!changed(next,peer.into)&&!moving&&!(last&&(last.vx||last.vz)))return false;
 const jump=Math.abs(floorAt(next)-floorAt(peer))>3.9||(next.x-peer.x)**2+(next.z-peer.z)**2>(ms?8:3.25)**2;
 const elapsed=now-peer.at;
 peer.into=next;peer.at=now;peer.lead=0;
 if(jump){
   Object.assign(peer,pose(next));
   peer.from=next;return true;
 }
 peer.from=pose(peer);
 if(sample){
   const interval=last?(sample.at-last.at)*.001:elapsed;
   const starting=!last||(!last.vx&&!last.vz)||interval>1.7;
   const gap=Math.hypot(next.x-peer.x,next.z-peer.z);
   peer.dt=moving&&!starting?limit(interval,.11,1.04):limit(.08+gap*.05,.09,.19);
   // Stop following a predicted stride as soon as the endpoint is known.
   if(!moving&&!next.seat&&last&&(last.vx||last.vz))peer.dt=limit(.049+gap*.052,.062,.145);
   // A single velocity is unreliable at takeoff, around corners or on a
   // slow frame. Extend it only when actual travel agrees in both speed
   // and direction. Preserve the real pose for seats, maps and gestures.
   if(moving&&sample.lag<550){
     let {vx,vz}=sample;
     const speed=Math.hypot(vx,vz);
     const dx=next.x-previous.x,dz=next.z-previous.z,d=Math.hypot(dx,dz);
     const align=starting?0:(last.vx*vx+last.vz*vz)/(Math.hypot(last.vx,last.vz)*speed);
     // Server timestamps include variable write delays. The confirmation
     // after takeoff may be stamped less than one send period apart. Allow
     // 85 ms of skew, but cap its effect on predicted speed.
     const steady=!starting&&interval>=.085&&interval<=1.2&&sample.seq===last.seq+1&&
       dx*vx+dz*vz>.96*d*speed&&d>speed*Math.max(.085,interval*.67-.055)&&
       d<speed*(interval*1.45+.085)&&align>.85;
     if(steady){
       const duration=limit(interval,.82*d/speed,1.2*d/speed);
       vx=.25*vx+.75*dx/duration;vz=.25*vz+.75*dz/duration;
     }
     const pace=Math.hypot(vx,vz);
     const lead=steady?Math.min(.7,2.55/pace):Math.min(.22,.86/pace);
     // Test the whole ray once per packet. A sliding endpoint can put the
     // interpolated path straight through a post or a wall corner.
     const steps=Math.ceil(lead*pace/.12);
     let n=0;
     for(;n<steps;n++){
       const at=lead*(n+1)/steps;
       if(!canStand(next.x+vx*at,next.z+vz*at,radius-.001,false,stairLevel(next.x+vx*at,next.z+vz*at,next.level)))break;
     }
     peer.lead=lead*n/steps;peer.dx=vx*peer.lead;peer.dz=vz*peer.lead;
     // Short launch packets can already have a collision-checked lead.
     // Traverse the first few centimetres at the measured speed.
     if(starting&&peer.lead&&gap<.55)peer.dt=limit(gap/pace,.032,.098);
     else if(steady)peer.dt=limit(.63*gap/pace,.19,.51);
     else if(!starting)peer.dt=align<.55?
       limit(.08+gap*.06,.09,.21):limit(interval-lead,.11,1.04);
   }
 }else if(ms){
   const start=elapsed>ms*.0018||next.seat!==peer.seat;
   peer.dt=start?.19:limit(elapsed,.12,Math.min(1.18,ms*.0011));
 }else peer.dt=limit(elapsed,.087,.155);
 return true;
}

export function interpolate(p,t){
 const next=p.into,prev=p.from;
 if(next===prev)return false;
 const elapsed=t-p.at,k=limit(elapsed/p.dt,0,1);
 p.x=prev.x+(next.x-prev.x)*k;
 p.z=prev.z+(next.z-prev.z)*k;
 p.level=stairLevel(p.x,p.z,k===1?next.level:prev.level);
 const delta=next.yaw-prev.yaw;
 p.yaw=prev.yaw+Math.atan2(Math.sin(delta),Math.cos(delta))*k;
 p.pitch=prev.pitch+(next.pitch-prev.pitch)*k;
 const leap=next.lift-prev.lift;
 p.lift=prev.lift+leap*k+(Math.abs(leap)>.044?11*Math.min(.155,p.dt)**2*k*(1-k):0);
 p.crouch=prev.crouch+(next.crouch-prev.crouch)*k;
 if(k<1)return true;
 if(p.lead){
   const u=limit((elapsed-p.dt)/p.lead,0,1);
   p.x+=p.dx*u;p.z+=p.dz*u;p.level=stairLevel(p.x,p.z,next.level);
   if(u<1)return true;
 }
 p.from=next;
 return false;
}
