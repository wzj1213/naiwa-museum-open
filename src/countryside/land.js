// Metres in the open landscape. Northing v = 0 is the outer face of
// the front parapet. v increases northwards, Three's z axis points south.
export const {sin,cos,abs,min,max,sqrt,exp,floor,pow,PI}=Math;
export const tau=2*PI,waterLevel=-55.2;
export const mix=(a,b,f)=>a+(b-a)*f;
export const sat=x=>min(1,max(0,x));
export function smooth(a,b,x){
 const t=sat((x-a)/(b-a));return t*t*(3-2*t);
}
export const rand=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const random=rand(3872472);
const table=Float32Array.from({length:256*256},()=>random()*2-1);
export function noise(x,z){
 const i=floor(x),j=floor(z);
 let u=x-i,v=z-j;
 u*=u*(3-2*u);v*=v*(3-2*v);
 const a=i&255,b=(i+1)&255,c=(j&255)*256,d=((j+1)&255)*256;
 return mix(mix(table[a+c],table[b+c],u),mix(table[a+d],table[b+d],u),v);
}
function hills(x,z){
 let value=0,amplitude=.514;
 for(let j=0;j<6;j++){
   value+=amplitude*noise(x,z);
   const a=1.688*x+1.263*z;
   z=1.688*z-1.263*x;x=a;amplitude*=.534;
 }
 return value;
}
export const riverX=.57,riverV=Math.sqrt(1-riverX**2);
export const meander=s=>-155+52*sin((s-70)/43)-22*sin(s/85);
export const riverHalf=s=>15.6+3.16*sin(s*.031)+2.54*sin(s*.012+1.7);
export function riverDistance(x,v){
 const s=riverX*x+riverV*v;
 const slope=52/43*cos((s-70)/43)-22/85*cos(s/85);
 return abs(riverV*x-riverX*v-meander(s))/sqrt(1+slope*slope)-riverHalf(s);
}
export function byRiver(s,offset=0){
 const r=meander(s)+offset;
 return [s*riverX+riverV*r,s*riverV-riverX*r];
}
export const reach=(x,v)=>sqrt(max(abs(x)-29,0)**2+max(0,v,-v-60)**2);
const bell=t=>exp(-t*t);
export function ground(x,v){
 const d=reach(x,v);
 if(d<6.4)return -6.28;
 const r=sqrt(x*x+v*v);
 const u=x*.014+.337,w=v*.014-2.78;
 const local=hills(u,w);
 const folds=sin(x*.049+.75*sin(.045*v))+sin(v*.082-.027*x);
 const farm=(10*local+1.5*folds)*smooth(6.4,72,d);
 let y=-6.28-48.6*(1-exp(-.0146*(d-6.4)))+farm;
 y+=8.5*bell((x+81)/75)*bell((v-81)/52)+12*bell((x-151)/70)*bell((v-113)/88);
 if(r>333){
   const a=Math.atan2(v,x);
   // Low-pass orographic relief on the back ranges. Small roughness is
   // on the wooded hillsides, not on the outline of the skyline.
   const u=x*.0037+.477,w=v*.0037+2.03;
   const f=.68*noise(u,w)+.22*noise(1.81*u-w,1.81*w+u)+.10*noise(4.6*w,4.6*u);
   const range=r+27*sin(5*a+1.8)+48*noise(x*.0023,v*.0023);
   const chain=(62+18*sin(a*7+1)+26*f)*bell((range-610)/132)
     +(112+32*sin(a*9)+58*f)*bell((range-1030)/175)
     +(178+43*sin(a*9-1)+92*f)*bell((range-1640)/236);
   const rolling=smooth(333,575,r);
   y=mix(y,-55+chain+19*f+13*local*(1-smooth(408,934,r)),rolling);
 }
 // A raised, gently graded foundation for the old town.
 const dx=x-112,dv=v-296;
 const town=(dx*dx*.74+dv*dv);
 if(town<17640)y=mix(y,-39.35-.00059*town+local*.81,1-smooth(45,132,sqrt(town)));
 if(r<725){
   const bank=riverDistance(x,v);
   const bankNoise=noise(x*.114,v*.114)*.66;
   const ledge=waterLevel+.91+bankNoise+sat(bank*.038)*1.86;
   const grade=mix(waterLevel-4.6,ledge,smooth(-6,2.4,bank+bankNoise));
   y=mix(mix(grade,max(y,ledge),smooth(2,33,bank)),y,smooth(509,725,r));
 }
 return y;
}
export function terrainPoint(i,n){
 const k=i/n;
 if(k<.28)return 150*k;
 if(k<.58)return 42+559*(k-.28);
 if(k<.78)return 209.7+1115*(k-.58);
 return 432.7+1760*((k-.78)/.22)**1.43;
}
import {slope} from '../skylight.js';
export const sunX=-slope,sunV=slope;
export const coord=(x,y,v)=>[x,y,-30-v];
