import * as T from 'three';
import {weights} from './fingers.js';
import digits from './paws.json' with {type:'json'};

// The complete character, including its clothing and eyes, is one indexed
// surface batch. All visitors share these three immutable resolutions.
const {PI,sin,cos,abs,sqrt,min,max,exp,pow}=Math,TAU=PI*2;
const ease=T.MathUtils.smoothstep;
const cache=[],paints=new Map();
export const HIP=0,CHEST=1,HEAD=2,HALO=3,CAPE=4;
export const limb=i=>5+15*i;
// Both hands mirror one local set of fifteen phalangeal transforms.
export const DIGITS=limb(2),JOINTS=DIGITS+15;
const SKIN=0,BODY=1,CLOTH=2,LINEN=3,GOLD=4,PEARL=5,LIGHT=6,EYE=7,LIP=8,JEWEL=9,FEATHER=10,EMBROIDERY=11,CUFF=14;
const butter=0xffcf52,ivory=0xfff4da,foil=0xfed487,white=0xffffff;

// Decode the small sculpt library on first use. Left/right and the
// first-person camera reuse the same quantised mesh and skin weights.
const decoded=new Map();
function sculpt(name,level){
 const key=name+level;
 if(decoded.has(key))return decoded.get(key);
 const code=digits[name][level];
 let data;
 if(Uint8Array.fromBase64)data=Uint8Array.fromBase64(code);
 else{
   const s=atob(code);
   data=new Uint8Array(s.length);
   for(let i=0;i<s.length;i++)data[i]=s.charCodeAt(i);
 }
 const raw=new Uint16Array(data.buffer);
 const skin=name==='foot'?null:new Float32Array(raw[0]*4);
 if(skin)for(let k=0;k<raw[0];k++){
   const i=2+k*3;
   const {finger,j,w,u,t}=weights((raw[i]-15000)/80000,(raw[i+1]-15000)/80000,(raw[i+2]-15000)/80000);
   skin[k*4]=DIGITS+3*finger+j;skin[k*4+1]=w;skin[k*4+2]=u;skin[k*4+3]=t;
 }
 const result={raw,skin};decoded.set(key,result);
 return result;
}

