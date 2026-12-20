// One public time line. The clock is phase-locked to epoch time rather than
// to the start of a session, frame rate or the visitor's local time zone.
export const DAY_MS=12*60*1000;
export const TIME_RATE=86400000/DAY_MS;
export const DAWN=5,DUSK=20;
const HOUR=DAY_MS/24,CHIME=6*HOUR;
const pad=n=>String(n).padStart(2,'0');
const bells=['子夜钟','晨钟','正午钟','晚钟'];
function ramp(x,a,b){
 const u=Math.min(1,Math.max(0,(x-a)/(b-a)));
 return u*u*(3-2*u);
}
export function museumHour(when){
 const cycle=Math.floor(when/DAY_MS);
 const elapsed=when-cycle*DAY_MS,hour=elapsed/HOUR;
 const night=1-ramp(hour,4.5,7.5)+ramp(hour,17,20);
 const minutes=Math.floor(elapsed*1440/DAY_MS);
 const strike=Math.floor(when/CHIME),index=Math.floor(hour/6);
 const nocturne=hour<DAWN||hour>=DUSK;
 const boundary=nocturne?DAWN:DUSK;
 const until=(boundary+(hour>=DUSK?24:0))*HOUR-elapsed;
 return {cycle,hour,minutes,night,nocturne,glow:night*(1-night)*4,
   phase:nocturne?'月夜':hour<7.5?'晨曦':hour<17?'日照':'暮光',
   label:pad(Math.floor(minutes/60))+':'+pad(minutes%60),
   changeAt:pad(boundary)+':00',changeIn:Math.ceil(until/1000),
   strike,bell:bells[index],next:bells[(index+1)%4],chimeAt:pad((index+1)*6%24)+':00',
   remaining:Math.ceil(((strike+1)*CHIME-when)/1000)};
}
export function countdown(seconds){
 return Math.floor(seconds/60)+' 分 '+pad(seconds%60)+' 秒';
}
export function sharedClock(local=Date.now,tick=()=>performance.now()){
 let anchor=local(),at=tick(),locked=false,last=anchor,high=Math.floor(anchor/CHIME),lastHour=Math.floor(anchor/HOUR);
 function sync(stamp){
   if(!Number.isSafeInteger(stamp)||stamp<1e12||stamp>9e12)return false;
   const t=tick();
   if(locked&&Math.abs(anchor+t-at-stamp)<1500)return false;
   anchor=stamp;at=t;locked=true;
   // A correction of the time base isn't itself a bell.
   last=stamp;high=Math.floor(stamp/CHIME);lastHour=Math.floor(stamp/HOUR);
   return true;
 }
 const now=()=>locked?anchor+(tick()-at):local();
 function sample(){
   const ms=now();
   const info=museumHour(ms);
   info.ring=info.strike>high&&ms-last<2500&&ms-info.strike*CHIME<2500;
   const hour=Math.floor(ms/HOUR);
   info.organ=hour>lastHour&&ms-last<2200&&ms-hour*HOUR<2200;
   lastHour=Math.max(hour,lastHour);
   high=Math.max(info.strike,high);last=ms;
   return info;
 }
 return {sync,sample,get hour(){return now()%DAY_MS/HOUR}};
}
