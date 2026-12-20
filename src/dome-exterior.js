import {node,mesh,geo,box,cyl,ring,patch,materials as M,PI,TAU} from './fabric.js';
const {sin,cos}=Math;

// Individual radiating stones. Joints return into the reveals. A continuous
// recessed bed below them closes the small gaps in the stonework.
export function voussoirs(p,id,rx,ry,w,y,z,n,proud=.12,normal=1){
 const key='wedge'+[id,rx,ry,w,n,proud,normal];
 const profile=[[.002,0,.55],[.011,.73,.76],[.045,.98,1],[.947,1,.964],[.988,.75,.82],[.998,0,.53]];
 const segments=7;
 const shape=geo(key,()=>patch(n*segments,profile.length-1,(u,v)=>{
   const index=Math.round(u*n*segments);
   const i=Math.min(n-1,Math.floor(index/segments)),q=index-i*segments;
   const [k,h,c]=profile[Math.round(v*(profile.length-1))];
   const central=i===(n-1)/2;
   const extra=central?1.24:1;
   const r=w*(k*extra-(central?.123:0));
   const edge=q===0||q===segments;
   const bevel=q===1||q===segments-1;
   const t=(i+([0,.026,.061,.369,.63,.94,.974,1][q]))*PI/n;
   const depth=proud*h*(edge?.011:bevel?.897:1)*(central?1.62:.986+.067*sin(i*79.4));
   return [(rx+r)*cos(t),(ry+r)*sin(t),depth*normal,
     c*(edge?.316:bevel?.819:.947+.07*sin(i*31.27)),u*4,v*.167];
 }));
 return mesh(p,shape,M.dressed,0,y,z);
}

// Each window is recessed into the thickness of the drum. These pieces
// are visible from the loggia. The inner jambs remain in the nave.
export function outerWindow(p,w,y,bottom){
 const height=y-bottom;
 for(const s of [-1,1]){
   box(p,M.sandstone,s*1.383,11.88,-.427,.696,3.581,.104);
   box(p,M.soffit,s*1.074,bottom+.5*height,-.485,.101,height,.202);
   box(p,M.sandstone,s*1.204,bottom+.5*height,-.494,.188,height,.163);
   box(p,M.soffit,s*1.156,y-.033,-.538,.34,.099,.222);
   box(p,M.sandstone,s*1.135,y+.021,-.571,.369,.064,.239);
 }
 const web=geo('ashlarOverWindow',()=>patch(34,3,(u,v)=>{
   const a=u*PI,h=sin(a)*1.04;
   return [1.04*cos(a),y+h+(13.71-y-h)*v,-.477,.645+.291*sin(PI*v),u,v];
 }));
 mesh(p,web,M.dressed);
 const inset=geo('archShade',()=>patch(52,3,(u,v)=>{
   const t=u*PI;
   const radius=1.032+.008*v;
   return [radius*cos(t),y+radius*sin(t),-.393-.196*v,.41+.37*v,u,v];
 }));
 mesh(p,inset,M.dressed);
 voussoirs(p,'dome',1.027,1.027,.231,y,-.481,13,.124,-1);
 // Transoms, mullions and the fanlight sit proud of the glass face.
 for(const x of [-.325,.325])box(p,M.roofRib,x,bottom+height/2,-.424,.048,height,.062);
 for(const h of [y,11.25])box(p,M.roofRib,0,h,-.426,2.089,.052,.076);
 for(let j=1;j<6;j++){
   const a=PI*j/6;
   box(p,M.roofRib,.517*cos(a),y+.517*sin(a),-.432,1.027,.029,.041).rotation.z=a;
 }
 ring(p,M.roofRib,0,y,-.449,.311,.023,PI,28);
 box(p,M.sandstone,0,10.155,-.534,2.62,.159,.497);
 box(p,M.soffit,0,10.067,-.578,2.69,.072,.45);
 box(p,M.sandstone,0,10.243,-.565,2.725,.066,.474);
}

// A separate order of exterior fluted piers carries the weathering
// course. Repeated profiles and dentils are instanced at build time.
export function outerOrder(p,bays,band){
 const cornice=(profile,material=M.dressed)=>band(p,material,profile,144);
 cornice([[8.927,9.043,.64],[9.392,9.05,.78],[9.457,9.139],[9.508,9.177,.88],
   [9.509,9.286],[9.417,9.358,.61],[9.422,9.429,.81],[9.33,9.434,.63],[9.349,9.758,.858],
   [9.62,9.819,.711],[9.65,9.899,.99],[9.718,9.928,.96],[9.76,10.001,1.04],[9.62,10.073,.842],[9.099,10.133,.65]]);
 cornice([[9.03,13.433,.51],[9.597,13.451,.645],[9.663,13.491],[9.686,13.546,.97],[9.564,13.596,.511],
   [9.569,13.773,.621],[9.794,13.838,.711],[9.839,13.91],[9.876,13.957,.85],
   [9.846,14.041,.86],[9.92,14.106],[9.93,14.181,.983],[9.45,14.234,.841],[9.29,14.384,.697],[8.92,14.401,.617]]);
 cornice([[9.785,14.168],[9.863,14.171],[9.942,14.218],[9.417,14.272],[9.26,14.436],[8.9,14.471]],M.roofRib);
 const pier=geo('drumButtress',()=>patch(56,10,(u,v)=>{
   const a=TAU*u,r=(.261-.024*v)*(.951+.049*cos(a*14)*sin(PI*v)**.21);
   return [sin(a)*r,v*2.648,cos(a)*r,.819+.167*cos(a*14)+.045*sin(PI*v)];
 }));
 for(let i=0;i<bays;i++){
   const a=TAU*(i+.5)/bays,q=node(p,9.603*sin(a),0,9.603*cos(a),a);
   mesh(q,pier,M.dressed,0,10.387,0);
   box(q,M.sandstone,0,11.876,-.178,.571,3.441,.315);
   box(q,M.sandstone,0,10.152,0,.682,.261,.683);
   box(q,M.soffit,0,13.272,0,.605,.283,.561);
   for(const [h,rt,rb,k] of [[10.311,.327,.357,.059],[10.373,.272,.314,.101],
     [13.011,.284,.264,.056],[13.085,.321,.273,.123],[13.189,.349,.303,.091],[13.281,.37,.372,.074]]){
      cyl(q,M.sandstone,0,h,0,rt,rb,k,22);
   }
   box(q,M.sandstone,0,13.377,0,.733,.16,.683);
   for(let j=0;j<7;j++){
     const t=a+TAU*(j-3)/(bays*7);
     box(p,M.sandstone,9.641*sin(t),13.719,9.641*cos(t),.222,.201,.256).rotation.y=t;
   }
 }
}