function batch(level){
 const points=[],shade=[],joints=[],finish=[],indices=[],sections=[];
 function put(x,y,z,type,color,ao,u,v,bone,to=bone,mix=0,onSection=false){
   if(onSection)sections.push(points.length+1);
   let tint=paints.get(color);
   if(!tint){tint=new T.Color(color);paints.set(color,tint)}
   points.push(x,y,z);
   shade.push(tint.r*ao,tint.g*ao,tint.b*ao);
   joints.push(bone,to,mix);
   finish.push(u,v,type);
 }
 function grid(w,h,fn,closed=false,flip=false){
   const at=points.length/3,n=closed?w:w+1;
   for(let j=0;j<=h;j++)for(let i=0;i<n;i++){
     fn(i/w,j/h,i,j);
     if(i===w||j===h)continue;
     const a=at+j*n+i,b=at+j*n+(i+1)%n;
     if(flip)indices.push(a,a+n,b,b,a+n,b+n);
     else indices.push(a,b,a+n,b,b+n,a+n);
   }
 }
 function oval(bone,type,tint,x,y,z,w,h,d,wires=12){
   const m=max(6,Math.round(wires/(1+level*.44)));
   grid(m,max(4,m>>1),(u,v)=>{
     const a=u*TAU,b=(v-.5)*PI,k=cos(b);
     put(x+w*sin(a)*k,y+h*sin(b),z+d*cos(a)*k,type,tint,1,u,v,bone);
   },true);
 }
 // Fingers and toes are signed-distance sculpts, with continuous webs,
 // separate fingertips and a flattened sole. Mirror the winding too.
 function extremity(name,bone,s){
   const {raw,skin}=sculpt(name,level);
   const base=points.length/3,count=raw[0],start=2+count*3;
   const foot=name==='foot';
   for(let i=2,h=0;i<start;i+=3,h+=4){
     const x=(raw[i]-15e3)*.0000125*s,y=(raw[i+1]-15e3)*.0000125,z=(raw[i+2]-15e3)*.0000125;
     const light=foot?.79+.21*ease(y,-.063,.003)-.187*ease(y,.33,.475):.78+.22*ease(y,0,.083);
     if(!foot){
       put(x,y,z,s>0?12:13,butter,light,skin[h+2],skin[h+3],bone,skin[h],skin[h+1]);
       continue;
     }
     const t=min(5,max(0,(y-.057)*5/.445));
     const k=min(4,Math.floor(t));
     put(x,y,z,SKIN,butter,light,x,y,bone+k,bone+k+1,t-k);
   }
   for(let j=start;j<raw.length;j+=3)indices.push(base+raw[j],base+raw[j+(s<0?2:1)],base+raw[j+(s<0?1:2)]);
 }
 function geometry(){
   const g=new T.BufferGeometry();
   for(const [key,data] of [['position',points],['color',shade],['joint',joints],['finish',finish]])
     g.setAttribute(key,new T.Float32BufferAttribute(data,3));
   g.setIndex(indices);g.computeVertexNormals();
   // A swept limb needs its longitudinal slope for the normal, but
   // animated centres come from joints rather than a static Y axis.
   for(const k of sections)g.attributes.position.array[k]=0;
   // The bind coordinates of the extremities are local to the wrists
   // and ankles. Use the full motion envelope for frustum tests.
   g.boundingSphere=new T.Sphere(new T.Vector3(0,.94,.086),1.26);
   return g;
 }
 return {level,put,grid,oval,extremity,geometry,indices};
}

// One outline from the underside to the crown. Non-uniform row spacing
// preserves the chin and brow at the middle and far resolutions.
const outline=[
 [.218,.001,.001,-.015],[.224,.132,.109,-.014],[.253,.231,.213,-.007],
 [.32,.307,.284,0],[.451,.358,.346,.008],[.568,.358,.354,.011],
 [.708,.337,.316,.013],[.836,.306,.28,.018],[.947,.298,.272,.029],
 [1.036,.306,.28,.047],[1.107,.308,.283,.058],[1.197,.292,.267,.058],
 [1.282,.245,.227,.05],[1.348,.17,.159,.047],[1.391,.091,.086,.046],[1.407,.001,.001,.046]
];
function profile(t){
 const i=min(14,Math.floor(t)),s=t-i;
 const a=outline[max(0,i-1)],b=outline[i],c=outline[i+1],d=outline[min(i+2,15)];
 function at(k){
   const m=(c[k]-a[k])*.5,n=(d[k]-b[k])*.5;
   return b[k]+s*(m+s*(3*(c[k]-b[k])-2*m-n+s*(m+n+2*(b[k]-c[k]))));
 }
 return [at(0),at(1),at(2),at(3)];
}
function section(y){
 let i=0;
 while(i<14&&outline[i+1][0]<y)i++;
 let lo=i,hi=i+1;
 for(let k=0;k<11;k++){
   const t=(lo+hi)*.5;
   if(profile(t)[0]<y)lo=t;else hi=t;
 }
 return profile((lo+hi)*.5);
}
function faceZ([y,w,d,z],x){
 const q=max(0,1-(x/w)**2),r=q*q;
 const muzzle=exp(-(((y-1.065)/.071)**2));
 const cheek=exp(-(((y-1.071)/.058)**2+((abs(x)-.182)/.071)**2));
 const brow=exp(-(((y-1.205)/.079)**2+((abs(x)-.184)/.069)**2));
 return z+.046*muzzle*r+.013*cheek+.015*brow+d*sqrt(q)*(1+.095*(1-q));
}

