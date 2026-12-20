// Build the webbed toes and fingers once. In-game only the resulting
// closed, reduced meshes are read, with no voxel field or WebAssembly.
import {writeFileSync} from 'node:fs';
import {fingers,thumb,centre} from '../src/fingers.js';
import {MeshoptSimplifier as reduce} from 'meshoptimizer/simplifier';
import {smin,oval,ribbon,spacing,surfaceNet} from './surface-net.mjs';

const net=(f,x,y,z,step)=>surfaceNet(f,...[x,y,z].map(([a,b])=>spacing(a,[b,step])));
// The palm is continuous across the webs, wrist, thenar eminence and
// knuckles. Taper each phalanx independently. A rounded terminal pad
// catches light on both sides without giving the frog human nails.
const palm=oval(.0015,.052,-.001,.071,.067,.0315);
const wrist=oval(0,-.001,0,.042,.040,.036);
const thenar=oval(-.033,.043,.019,.033,.045,.023,-.28);
const edge=oval(.036,.043,.014,.029,.049,.018,.38);
const ball=oval(-.05,.035,.013,.031,.034,.023,-.25);
const thumbShape=ribbon(thumb.map((q,i)=>[...q,[.026,.0206,.0179,.0158][i]]),16);
const thumbPad=oval(-.11,.094,.071,.0165,.0198,.0142,.39);
const digits=fingers.map(([x,y,h,s,r],i)=>{
 const sections=[[-.29,1.31],[-.08,1.18],[0,1.12],[.124,1.009],[.294,.91],[.413,.995],
    [.471,.977],[.61,.844],[.698,.835],[.745,.889],[.833,.77],[.949,.789],[1,.751]];
 const spine=ribbon(sections.map(([t,k])=>[...centre(i,t),r*k]),36);
 const pad=oval(x+s*h*.973,y+.974*h,.0062,r*.881,r*1.063,r*.737,-s);
 const root=oval(x,y-.009,-.017,r*.967,.024,.0141,-s);
 const tendon=ribbon([[x*.43,.003,-.026,.004],[x*.81,y*.57,-.029,.005],[x,y-.012,-.023,.0072]],10);
 return (a,b,c)=>{
   let d=spine(a,b,c);
   if(b>y+.68*h)d=smin(d,pad(a,b,c),.0056);
   if(b<y+.25*h){
     d=smin(d,root(a,b,c),.008);
     d=smin(d,tendon(a,b,c),.009);
   }
   return d;
 };
});
const hand=net((x,y,z)=>{
 let d=smin(palm(x,y,z),wrist(x,y,z),.018);
 if(y<.107){
   d=smin(d,thenar(x,y,z),.011);
   d=smin(d,edge(x,y,z),.011);
   d=smin(d,ball(x,y,z),.013);
 }
 if(x<-.029&&y<.135){
   d=smin(d,thumbShape(x,y,z),.013);
   d=smin(d,thumbPad(x,y,z),.008);
 }
 if(y>-.009&&Math.abs(x)<.116){
   for(let i=0;i<4;i++){
     const [cx,cy,h,s]=fingers[i];
     if(y>cy+h+.026||Math.abs(x-cx-s*Math.max(0,y-cy))>.059)continue;
     d=smin(d,digits[i](x,y,z),.002+Math.min(.024,Math.max(0,.106-y)*.62));
   }
 }
 // The clefts end with rounded webs below the moving knuckles.
 for(let i=0;i<3;i++){
   const [a,b]=[fingers[i],fingers[i+1]];
   const start=[.103,.096,.089][i];
   if(y<start-.012||y>start+.067)continue;
   const mid=(a[0]+a[3]*(y-a[1])+b[0]+b[3]*(y-b[1]))*.5;
   const gap=Math.hypot(x-mid,Math.min(0,y-start))-.00268;
   d=-smin(-d,gap,.004);
 }
 return d;
},[-.153,.113],[-.062,.253],[-.067,.103],.00215);

const arch=oval(0,.001,.018,.101,.076,.139);
const heel=oval(0,.039,-.012,.086,.098,.083);
const toes=[-1,0,1].map(i=>ribbon([[.052*i,-.021,.068,.043],[i*.069,-.028,.123,.036],
    [i*.081,-.023,.162-.026*Math.abs(i),.0365]],6));
// The calf, knee, web and heel share one closed skin. The bind axis
// runs upwards from the ankle and is resampled along the bent leg.
const shin=ribbon([[0,.052,0,.08],[0,.142,0,.093],[0,.261,0,.124],[0,.34,0,.128],[0,.461,0,.096]],14);
const foot=net((x,y,z)=>{
 let d=smin(arch(x,y,z),heel(x,y,z),.034);
 for(const toe of toes)d=smin(d,toe(x,y,z),.032);
 return -smin(-smin(d,shin(x,y,z),.035),y+.069,.019);
},[-.145,.145],[-.097,.58],[-.153,.223],.0055);

await reduce.ready;
function bake({pos,indices},count,refit){
 let tris,points=pos.array;
 if(refit){
   // Refit rounded pads and keep the few triangles across a bent
   // knuckle well spaced at the two smallest crowd resolutions.
   const data=new Uint32Array(indices);
   points=points.slice();
   const [length]=reduce.simplifyWithUpdate(data,points,3,new Float32Array(0),0,[],null,count*3,.12,[refit]);
   tris=data.subarray(0,length);
 }else{
   [tris]=reduce.simplify(new Uint32Array(indices),points,3,count*3,.12,['Regularize']);
 }
 const [remap,n]=reduce.compactMesh(tris);
 const data=new Uint16Array(2+3*n+tris.length);
 data[0]=n;data[1]=tris.length;
 for(let i=0;i<pos.count;i++)if(remap[i]<n){
   for(let k=0;k<3;k++)data[2+remap[i]*3+k]=Math.round(points[3*i+k]*80000+15000);
 }
 data.set(tris,2+n*3);
 return Buffer.from(data.buffer).toString('base64');
}
const payload={
 hand:[bake(hand,1576),bake(hand,472,'Regularize'),bake(hand,194,'Regularize')],
 foot:[1816,640,244].map(v=>bake(foot,v)),
 detail:[bake(hand,6570,'RegularizeLight')]
};
writeFileSync(new URL('../src/paws.json',import.meta.url),JSON.stringify(payload)+'\n');
