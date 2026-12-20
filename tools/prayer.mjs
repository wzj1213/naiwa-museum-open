// Offline sculpt for one side of the praying hands. A non-uniform surface
// net spends its vertices on the knuckles, leaving the elbow quite light.
import {writeFileSync} from 'node:fs';
import {smin,oval,ribbon,spacing,surfaceNet} from './surface-net.mjs';
const {abs,min,max}=Math;
const clamp=v=>max(0,min(1,v));
const arm=ribbon([
 [.715,2.339,.245,.322],[.974,2.29,.632,.367],[1.174,2.064,.943,.343],[1.239,1.87,1.13,.332],
 [1.157,1.788,1.276,.335],[.964,1.808,1.409,.327],[.744,1.89,1.481,.303],[.515,1.991,1.529,.257],
 [.324,2.075,1.556,.206],[.189,2.209,1.577,.174]
],32);
const palm=oval(.132,2.385,1.578,.152,.303,.222,.23);
const thenar=oval(.106,2.351,1.683,.103,.182,.131,.21);
const thumb=ribbon([[.085,2.285,1.701,.098],[.128,2.362,1.753,.091],
  [.16,2.429,1.790,.083],[.142,2.507,1.824,.072],[.102,2.569,1.837,.057]],10);
const digits=[.423,.479,.423,.307].map((len,i)=>{
 const z=1.418+.109*i;
 const y=2.523-.013*abs(1-i);
 const r=[.056,.0583,.055,.051][i];
 const x=r+.003+.002*i;
 const curl=(i-1.43)*.013;
 return ribbon([
    [.126,y-.057,z,.078],[.110,y+.027,z+curl*.21,r*1.18],
    [.086,y+len*.39,z+curl*.46,r*.96],
    [.074,y+len*.50,z+curl*.56,r*1.04],
    [.064,y+len*.68,z+curl*.77,r*.939],
    [x+.003,y+len*.8,z+curl*.9,r*.96],[x,y+len,z+curl,r*.875]
 ],15);
});
function field(x,y,z){
 if(x<-.03||y>3.085||z>1.968||x>1.619)return .1;
 if(y>2.803&&(x>.29||z<1.21))return .1;
 if(x<.53&&z<1.06&&y>2.785)return .1;
 let d=x<.52&&y>2.583?.27:arm(x,y,z);
 if(x<.58&&y>1.87&&z>1.14){
   d=smin(d,palm(x,y,z),.081);
   d=smin(d,thenar(x,y,z),.058);
   if(z>1.407)d=smin(d,thumb(x,y,z),.044);
   if(y>2.30){
     let f=1;
     for(const digit of digits)f=smin(f,digit(x,y,z),.010+.024*clamp((2.669-y)/.13));
     d=smin(d,f,.046);
   }
 }
 // Flatten the small plane of contact between the two palms.
 return -smin(-d,x-.0005,.017);
}
const X=spacing(-.08,[.352,.0091],[.528,.013],[1.76,.023]);
const Y=spacing(1.27,[2.14,.021],[2.63,.0128],[3.165,.0086]);
const Z=spacing(-.19,[1.22,.023],[1.983,.0085]);
const {pos,indices}=surfaceNet(field,X,Y,Z);
if(pos.count>65534)throw Error('Split or simplify the surface');
const xyz=Uint16Array.from(pos.array,v=>Math.round((v+.5)*16384));
const header=new Uint32Array([pos.count,indices.length]);
writeFileSync(new URL('../assets/model/prayer.bin',import.meta.url),Buffer.concat([header,xyz,new Uint16Array(indices)].map(t=>Buffer.from(t.buffer))));
console.log('Sculpted arm',pos.count,'vertices',indices.length/3,'triangles');
