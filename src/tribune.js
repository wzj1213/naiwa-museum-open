// The two stair courts, cross galleries and upper ambulatory.
import * as T from 'three';
import {materials as M,maps,V,TAU,PI,patch,geo,node,mesh,cyl,line,ball,box,plane,ring,sweep,shadow,std,plain,paintTex} from './fabric.js';
import {canvas} from './base.js';
import {block,post} from './layout.js';
import {bridge as B,deck as D,ring as rim,stair as S,newSites,stairDoor} from './upper.js';
import prints from './loggia-art.json' with {type:'json'};
import {sculpture} from './atelier.js';
import {terraceBase} from './loggia.js';
const {sin,cos,abs,sqrt,max,min}=Math;
let paving,azure;
function pavement(p,x,z,w,d,y=D){
 const f=plane(p,paving,x,y,z,w,d);
 f.rotation.x=-PI/2;
 box(p,M.ledge,x,y-.153,z,w,.297,d);
}
// Coffers only on the exposed underside of the four central balconies.
// The carved lip, fillet and shaded recess share the existing stone shader.
function gallerySlab(p,x,z,w,d){
 pavement(p,x,z,w,d);
 const cols=Math.round((w-.26)/1.69),rows=Math.round((d-.26)/1.69);
 const a=(w-.26)/(2*cols),b=(d-.26)/(2*rows);
 const panel=geo('soffit-'+[a,b],()=>{
   const profile=[[.018,.002,.7],[.036,.024,.94],[.052,.048,1],[.088,.049,.97],
     [.101,.042,.83],[.124,.042,.98],[.139,.051,1],[.169,.051,.931],
     [.209,.015,.55],[.246,.011,.78],[.32,.012,.98]];
   return patch(4,profile.length,(u,v)=>{
     const k=Math.round(v*profile.length);
     if(k===profile.length)return [0,-.012,0,1,.5,.5];
     const [bevel,drop,tint]=profile[k];
     const dx=(u===.25||u===.5?1:-1)*(a-bevel),dz=(u===.5||u===.75?1:-1)*(b-bevel);
     return [dx,-drop,dz,tint,.5+dx/(2*a),.5+dz/(2*b)];
   });
 });
 for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)
   mesh(p,panel,M.shell,x+(2*i+1-cols)*a,D-.3015,z+(2*j+1-rows)*b);
}
function bead(p,y,r,t,m=M.gold){
 const o=ring(p,m,0,y,0,r,t,TAU,72);o.rotation.x=PI/2;o.castShadow=false;
}
// A pierced, turned stone rail with a narrow bronze fillet. Share one
// profile along both straight and helical runs.
function spindle(p,x,y,z,pier=false){
 if(pier){
   box(p,M.ledge,x,y+.491,z,.255,.973,.255);
   for(const [h,r,w,m] of [[.058,.142,.116,M.stone],[.16,.159,.096,M.white],[.883,.148,.088,M.white],[.934,.16,.018,M.brass],[.966,.168,.047,M.white],[.995,.153,.013,M.stone]])
     box(p,m,x,y+h,z,2*r,w,2*r);
   return;
 }
 const g=geo('turned-baluster',()=>{
   const profile=[[.092,.108,.46],[.102,.141,.61],[.094,.191,.92],[.067,.226,.6],[.059,.266,.85],
    [.073,.324,.99],[.092,.376,1],[.085,.43,.94],[.063,.478,.863],[.044,.561,.86],[.038,.712,.922],
   [.046,.756,.68],[.075,.778,.83],[.075,.801,.95],[.059,.82,.766],[.098,.863,.692],[.103,.895,.442]];
   const turned=(sides,points)=>patch(sides,points.length-1,(u,v)=>{
     const [r,h,c]=points[Math.round(v*(points.length-1))];
     return [sin(u*TAU)*r,h,cos(u*TAU)*r,c];
   });
   const result=turned(12,profile);
   result.userData.distant=turned(7,[0,2,4,6,9,10,13,16].map(i=>profile[i]));
   return result;
 });
 mesh(p,g,M.shell,x,y,z);
}
function rail(root,x1,z1,x2,z2,y=D,level=1){
 const length=Math.hypot(x2-x1,z2-z1),x=(x1+x2)*.5,z=(z1+z2)*.5;
 if(length<.1)return;
 const yaw=Math.atan2(z1-z2,x2-x1),p=node(root,x,y,z,yaw);
 for(const [h,w,d,m] of [[.056,.11,.271,M.ledge],[.126,.051,.239,M.white],[.877,.079,.231,M.ledge],[.922,.017,.248,M.brass]])
   box(p,m,0,h,0,length,w,d);
 // Roll a broad marble handrest over a recessed bronze line. The texture
 // repeats in metres, so it reads even when the visitor leans over it.
 const coping=geo('coping-'+length,()=>{
   const edge=[[.11,.927,.61],[.129,.939,.8],[.136,.956,.98],[.13,.971,1],[.112,.981,.993]];
   const shape=[...edge,[0,.985,1],...edge.slice().reverse().map(([d,h,v])=>[-d,h,v])];
   return patch(1,shape.length-1,(u,v)=>{
     const [z,h,tint]=shape[Math.round(v*(shape.length-1))];
     return [(u-.5)*length,h,z,tint,u*length*.49,.5+z*.49];
   });
 });
 mesh(p,coping,M.shell);
 const bays=Math.ceil(length/3.9),cuts=Math.max(2,Math.round(length/bays/.346));
 for(let j=0;j<=bays*cuts;j++)spindle(p,(j/(bays*cuts)-.5)*length,0,0,j%cuts===0);
 block(x,z,length,.258,yaw,'rail',level);
}
function ambulatory(root){
 // Four floor slabs around an unbroken view into the nave.
 const {west:w,north:n,south:s,edge:e,head:h,tail:t}=rim;
 gallerySlab(root,0,(h+n)*.5,2*e,n-h);
 gallerySlab(root,0,(s+t)*.5,2*e,t-s);
 for(const k of [-1,1]){
   gallerySlab(root,k*(e+w)/2,(s+n)/2,e-w,s-n);
   rail(root,k*w,n,k*w,s);
   for(const z of [-8.75,4.25])rail(root,k*10.438,z-2.146,k*10.438,z+2.146);
   const a=B.near,b=B.far;
   pavement(root,k*(e+29.38)/2,B.centre,29.38-e,b-a);
   pavement(root,k*20,(a+B.balcony)/2,B.outer-B.inner,a-B.balcony);
   for(const [x1,x2,z] of [[11.26,28.76,b],[11.26,B.inner,a],[B.outer,28.76,a],[B.inner,B.outer,B.balcony]])
      rail(root,k*x1,z,k*x2,z);
   for(const x of [B.inner,B.outer])rail(root,k*x,B.balcony,k*x,a);
   // A stepped fascia under the viewing gallery, with a single gilt line.
   for(const [x,z,l,yaw] of [[k*w,(s+n)/2,s-n,PI/2],[k*20,b,17.7,0],[k*20,B.balcony,7.48,0],[0,k<0?n:s,w*2,0]]){
     const p=node(root,x,D,z,yaw);
     for(const [y,d,j,m] of [[-.067,.263,.113,M.white],[-.156,.191,.023,M.brass],[-.295,.172,.065,M.stone]])
       box(p,m,0,y,0,l,j,d);
   }
   for(const z of [-11.5,-5.5,1,7.5,13.35])post(k*10.542,z,.421,'column',1);
   post(k*4.17,13.405,.459,'column',1);
   for(const x of [11,29]){
     const q=node(root,k*x,D,B.centre,PI/2);
     for(const side of [-1,1]){
       box(q,M.gold,side*1.855,1.303,0,.019,2.59,.562);
       box(q,M.stone,side*1.883,2.457,0,.328,.254,.666);
     }
     box(q,M.ledge,0,2.553,0,3.86,.089,.6);
   }
 }
 post(1.766,-11.498,.44,'column',1);
 rail(root,-w,n,w,n);rail(root,-w,s,w,s);
 // Shallow guard rails on the outer edge of the ambulatory above the four
 // side arches, the north garden entrance and the transverse south arch.
 rail(root,-9.883,-11.342,1.077,-11.342);
 rail(root,-2.89,13.336,2.89,13.336);
}
function ribbons(root,side,r,inner){
 const points=(height,offset=0)=>Array.from({length:49},(_,i)=>{
   const a=PI*i/48;
   return [side*(r+offset)*sin(a),D*i/48+height,(r+offset)*cos(a)];
 });
 for(const [y,d,m] of [[.916,.089,M.ledge],[.978,.044,M.gold],[.14,.088,M.stone],[.01,.097,M.ledge],[-.141,.052,M.brass]])
   sweep(root,m,points(y),d,56,8);
 const steps=inner?S.steps:S.steps*2;
 for(let i=0;i<=steps;i++){
   const a=PI*i/steps;
   spindle(root,side*r*sin(a),D*i/steps,r*cos(a),i===0||i===steps);
 }
}
function staircase(root,s){
 const p=node(root,S.x*s,0,S.z),step=PI/S.steps,lift=D/S.steps;
 for(let i=0;i<S.steps;i++){
   const y=(i+.56)*lift;
   const q=node(p,0,y,0,s>0?step*i:-step*(i+1));
   // Radial edges and risers meet exactly. The walk surface uses a
   // continuous radius-dependent slope to keep the eye still on each step.
   const tile=geo('stair-block',()=>{
     const pts=[[S.inner,0],[S.outer,0],[S.outer,-.366],[S.inner,-.366],[S.inner,0]];
     return patch(5,4,(u,v)=>{
       const [r,h]=pts[Math.round(v*4)],a=u*step;
       return [sin(a)*r,h,cos(a)*r,h<0?.683:1];
     },true);
   });
   mesh(q,tile,M.shell);
   const front=node(q,0,0,0,s>0?0:step);
   box(front,M.stone,0,-.201,(S.outer+S.inner)*.5,.041,.421,S.outer-S.inner);
   box(front,M.white,0,-.022,(S.outer+S.inner)*.5,.085,.049,S.outer-S.inner+.04);
   box(front,M.brass,-s*.024,-.052,(S.outer+S.inner)*.5,.036,.013,S.outer-S.inner);
   const tread=geo('stair-cap',()=>patch(5,1,(u,v)=>{
     const r=S.inner+v*(S.outer-S.inner);
     return [sin(u*step)*r,.001,cos(u*step)*r];
   },true));
   mesh(q,tread,paving);
 }
 // One continuous soffit under all treads, closed to the newel on
 // both sides so daylight cannot show through the wedges from below.
 const under=geo('stair-curve'+s,()=>patch(72,4,(u,v)=>{
   const a=s*PI*u;
   const [r,y]=[[S.inner+.013,-.101],[S.inner+.013,-.569],[S.inner+.137,-.625],[S.outer-.018,-.596],[S.outer-.018,-.08]][Math.round(4*v)];
   return [r*sin(a),D*u+y,r*cos(a),.782+.156*cos(v*TAU)];
 }));
 mesh(p,under,M.shell);
 ribbons(p,s,S.inner,true);ribbons(p,s,S.outer,false);
 pavement(root,s*33.25,27.5,8.5,5,0);
 pavement(root,s*33.25,16.5,8.5,5);
 // The landings meet both cap stones. The inside edge opens toward
 // the giant's pedestal below and the full-height organ opposite it.
 rail(root,s*29.24,19,s*S.x,19);
 rail(root,s*29.24,25,s*S.x,25,0,0);
 rail(root,s*S.x,15.45,s*S.x,14.16);
 rail(root,s*S.x,28.55,s*S.x,29.73,0,0);
 block(s*33.14,30,8.86,.6,0,'wall');
 block(s*29,16.5,5,.538,PI/2,'gallery',1);
 // A recessed marble floor extends under the spiral, out of reach.
 box(root,M.ledge,s*38.5,-.194,22,19,.364,16);
 shadow(root,s*S.x,.007,S.z,15,14);
 for(const x of [30.333,36.245]){
   const q=node(root,s*x,0,18.423);
   cyl(q,M.wall,0,2.932,0,.335,.42,5.746,26);
   for(const [h,r,t,m] of [[.19,.62,.38,M.ledge],[.431,.538,.107,M.gold],[5.514,.538,.107,M.gold],[5.663,.673,.24,M.white]])
      cyl(q,m,0,h,0,r,r,t,24);
 }
 box(root,M.ledge,s*33.25,5.766,18.827,8.643,.469,.478);
 box(root,M.brass,s*33.25,5.785,19.107,8.63,.063,.107);
}
function inscription(parent,x,y,z,yaw,title,caption,w){
 const c=canvas(1024,194),g=c.getContext('2d');
 g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff7ea';
 g.font='600 85px Palace';g.fillText(title.split('').join(' '),512,72,975);
 g.font='550 39px Inscription';g.fillText(caption,512,155,986);
 const ink=std(0x75502e,.316,.53,{map:paintTex(c),alphaTest:.24,transparent:true,depthWrite:false,emissive:0xaf7937,emissiveIntensity:.167});
 plane(node(parent,x,y,z,yaw),ink,0,0,0,w,w*.19);
}
function organ(p){
 // Three tall pipe towers flank paired ranks. The rolled lips and
 // slotted mouths cast a dark line over the warm walnut case.
 box(p,M.wood,0,5.76,-.138,12.44,11.52,.39);
 for(const s of [-1,1]){
   box(p,M.brass,5.972*s,5.655,.149,.16,11.31,.236);
   box(p,M.wood,5.789*s,5.712,.166,.231,11.424,.278);
 }
 for(const [x0,width,n,peak,dip,z] of [[0,3.22,9,12.31,1.418,.57],[-4.74,2.061,7,10.965,1.253,.49],[4.74,2.061,7,10.965,1.253,.49],[-2.615,1.876,10,9.88,2.095,.29],[2.615,1.876,10,9.88,2.095,.29]]){
   const r=.427*width/n;
   for(let i=0;i<n;i++){
     const t=2*(i+.5)/n-1,x=x0+t*width/2,h=peak-abs(t)*dip;
     const y=2.516+.19*cos(t*PI),d=z+.276*(1-t*t);
     cyl(p,M.gold,x,(h+y)*.5,d,r,r,h-y,19);
     cyl(p,M.brass,x,y-.267,d,r,.034,.534,14);
     box(p,M.wood,x,y+.542,d+.954*r,r*1.284,.197,.035);
     box(p,M.brass,x,y+.679,d+r,r*1.646,.061,.061);
     for(const yy of [y+.375,h-.058])cyl(p,M.brass,x,yy,d,r+.012,r+.012,.048,16);
   }
   for(const s of [-1,1]){
     const a=x0+s*width*.51;
     box(p,M.wood,a,(peak+.91)*.5,.22,.102,peak-.91,.704);
     box(p,M.brass,a,(peak+.91)*.5,.583,.052,peak-.91,.044);
   }
 }
 for(const [h,d,m] of [[1.82,.22,M.wood],[2.01,.11,M.brass],[1.459,.055,M.gold],[.348,.511,M.ledge]])
  box(p,m,0,h,.426,12.19,d,.98);
}
function wheel(p){
 const q=node(p,0,8.614,.195);
 mesh(q,geo('upper-rose',()=>new T.CircleGeometry(3.72,96)),M.glass);
 for(const [r,t,m] of [[3.22,.063,M.gold],[3.678,.071,M.brass],[3.854,.143,M.white],[4.145,.052,M.gold],[4.46,.184,M.ledge]])
   ring(q,m,0,0,.141,r,t,TAU,96);
 for(let i=0;i<24;i++){
    const a=TAU*i/24;
    const o=node(q,0,0,.186);o.rotation.z=a;
    box(o,M.gold,0,4.01,0,.059,i%2?.218:.384,.096);
    if(!(i%3))box(o,M.brass,0,1.801,-.099,.046,3.595,.027);
 }
}
function court(root,s){
 staircase(root,s);
 box(root,M.wall,47.999*s,7.05,22,.548,14.1,16);
 box(root,M.wall,38.5*s,7.05,30,19,14.1,.582);
 box(root,M.wall,29*s,11.59,22,.401,4.7,16);
 box(root,M.wall,38.5*s,2.97,14,19,5.94,.63);
 // A continuous dado and a row of high lights break up the tall south
 // return. Keep the wall below the glass quiet around the single painting.
 const rear=node(root,s*38.5,0,29.681,PI);
 for(const [y,h,d,m] of [[.196,.403,.167,M.ledge],[.441,.094,.203,M.stone],
    [5.788,.204,.183,M.ledge],[5.924,.047,.226,M.brass],[6.061,.164,.197,M.white],
    [10.334,.111,.26,M.ledge],[10.472,.161,.304,M.white],[14.048,.396,.372,M.stone],
    [14.273,.088,.442,M.brass],[14.448,.277,.581,M.ledge]])
    box(rear,m,0,y,0,18.584,h,d);
 for(const x of [32.986,38.5,44.014])tallWindow(root,s*x,29.626,PI,3.119);
 for(const x of [29.983,35.882,41.118,47.017]){
    const pil=node(rear,x-38.5,0,0);
    for(const [y,h,w,m] of [[.398,.798,1.026,M.ledge],[.879,.137,.947,M.white],
     [7.12,12.418,.782,M.wall],[13.378,.157,.901,M.stone],[13.563,.221,1.039,M.white],
     [13.792,.231,1.185,M.ledge]])box(pil,m,0,y,0,w,h,w*.272);
 }
 const p=node(root,s*47.39,0,22,-s*PI/2);
 if(s<0)organ(p);else wheel(p);
 inscription(root,28.473*s,6.477,stairDoor.z,-s*PI/2,s<0?'圣乐阶厅':'天球阶厅',s<0?'II  ·  AURORA':'II  ·  LAURUS',4.035);
 inscription(root,33.985*s,12.985,14.493,0,s<0?'曙光雕塑馆':'月桂雕塑馆',s<0?'XV    •    AURORA':'XVI    •    LAURUS',5.21);
}