function torso({put,grid,level},front=false){
 const n=front?32:[76,42,24][level],rows=front?20:[60,30,15][level];
 let ring;
 grid(n,rows,(u,v,i)=>{
   if(i===0)ring=profile(v*(front?7:15));
   const [h,w,d,c]=ring,a=front?(u-.5)*PI:u*TAU,x=w*sin(a);
   const z=cos(a)>0?faceZ(ring,x):c+d*cos(a);
   const contact=.28*exp(-(((h-.781)/.06)**2))+.21*exp(-(((h-.39)/.18)**2))*(1.-max(0,cos(a)));
   const value=(1.-contact)*(.79+.21*ease(h,.226,.574));
   const lower=h<.85;
   put(x,h,z,BODY,butter,value,cos(a),h,lower?HIP:CHEST,lower?CHEST:HEAD,
      lower?ease(h,.36,.722):ease(h,.888,1.058));
 },!front);
}

function figure(b){
 torso(b);
 const {put,grid,level}=b;
 // The lips follow the muzzle in depth. Both ends taper into the skin.
 const m=[34,20,12][level],bands=level===2?4:8;
 grid(bands,m,(u,v)=>{
   const t=v*2-1,k=sqrt(max(0,1-t*t));
   const x=.099*t,h=1.068-.0031*t*t+.0012*sin(t*2.9),a=TAU*u;
   const y=h+.0059*cos(a)*k;
   const z=faceZ(section(y),x)+.002+.0062*k*sin(a);
   put(x,y,z,LIP,0x593121,.754+.246*max(0,sin(a)),v,u,HEAD);
 },true);
 // The cornea is a shallow spherical cap set into the face. There is
 // no floating eyeball. UVs remain radial even as the eyelids close.
 for(const s of [-1,1]){
   const profile=level===2?[.0001,.65,.86,1,1.09,1.21]:[.0001,.29,.57,.76,.908,.981,1.015,1.075,1.143,1.235];
   grid([44,24,14][level],profile.length-1,(u,v,i,j)=>{
     const a=u*TAU,r=profile[j];
     const dx=r*cos(a),dy=r*sin(a);
     const x=s*.178+.0668*dx-s*.0099*dy,y=1.188+.0709*dy-s*.0014*dx;
     const socket=faceZ(section(y),x);
     const depth=.005+.0342*max(0,1-r*r)**.689+.0028*exp(-(((r-1.07)/.073)**2))-.012*ease(r,1.104,1.229);
     put(x,y,socket+depth,EYE,white,1,dx,dy,HEAD);
   },true,true);
 }
}

function halo({grid,put,level,oval}){
 const n=[80,48,28][level];
 grid(n,level===2?5:9,(u,v)=>{
   const a=u*TAU,t=v*TAU,r=.204+.0082*cos(t);
   put(sin(a)*r,.0068*sin(t),cos(a)*r,LIGHT,foil,1.04+.23*sin(t),u,v,HALO);
 },true);
 if(level<2)grid(n,4,(u,v)=>{
   const a=u*TAU,t=v*TAU,r=.187+.0023*cos(t);
   put(sin(a)*r,.0023*sin(t)-.0012,cos(a)*r,GOLD,foil,1,u,v,HALO);
 },true);
 for(const s of [-1,1]){
   star({grid,put},HALO,LIGHT,0,.002,.205*s,.025,.04,.009,4);
   if(level===0)for(const i of [-1,1])oval(HALO,LIGHT,ivory,.047*i,0,.198*s,.006,.006,.006,7);
 }
}

function star({grid,put},bone,type,x,y,z,w,h,d,n){
 grid(n*2,2,(u,v,i)=>{
   const t=u*TAU,k=i%2?.326:1,f=sin(PI*v);
   put(x+sin(t)*w*k*f,y+cos(t)*h*k*f,z+d*(2*v-1),type,foil,i%2?.82:1.31,u,v,bone);
 },true);
}


