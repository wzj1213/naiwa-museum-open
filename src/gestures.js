import {SIGN_TIME,LAUGH_TIME} from './protocol.js';

// Peaks measured from the 3.70 s recording in assets/audio. Peers need
// only the existing action ID and timestamp, including on a late join.
export const chuckles=[.31,.54,.73,.93,1.16,1.37,1.57,1.78,1.97,2.16,2.36,2.55,2.76,2.97,3.18,3.38,3.58];
function ease(x,a,b){
 const k=Math.min(1,Math.max(0,(x-a)/(b-a)));
 return k*k*(3-2*k);
}
export const signTime=t=>ease(t,.035,.544)*(1-ease(t,SIGN_TIME/1000-.55,SIGN_TIME/1000-.035));
export const laughTime=t=>ease(t,.04,.306)*(1-ease(t,LAUGH_TIME/1000-.43,LAUGH_TIME/1000-.04));
export function laughBeat(t){
 for(const at of chuckles){
   const x=t-at;
   if(x<-.078)break;
   if(x<.111)return ease(x,-.078,-.008)*(1-ease(x,.008,.111));
 }
 return 0;
}
