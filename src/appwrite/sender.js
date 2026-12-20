import {actionTime,isBow,HOMAGE,RETURN_MS} from '../protocol.js';
import {record} from './nearby.js';

// Sample locally, but keep only the latest pose. A brief burst
// on a stop or a turn can use saved credit. A fresh backlog cannot form.
export function sender(key,tag,pos,start,random=Math.random){
 let seq=0,last=null,lastAt=-Infinity,heartbeat=0,queued=null,playing=null;
 let x=pos.x,z=pos.z,sampled=start,vx=0,vz=0,creditAt=start,credit=1;
 const cooldown=visitors=>visitors>60?1000:visitors>30?820:visitors>20?620:520;
 function queue(action,now,recipient=0){
   // Preserve the point where a gesture began even while a write is pending.
   if(action&&(!queued||!isBow(queued.action)))queued={action,recipient,at:now,pos:{...pos}};
 }
 function sample(now){
   const dt=now-sampled;
   if(dt<32)return;
   const dx=(pos.x-x)*100000/dt,dz=(pos.z-z)*100000/dt;
   const speed=Math.hypot(dx,dz),previous=Math.hypot(vx,vz);
   // Low-FPS frames can straddle a network tick. Average in the travel
   // direction only, so a reversal or brake never inherits old momentum.
   if(!pos.seat&&dt<96&&!speed&&previous>150)return;
   const blend=dt<200&&dx*vx+dz*vz>.94*previous*speed&&speed>previous*.52?.58:0;
   vx=Math.round(vx*blend+dx*(1-blend));vz=Math.round(vz*blend+dz*(1-blend));
   if(dt>500||pos.seat||speed<16||speed>1400||vx*vx+vz*vz>900**2)vx=vz=0;
   x=pos.x;z=pos.z;sampled=now;
 }
 // A timer can sample between two low-FPS frames. Only a fresh rendered
 // pose can confirm a launch or brake before the regular sampler fires.
 // Keep steady travel, turns and the write budget on their original clock.
 let fx=pos.x,fz=pos.z,frameAt=start;
 function frame(at){
   const dt=at-frameAt;
   if(dt<12)return false;
   const dx=(pos.x-fx)*100000/dt,dz=(pos.z-fz)*100000/dt;
   fx=pos.x;fz=pos.z;frameAt=at;
   if(!last)return false;
   const seat=pos.seat||0,pace=dx*dx+dz*dz;
   if(!last.moving){
     if(seat!==last.seat)return true;
     if(seat||dt>110||pace<50**2||pace>900**2||(pos.x-last.x)**2+(pos.z-last.z)**2<.045**2)return false;
     vx=Math.round(dx);vz=Math.round(dz);
   }else{
     if(!seat&&pace>11**2)return false;
     vx=vz=0;
   }
   x=pos.x;z=pos.z;sampled=at;
   return true;
 }
 function take(now,visitors=1,limited=false){
   sample(now);
   const elapsed=now-lastAt,rate=limited?1000:cooldown(visitors);
   credit=Math.min(2,credit+Math.max(0,now-creditAt)/rate);creditAt=now;
   if(queued&&now-queued.at>=actionTime(queued.action))queued=null;
   const seat=pos.seat||0;
   const moving=!!(vx||vz);
   const brake=last?.moving&&!moving;
   const corner=last?.moving&&moving&&
     vx*last.vx+vz*last.vz<.55*Math.hypot(vx,vz)*Math.hypot(last.vx,last.vz);
   const seatChange=last&&seat!==last.seat;
   const priority=queued||brake||seatChange||corner;
   // Let a very short first stride resolve before recording its velocity.
   // Use saved idle credit to confirm a sustained takeoff on the next ACK.
   const launch=last&&!last.moving&&moving;
   if(launch&&!priority&&Math.hypot(pos.x-last.x,pos.z-last.z)<.04&&now<heartbeat)return null;
   const confirm=!limited&&last?.launch&&moving&&credit>=1.1&&now-sampled<32;
   const edge=!last||priority||confirm||moving!==last.moving||
     Math.hypot(vx-last.vx,vz-last.vz)>180||!!pos.crouched!==last.crouched;
   const travel=!last||Math.abs(pos.x-last.x)+Math.abs(pos.z-last.z)>.025;
   const turn=!last||Math.abs(Math.sin((pos.yaw-last.yaw)/2))>.035||Math.abs(pos.pitch-last.pitch)>.055;
   const lifted=!last||Math.abs((pos.lift||0)-last.lift)>.045;
   const due=elapsed>=(moving?rate+120:rate)&&(travel||turn||lifted||moving);
   if(!queued&&!edge&&!due&&now<heartbeat)return null;
   // An input release can span two samples. Don't use a write for an
   // intermediate braking velocity just before the final stationary pose.
   if(!priority&&last?.moving&&moving&&elapsed<rate+240&&
     vx*vx+vz*vz<.42*(last.vx*last.vx+last.vz*last.vz))return null;
   // Pay back urgent packets on the next ordinary movement update.
   if(credit<(priority?.25:1)||elapsed<180)return null;
   credit--;seq++;lastAt=now;heartbeat=now+11000+random()*2000;
   const point=queued?.pos||pos;
   const dx=queued||seat?0:vx,dz=queued||seat?0:vz;
   if(queued){playing={...queued,id:seq};queued=null}
   if(playing&&now-playing.at>=(playing.action===HOMAGE?RETURN_MS:actionTime(playing.action)))playing=null;
   last={x:point.x,z:point.z,yaw:point.yaw,pitch:point.pitch,seat:point.seat||0,
     lift:point.lift||0,crouched:!!point.crouched,launch:!!(launch&&(dx||dz)),moving:!!(dx||dz),vx:dx,vz:dz};
   return record(key,tag,seq,point,dx,dz,playing?.action,playing?.id,playing?Math.round(now-playing.at):0,playing?.recipient);
 }
 // Re-send the latest state after backoff, even when the lost packet was
 // a final stop. Never replay a long list of old positions.
 return {queue,take,sample,frame,get moving(){return !!(vx||vz)},invalidate(){last=null}};
}
