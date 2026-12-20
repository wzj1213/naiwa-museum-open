// Opt-in, local-only counters. Do not retain URLs, document bodies, user
// identifiers, coordinates, project keys or exception messages.
export function syncStats(clock=()=>performance.now()){
 const log=[];
 let subscribed=0,lastError=0,slowUntil=0;
 function note(type,value=0){
   if(type==='subscriptions'){subscribed=value;return}
   if(type==='slow'){slowUntil=clock()+value;return}
   if(type==='failure')lastError=Number.isInteger(value)?value:-1;
   log.push({type,value,at:clock()});
   if(log.length>2048)log.splice(0,512);
 }
 function read(){
   const start=clock()-30000;
   while(log.length&&log[0].at<start)log.shift();
   let reads=0,received=0,limited=0,recovered=0;
   const ack=[];
   for(const event of log){
     if(event.type==='write')ack.push(event.value);
     if(event.type==='list')reads++;
     if(event.type==='receive')received++;
     if(event.type==='recovered')recovered++;
     if(event.type==='failure'&&event.value===429)limited++;
   }
   ack.sort((a,b)=>a-b);
   const p95=ack.length?Math.round(ack[Math.ceil(.95*ack.length)-1]):null;
   const slowSeconds=Math.max(0,Math.ceil((slowUntil-clock())/1000));
   return {writes:ack.length,p95,reads,received,recovered,subscribed,limited,lastError,slowSeconds};
 }
 return {note,read};
}
