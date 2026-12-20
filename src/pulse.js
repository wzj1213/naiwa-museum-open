import {VERSION,wireX,packPose} from './protocol.js';

function sessionKey(){
 const bytes=crypto.getRandomValues(new Uint8Array(24));
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}

// HTTP-only hosts have no persistent process or socket. Each tab keeps
// at most one request in flight. Retry with exactly the same sequence and
// pose, so a response lost after commit cannot turn into a second bow.
export function pulse({pos,party,lite,receive,fail}){
 const session=sessionKey();
 const url=new URL('./api/sync',location.href);
 const post=(body,options)=>fetch(url,{
   method:'POST',mode:'same-origin',redirect:'error',cache:'no-store',credentials:'same-origin',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(body),...options
 });
 let seq=0,stopped=false,timer,controller,next=null,lastStart=0;
 let previous=null,resting=0,joined=false,seat=pos.seat;
 let known;
 function schedule(ms){
   clearTimeout(timer);
   if(!stopped)timer=setTimeout(poll,Math.max(0,ms));
 }
 function send(action=0,recipient=0){
   if(stopped)return false;
   // Keep the position at which a gesture happened even if the visitor
   // moves while another request is being processed.
   if(action||!next?.pose[6])next={pose:new Uint8Array(packPose(pos,action)),recipient};
   if(!controller)schedule(150-(performance.now()-lastStart));
   return true;
 }
 async function poll(){
   if(stopped||controller)return;
   controller=new AbortController();
   const pose=next?.pose||new Uint8Array(packPose(pos)),recipient=next?.recipient;
   seat=pos.seat;
   next=null;
   const body={v:VERSION,session,seq:++seq,party,lite,pose:Array.from(pose)};
   // Acknowledge only a score table we actually received. A lost response
   // retries the same body and can never acknowledge unseen prayers.
   if(known>0&&seq%64!==1)body.known=known;
   if(recipient)body.recipient=recipient;
   lastStart=performance.now();
   const timeout=setTimeout(()=>controller?.abort(),6500);
   let result;
   try{
     for(let attempt=0;attempt<2;attempt++){
       try{
         const response=await post(body,{signal:controller.signal});
         if(stopped)return;
         if([403,404,405,501].includes(response.status)||
            (response.ok&&!response.headers.get('content-type')?.includes('application/json')))return fail('unavailable');
         if(response.status===409)return fail('stale');
         if(response.status===429)return fail('full');
         result=await response.json();
         if(stopped)return;
         if(result.reason==='setup')return fail('unavailable');
         if(!attempt&&response.status>=500)continue;
         if(!response.ok||result.v!==VERSION||!result.id)return fail('retry');
         break;
       }catch{
         if(stopped)return;
         if(attempt||controller.signal.aborted)return fail('retry');
       }
     }
   }finally{clearTimeout(timeout);controller=null}
   if(stopped)return;
   const interval=result.interval;
   joined=true;receive(result,interval);
   if(result.scores?.length||!body.known)known=result.scores?.reduce((sum,row)=>sum+row[1],0);
   const changed=!previous||pose.some((b,i)=>b!==previous[i]);
   resting=changed?0:resting+1;previous=pose;
   // Idle users still hear the four-second chorus. Jitter avoids a burst
   // every second when the museum link is opened by a large audience.
   const idle=result.peers.length?1550:2500;
   const wait=document.hidden?6000:resting>2?Math.max(idle,interval):interval;
   const delay=next?150:wait*(.92+Math.random()*.16);
   schedule(Math.max(next?0:120,delay-(performance.now()-lastStart)));
 }
 // A chair change is time-sensitive. Walk updates remain capped even
 // when the browser renders hundreds of frames in between polls.
 const watch=setInterval(()=>{
   if(stopped||document.hidden||!joined)return;
   if(pos.seat!==seat){
     seat=pos.seat;send();
   }else if(resting>2&&previous&&!controller){
     const last=new DataView(previous.buffer);
     if(wireX(pos)!==last.getInt16(0,true)||Math.round(pos.z*100)!==last.getInt16(2,true)){
       resting=0;send();
     }
   }
 },125);
 function close(){
   if(stopped)return;
   stopped=true;clearInterval(watch);clearTimeout(timer);controller?.abort();
   if(joined)post({v:VERSION,session,leave:true},{keepalive:true}).catch(()=>{});
 }
 schedule(0);
 return {send,close};
}