// A gathered mantle opens over the belly. All the flutes, seams and
// edging share one drape function so the gilt stays flush when it bends.
function mantle(b){
 const {grid,put,level}=b;
 const m=[58,38,24][level];
 function cape(u,v,type=EMBROIDERY,raised=0){
   const reach=1.295+.434*v;
   const a=PI+reach*(u*2-1),t=cos(a);
   const foot=.314+.085*t+.059*sin(2*a+.215)+.017*sin(4*a);
   const h=foot+(.806-foot)*v;
   const fold=(.023*sin(13*a+.64*v)+.009*sin(23*a-.5*v))*(1.06-.73*v);
   const r=.423-.085*v+fold-.058*(1-v)**5+raised-.023*ease(v,.842,1.);
   const d=r+.02*(1.-v)-.069*ease(v,.823,1.);
   put(sin(a)*r,h,cos(a)*d-.042-.021*(1.-v),type,type===GOLD?foil:white,
     (.889+3.16*fold)*(1.15-.2*v)*(.766+.234*ease(v,0,.16)),1.29*u,v,CAPE,CHEST,ease(v,.17,.89));
 }
 grid(m,[16,9,5][level],(u,v)=>cape(u,v));
 grid(m,2,(u,v)=>cape(u,.011+.026*v,GOLD,.0056));
 if(level!==2)grid(m,1,(u,v)=>cape(u,.058+.009*v,GOLD,.0051));
 for(const s of [0,1])grid(1,10,(u,v)=>cape(Math.abs(s-.009*u),v,GOLD,.0041));
 neckline(b);
}

function neckline(b,frontOnly=false){
 const {grid,put,oval,level}=b;
 const n=frontOnly?32:[80,48,28][level];
 // The pin anchors a two-layer cowl. It is higher across the shoulder
 // blades and folds diagonally over the chest.
 function collar(u,v,type=CLOTH,extra=0){
   const a=frontOnly?(u-.5)*PI:u*TAU,f=cos(a),x=sin(a),front=max(0,f);
   const scallop=.087*front**4+.028*front+.027*x;
   const h=.786+.122*v-scallop*(1.-.67*v)+.017*sin(2*a);
   const flow=.007*sin(a*7+1.2*v)+.009*sin(5*a-2*v)+.016*sin(3.2*PI*v+.53*sin(a*3));
   const edge=(v-.5)**2;
   const r=.357-.033*v+flow+extra-.058*edge+.028*sin(v*PI)-.026*ease(v,.91,1);
   const z=(r-.013+.028*front+.012*sin(a*2))*f+.012-.023*front*ease(v,.93,1);
   const brightness=1.178+.163*cos(3.2*PI*v+1.51)+1.283*flow;
   put(x*r,h,z,type,type===GOLD?foil:white,brightness,a*.344,h,CHEST);
 }
 grid(n,frontOnly?6:[13,8,5][level],(u,v)=>collar(u,frontOnly?v*.5:v),!frontOnly);
 grid(n,2,(u,v)=>collar(u,.026+.054*v,GOLD,.0058),!frontOnly);
 if(!level)grid(n,1,(u,v)=>collar(u,.132+.016*v,GOLD,.0067),!frontOnly);
 if(!frontOnly){
   grid(n,2,(u,v)=>collar(u,.854+.052*v,GOLD,.0035),true);
   grid(n,3,(u,v)=>collar(u,.92+.084*v,CLOTH,.0015),true);
 }
 // Small eight-point reliquary on the breast.
 const h=.701,z=.429;
 oval(CHEST,GOLD,0xb57637,0,h,z-.039,.033,.033,.028,18);
 star(b,CHEST,GOLD,0,h,z+.006,.072,.08,.014,8);
 oval(CHEST,GOLD,foil,0,h,z+.014,.038,.039,.014,20);
 oval(CHEST,JEWEL,white,0,h,z+.022,.028,.028,.015,18);
 if(level!==2){
   oval(CHEST,PEARL,ivory,-.009,h+.008,z+.036,.0056,.0056,.0037,8);
   oval(CHEST,GOLD,foil,0,h-.084,z,.009,.031,.008,9);
   oval(CHEST,PEARL,ivory,0,h-.118,z,.016,.025,.016,13);
 }
}

