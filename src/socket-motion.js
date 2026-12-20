import {packPose,POSE,SYNC_MS} from './protocol.js';

const fields=['x','z','level','yaw','pitch','seat','lift','crouched'];
// Start a stride on the first changed render after a pause. During motion
// keep one timer for the newest pose. The trailing send also runs when a
// reduced-motion browser stops rendering immediately after a key release.
export function socketMotion(pos,transmit,{
 now=()=>performance.now(),later=setTimeout,cancel=clearTimeout,hidden=()=>document.hidden
}={}){
 let at=-Infinity,timer=null,previous=null;
 const observed={};
 function clear(){
   if(timer!==null)cancel(timer);
   timer=null;
 }
 function schedule(ms){
   if(timer===null)timer=later(()=>{
     timer=null;
     if(!hidden())sample();
   },Math.ceil(ms));
 }
 function remember(){
   for(const field of fields)observed[field]=pos[field];
 }
 function send(action=0,force=false,recipient=0){
   const data=new Uint8Array(packPose(pos,action,recipient));
   if(!force&&!action&&previous&&data.every((v,i)=>v===previous[i])){
     remember();return true;
   }
   if(!transmit(data)){
     // Never replay a gesture after congestion. Only retry the position.
     clear();at=now();schedule(SYNC_MS);return false;
   }
   clear();at=now();remember();
   previous=action?data.slice(0,POSE):data;
   if(action)previous[6]=0;
   return true;
 }
 function sample(){
   if(timer!==null)return;
   if(previous){
     let changed=false;
     for(const field of fields)if(observed[field]!==pos[field]){changed=true;break}
     if(!changed)return;
   }
   const remaining=at+SYNC_MS-now();
   if(remaining>0)schedule(remaining);
   else send();
 }
 return {send,sample,clear};
}