function lanternRoof(root,s,z,length,light){
 const c=node(root,s*38.5,14.52,z),a=9.58;
 // Stepped cornice with a continuous clerestory along the vault.
 for(const side of [-1,1]){
   for(const [y,w,h,m] of [[-.46,.446,.166,M.ledge],[-.245,.517,.253,M.white],[-.086,.578,.056,M.brass],[.088,.682,.231,M.stone]]){
     box(c,m,side*9.427,y,0,w,h,length);
   }
 }
 const count=light?6:4;
 const cap=geo('loggia-barrel'+length,()=>patch(68,count*4,(u,v)=>{
   const f=u*PI;
   return [-a*cos(f),4.72*sin(f),(v-.5)*length,.728+.272*sin(f),u,v];
 }));
 mesh(c,cap,light?M.stucco:M.mural);
 for(let j=0;j<=count;j++){
   const o=ring(c,M.white,0,0,(j/count-.5)*length,9.36,.176,PI,68);
   o.scale.y=.486;o.castShadow=false;
 }
 for(const k of [-1,1]){
   const g=geo('loggia-lunette',()=>patch(42,1,(u,v)=>[-a*cos(u*PI),4.703*v*sin(u*PI),0,.863,u,v]));
   mesh(c,g,M.stucco,0,0,k*(length*.5-.021));
 }
 const l=length*.814;
 const q=node(c,0,3.424,0);
 const w=light?4.83:3.958;
 // Light diffusing opal glass. Deep brass glazing bars follow both axes.
 const glass=plane(q,azure,0,0,0,w*2,l);glass.rotation.x=PI/2;
 for(const side of [-1,1]){
   box(q,M.ledge,side*w,.081,0,.342,.455,l+.236);
   box(q,M.brass,side*(w-.178),-.134,0,.079,.056,l+.24);
   box(q,M.ledge,0,.08,side*l*.5,w*2,.385,.435);
   box(q,M.brass,0,-.131,side*(l*.5-.184),w*2,.07,.076);
 }
 for(let k=1;k<8;k++)box(q,M.brass,w*(k/4-1),-.036,0,.045,.083,l);
 for(let j=1;j<count*3;j++){
   box(q,j%3?M.brass:M.ledge,0,-.079,l*(j/(count*3)-.5),w*2.007,j%3?.102:.183,j%3?.047:.158);
 }
}
function tallWindow(root,x,z,yaw,w){
 const p=node(root,x,10.951,z,yaw),r=w/2;
 const shoulder=1.447;
 plane(p,azure,0,shoulder/2,0,w,shoulder+.014);
 mesh(p,geo('clerestory'+w,()=>new T.CircleGeometry(r,42,0,PI)),azure,0,shoulder,0);
 for(const [dr,h,m] of [[0,.059,M.brass],[.094,.083,M.ledge],[.238,.074,M.white]])
  ring(p,m,0,shoulder,.032,r+dr,h,PI,48);
 for(const side of [-1,1]){
   box(p,M.ledge,side*(r+.123),shoulder*.5,.046,.243,shoulder,.223);
   box(p,M.brass,side*r,shoulder*.5,.093,.038,shoulder,.047);
 }
 for(let i=-2;i<=2;i++){
   const u=i/3,y=shoulder+r*sqrt(1-u*u);
   box(p,M.brass,u*r,y*.5,.038,.037,y,.043);
 }
 for(let j=1;j<=2;j++)box(p,M.brass,0,shoulder*.5*j,.038,w,.036,.044);
 box(p,M.ledge,0,-.066,.047,w+.733,.173,.373);
 box(p,M.white,0,-.159,.039,w+.453,.046,.334);
}
function sculptureHall(root,s,{column,portal}){
 const c=node(root,0,D,0),tint=s<0?M.rose:M.blue;
 pavement(root,s*38.68,1.02,18.6,26.04);
 pavement(root,s*38.5,-15.24,19,6.482);
 // Arch to the garden and the offset opening to the upper landing.
 portal(c,s*38.5,-12,19,0,6.197,tint,8.6,7.812,1);
 portal(c,s*34,14,10,0,4.6,null,8.6,6.449,1);
 portal(c,s*43.5,14,9,0,0,tint,8.6,8.2,1);
 portal(c,s*48,1,26,PI/2,0,tint,8.6,8.2,1);
 box(root,tint,s*29,11.985,1,.401,5.436,26);
 for(const z of [-8.1,-.022,8.232]){
   tallWindow(root,s*47.773,z,-s*PI/2,3.48);
   tallWindow(root,s*29.23,z,s*PI/2,3.39);
 }
 for(const [x,list] of [[47.308,[-11.34,-3.893,4.104,12.946]],[29.687,[-11.29,-4.965,1.158,7.56,13.086]]]){
   for(const z of list)column(c,s*x,z,8.32,.363,true,1);
 }
 for(const x of [35.043,41.952])column(c,s*x,-11.17,8.31,.382,true,1);
 for(const [x,z,w,d] of [[31.11,1,.077,21.57],[45.89,1,.077,21.57],[38.5,-9.767,14.86,.078],[38.5,11.768,14.86,.078]]){
   box(c,M.brass,x*s,.003,z,w,.006,d);
   box(c,M.lapis,(x+(x-38.5)*.034)*s,.003,z+(z-1)*.022,w<1?.145:w+.558,.006,d<1?.145:d+.583);
 }
 rail(root,s*29.26,-17.8,s*47.76,-17.8);
 for(const x of [29.26,47.76])rail(root,s*x,-17.8,s*x,-12.16);
 inscription(root,29.319*s,9.888,B.centre,s*PI/2,'天使回廊','XIV    •    ANGELI',3.342);
 inscription(root,34*s,13,13.463,PI,s<0?'圣乐阶厅':'天球阶厅',s<0?'XVII    •    CANTATA':'XVIII    •    COSMOS',4.645);
 lanternRoof(root,s,1,26,true);
 lanternRoof(root,s,22,16,false);
}
function pedestal(p,r,h){
 for(const [y,d,a,b,m] of [[.061,.122,.998,1,M.ledge],[.131,.02,.975,.975,M.brass],
   [.173,.066,.927,.959,M.white],[.233,.06,.849,.89,M.ledge],
   [.51,.544,.82,.827,M.stone],[.794,.022,.841,.842,M.gold],[.851,.09,.941,.841,M.white],
   [.916,.045,.952,.938,M.ledge],[.945,.017,.954,.956,M.brass],[.977,.049,.962,.964,M.white]])
   cyl(p,m,0,y*h,0,a*r,b*r,d*h,64);
 bead(p,h*.248,r*.836,.016,M.brass);bead(p,h*.856,r*.91,.023,M.white);
 shadow(p,0,.011,0,r*3.63,r*3.63);shadow(p,0,.014,0,r*2.9,r*2.9,M.contact);
 shadow(p,0,h+.007,0,r*1.682,r*1.535,M.contact);
}
function install(root,site,{register,plaque,painting}){
 const {key,x,z,level,figure,hall,radius,yaw,quarter}=site;
 if(!figure){
   const aspect=prints[key].aspect;
   const width=min(hall>=16?4.625:quarter===2?4.157:quarter===0?4.052:4.715,aspect*(hall>=16?3.54:3.398));
   const height=width/aspect;
   painting(root,key,x,z,D*level+2.299+height*.106,width,quarter*PI/2,hall>=16?.24:quarter===0?.481:.209);
   return;
 }
 const large=hall>=16,small=hall===13;
 const h=large?1.76:small?.784:key==='sleeping'?1.135:.882;
 const p=node(root,x,D*level,z,yaw);
 pedestal(p,radius,h);
 const group=node(p,0,h,0);
 sculpture(group,key);
 const height=large?key==='seraph'?6.23:8.267:small?2.762:key==='sleeping'?1.864:3.341;
 register(group,key,V(0,height*.5,0),[radius*2.14,height+.103,radius*2.008]);
 plaque(p,large?1.722:1.023,key,h*.535,radius*.828+.037);
 post(x,z,radius,'statue',large?-1:level);
}
export function buildLoggia(root,kit){
 paving=std(0xf1ece2,.393,.031,{map:maps.ivory});
 paving.userData.finish='floor';
 azure=std(0xb4c7cc,.27,.19,{side:T.DoubleSide,emissive:0xfff6d9,emissiveIntensity:1.344});
 azure.userData.transom=true;
 ambulatory(root);
 for(const s of [-1,1]){
   terraceBase(root,s);
   court(root,s);sculptureHall(root,s,kit);
 }
 for(const site of newSites)install(root,site,kit);
}