function pinion({put,grid,level},bone,s){
 // Long flight feathers sweep down from a single curved shoulder.
 // The coverts run in shorter, staggered rows on both faces.
 const sweep=new T.CatmullRomCurve3([[.021,-.247],[.161,-.192],[.289,-.107],[.389,.008],[.458,.147],[.499,.324]].map(([x,y])=>new T.Vector3(x,y,0)));
 const rows=level===0?3:2;
 for(let row=0;row<rows;row++){
   const count=[10,8,7][row]-(level===2?3:level);
   for(let j=0;j<count;j++){
     const a=(j+.26*(row%2))/(count-1+.5*(row%2)),tip=sweep.getPointAt(a);
     const x0=-.034+.293*a**1.26-.043*row;
     const y0=.022+.129*(1.-(1.-a)**1.975)+.007*row;
     const dx=tip.x-x0,dy=tip.y-y0,len=Math.hypot(dx,dy);
     const span=[1,.737,.542][row]*(1+.016*sin(4.23*j));
     const bend=-.034-.009*cos(7.7*a)-.033*a;
     const breadth=[.054,.05,.044][row]*(1+.047*cos(j*6.04+.28));
     for(const face of row===1&&level<2?[-1,1]:[row===2?-1:1]){
       grid([10,7,5][level],[11,7,4][level],(k,v)=>{
         const theta=TAU*k,t=v*span;
         const bow=bend*sin(PI*t),rate=bend*PI*cos(PI*t)/len;
         const tx=dx-dy*rate,ty=dy+dx*rate,m=Math.hypot(tx,ty);
         const f=pow(max(.0001,sin(PI*v**.771)),.597);
         const width=breadth*f*cos(theta)*(1+.093*cos(theta));
         const x=x0+dx*t-dy*bow/len-ty*width/m;
         const y=y0+dy*t+dx*bow/len+tx*width/m;
         const z=-.015-.061*a*a*t-.038*t+face*(row*.029-.011*sin(PI*t));
         const spine=abs(sin(theta))**15;
         const depth=f*breadth*sin(theta)*(.453+.126*spine+.152*(1-v));
         const light=(.667+.38*v+.033*spine-.156*abs(cos(theta))**3);
         put(s*x,y,z+depth+width*.173,FEATHER,0xfff9eb,light,v,cos(theta),bone);
       },true,s<0);
     }
   }
 }
 // A soft ridge covers the feather roots on the upper edge.
 grid([12,8,6][level],[15,10,7][level],(u,v)=>{
   const a=TAU*u,t=PI*min(1,v*1.095);
   const r=.066*(1.-v*.667)*sqrt(max(0,sin(PI*v**.728)));
   put(s*(-.042+.43*v),.018+.159*(1.-(1.-v)**2.35)+r*sin(a),
      -.006-.084*v+.83*r*cos(a),FEATHER,0xfff7ed,.868+.132*sin(t),v,cos(a),bone);
 },true,s<0);
}

// A continuous sleeve with turned edges. The cuff and its gold inlay
// use one surface so a tight bend cannot push cloth through the trim.
function arm(b,i){
 const {level,grid,put}=b,n=[25,14,9][level],first=limb(i)+1;
 function tube(paint,rows){
   grid(n,rows.length-1,(u,v,i,j)=>{
     const [t,r,ao=1]=rows[j],x=t*6,k=min(5,Math.floor(x));
     const a=u*TAU;
     const pleat=paint===CUFF?.022*ease(t,.719,.761)*(1-ease(t,.842,.883)):0;
     const radius=r*(1+pleat*cos(9*a));
     put(sin(a)*radius,t*.416,cos(a)*radius,paint,paint===CUFF?white:butter,ao,
       u*.51,t,first+k,first+k+1,x-k,true);
   },true);
 }
 tube(SKIN,[[0,.071,.76],[.082,.083,.78],[.161,.085,.85],[.25,.086],[.333,.086],
   [.418,.085],[.5,.084],[.59,.081],[.666,.078,.77],[.787,.064,.73],[.907,.049,.8],[1,.034,.78]]);
 tube(CUFF,[[.646,.071,.64],[.657,.085,.92],[.667,.09],[.696,.09],[.715,.087],[.72,.084,.81],
   [.774,.081],[.843,.076],[.878,.069,.81],[.883,.073],[.913,.074],[.944,.07],
   [.956,.062,.93],[.939,.042,.54]]);
}

// Extra topology only for the near view. The coarse and detailed hands
// have the same bind pose. They share all the body's GPU attributes.
function withHands(b,sides,includeBelly=false){
 const body=b.indices.length;
 for(const i of sides)b.extremity('hand',limb(i)+8,i*2-1);
 if(b.level){
   const g=b.geometry();
   return [g,g];
 }
 const split=b.indices.length;
 for(const i of sides)b.extremity('detail',limb(i)+8,i*2-1);
 const limit=b.indices.length;
 if(includeBelly){torso(b,true);neckline(b,true)}
 const normal=b.geometry(),detail=new T.BufferGeometry();
 detail.boundingSphere=normal.boundingSphere;
 for(const [name,a] of Object.entries(normal.attributes))detail.setAttribute(name,a);
 const full=normal.index.array;
 normal.setIndex(new T.BufferAttribute(full.subarray(0,split),1));
 const alt=new full.constructor(body+full.length-split);
 alt.set(full.subarray(0,body));
 alt.set(full.subarray(split),body);
 detail.setIndex(new T.BufferAttribute(alt.subarray(0,body+limit-split),1));
 if(!includeBelly)return [normal,detail];
 // Same fingers and sleeves, plus only the front of the abdomen. A
 // different index buffer keeps it in one draw without cloning the rig.
 const hug=new T.BufferGeometry(),sleeves=new T.BufferGeometry();
 for(const g of [hug,sleeves]){
   g.boundingSphere=normal.boundingSphere;
   for(const [name,a] of Object.entries(normal.attributes))g.setAttribute(name,a);
 }
 hug.setIndex(new T.BufferAttribute(alt,1));
 // At eye level only the two sleeves can reach the frame. Share even
 // the index buffer and omit the off-screen palms, fingers and torso.
 sleeves.setIndex(hug.index);
 sleeves.setDrawRange(0,body);
 return [normal,detail,hug,sleeves];
}
export function visitorGeometry(level,detail=false){
 if(!cache[level]){
   const b=batch(level);
   figure(b);mantle(b);halo(b);
   for(let i=0;i<2;i++){
     pinion(b,limb(i),2*i-1);
     arm(b,i);b.extremity('foot',limb(i)+9,i*2-1);
   }
   cache[level]=withHands(b,[0,1]);
   for(const g of cache[level])g.name='Pilgrim '+level;
 }
 return cache[level][Number(detail)];
}

const hands=[];
export function gestureGeometry(greeting,detail=false,laugh=false){
 const index=Number(greeting);
 if(!hands[index]){
   const b=batch(0),sides=greeting?[1]:[0,1];
   for(const i of sides)arm(b,i);
   hands[index]=withHands(b,sides,!greeting);
 }
 return hands[index][laugh&&!greeting?2:Number(detail)];
}

export function laughGeometry(lookingDown){
 const hug=gestureGeometry(false,true,true);
 return lookingDown?hug:hands[0][3];
}
