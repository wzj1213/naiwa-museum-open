import * as T from 'three';
import {node,mesh,geo,box,patch,std,materials as M,PI} from './fabric.js';
import {block} from './layout.js';
import {tendrils} from './ivy.js';
import {voussoirs} from './dome-exterior.js';

const {sin,cos,abs}=Math;
const spring=3.67,ledge=7.431;
const grid=[-26.28,-18.62,-11.12,-3.77,3.77,11.12,18.62,26.28];

// A continuous intrados with two rolled edges. The contrasting stone at
// each end of the tunnel is visible when walking below the arches.
function archReveal(parent,rx,ry,y,half){
 const rim=[[-.004,0,.754],[-.027,.039,.84],[-.068,.056,1.],[-.079,.079,.963],
            [-.036,.102,.614],[-.003,.139,.79],[.026,.14,.873],[.023,.18,.642]];
 const profile=[...rim.map(([r,z,v])=>[r,-half+z,v]),[.017,0,.724],...rim.slice().reverse().map(([r,z,v])=>[r,half-z,v])];
 const g=geo('reveal'+[rx,ry,half],()=>patch(64,profile.length-1,(u,v)=>{
    const [dw,d,c]=profile[Math.round(v*(profile.length-1))];
    return [cos(u*PI)*(rx+dw),sin(u*PI)*(ry+dw),d,c,u,v];
 }));
 mesh(parent,g,M.dressed,0,y,0);
}
function loggiaBay(parent,left,right){
 const p=node(parent,(left+right)*.5,0,0),a=(right-left)/2,r=a-.334;
 const depth=.369;
 // Stone between the arch, the neighbouring piers and the entablature.
 const spandrel=geo('spandrel'+r,()=>patch(54,2,(u,v)=>{
   const t=PI*u,h=spring+sin(t)*r;
   return [r*cos(t),h+v*(ledge-h),0];
 }));
 for(const side of [-1,1]){
   const q=node(p,0,0,side*depth,side<0?PI:0);
   // From the visible face the patch winds clockwise.
   mesh(q,spandrel,M.courses).rotation.y=PI;
   box(p,M.courses,side*(r+a)*.5,(ledge+spring)*.5,0,a-r+.002,ledge-spring,2*depth);
   voussoirs(q,'loggia',r-.019,r-.019,.337,spring,.003,27,.126);
   // A small moulding and a keystone frame the arch without a gold line.
   const band=geo('loggiaDrip'+r,()=>patch(63,5,(u,v)=>{
     const [dist,d,c]=[[.301,.019,.71],[.326,.086,.81],[.352,.139,1],
      [.422,.131,.93],[.456,.097,.68],[.472,.001,.621]][Math.round(v*5)];
     return [(r+dist)*cos(PI*u),spring+(r+dist)*sin(PI*u),d,c];
   }));
   mesh(q,band,M.dressed);
 }
 archReveal(p,r,r,spring,depth+.104);
}

// Full thickness entablature. Each ledge projects beyond the last and
// casts a different shadow on the frieze and the capitals below.
function eaves(p,y,width,depth,dentils=true){
 for(const [h,height,extra,m] of [
   [-.018,.16,.042,M.sandstone],[.066,.045,.134,M.soffit],[.109,.048,.178,M.sandstone],
   [.231,.196,.107,M.courses],[.32,.044,.23,M.soffit],[.388,.108,.261,M.sandstone],
   [.456,.054,.339,M.sandstone],[.497,.026,.354,M.roofRib]]){
   box(p,m,0,y+h,0,width+2*extra,height,depth+2*extra);
 }
 if(!dentils)return;
 const count=Math.floor(width/.49);
 for(let i=0;i<count;i++)for(const sign of [-1,1]){
   box(p,M.sandstone,(i+.5-count*.5)*width/count,y+.218,(depth*.5+.116)*sign,.181,.194,.19);
 }
}

export function arcade(root,column){
 tendrils(root);
 for(const z of [-14.5,-28.73]){
   const building=z===-14.5;
   const p=node(root,0,0,z);
   const crown=building?6.934:spring;
   for(const x of grid){
     const shaft=column(root,x,z,crown-.26,.353);
     shaft.traverse(o=>{
       if(o.material===M.shell)o.material=M.dressed;
       else if(o.material===M.ledge||o.material===M.white||o.material===M.stone)o.material=M.sandstone;
       if(o.material===M.sandstone||o.material===M.dressed)o.castShadow=true;
     });
     const cap=node(p,x,crown,0);
     for(const [y,w,h,m] of [[-.263,.816,.105,M.sandstone],[-.166,.881,.093,M.soffit],
       [-.093,1,.103,M.sandstone],[-.041,1.046,.049,M.sandstone],[.016,.886,.071,M.sandstone]]){
       box(cap,m,0,y,0,w,h,w);
     }
     if(!building&&abs(x)>26)box(p,M.courses,x+.11*Math.sign(x),(ledge+spring)/2,0,.884,ledge-spring,.731);
   }
   if(building){
     // A smooth frieze on the museum side keeps the monumental order
     // readable under grazing sunlight. The far arcade frames the hills.
     box(p,M.sandstone,0,7.157,0,53.646,.561,.834);
     box(p,M.sandstone,0,6.881,0,53.701,.091,.946);
     box(p,M.soffit,0,6.993,0,53.712,.057,.953);
     box(p,M.sandstone,0,7.029,0,53.72,.041,.997);
   }else{
     for(let i=1;i<grid.length;i++)loggiaBay(p,grid[i-1],grid[i]);
   }
   eaves(p,ledge,53.61,.76,!building);
   // A portico along the museum wall gives a genuine transition from
   // gallery shade to garden sun. The north arcade opens to the valley.
   if(building){
     box(p,M.sandstone,0,7.547,1.385,53.559,.317,2.242);
     box(p,M.soffit,0,7.743,1.413,53.49,.09,2.187);
     for(let i=0;i<=42;i++){
       box(p,M.sandstone,(i-21)*1.252,7.333,1.37,.13,.134,2.224);
     }
   }
 }
}

// The three garden doors and the windows of the side vaults sit behind
// the cloister. All the relief is outside the gallery's collision plane.
function door(root,x,width,r){
 const p=node(root,x,0,-12.489);
 const half=width/2,edge=half-r;
 const level=8.102-r;
 for(const s of [-1,1]){
   const side=node(p,s*(half-edge*.5),0,0);
   box(side,M.courses,0,4.312,0,edge,8.622,.052);
   for(const [y,h,d,m] of [[.192,.384,.159,M.soffit],[.422,.059,.22,M.sandstone],
     [.501,.075,.154,M.sandstone],[level-.104,.10,.139,M.soffit],[level-.014,.106,.178,M.sandstone]]){
     box(side,m,0,y,-.032,edge,h,d);
   }
   for(let j=0;j<Math.ceil(level/.489);j++){
     const h=level/Math.ceil(level/.489);
     box(p,M.sandstone,s*(r+.191),h*(.5+j),-.097,.391,h-.016,.146);
   }
 }
 const web=geo('exteriorDoor'+r,()=>patch(76,2,(u,v)=>{
   const a=u*PI,h=level+sin(a)*r;
   return [r*cos(a),h+v*(8.626-h),-.027];
 }));
 mesh(p,web,M.courses);
 voussoirs(p,'cloister',r-.005,r-.005,.392,level,-.031,r>4?33:21,.153,-1);
}
// Hipped glass separated by bronze T-bars. Make the sky reflection
// depend on each individual pane's slope and on the moving visitor.
function transomGlass(){
 const mat=std(0x2e4352,.212,.46,{side:T.DoubleSide});
 mat.userData.exterior=true;
 mat.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     #include <opaque_fragment>
     vec2 bars=place.xy*vec2(2.34,1.873);
     vec2 panel=abs(fract(bars)-.5);
     vec2 grid=1.-smoothstep(vec2(.456)-.5*fwidth(bars),vec2(.461)+.5*fwidth(bars),panel);
     float pane=grid.x*grid.y;
     float seed=fract(dot(floor(bars),vec2(.18425,.37564)));
     vec3 rr=reflect(-V,normalize(N+.023*vec3(.5-seed,.5-cos(seed*21.),0.)));
     vec3 cloud=skyRadiance(rr,2.1,skyTime);
     vec3 noon=vec3(.031,.045,.058)+min(cloud,vec3(2.))*vec3(.19,.211,.25)*(.78+.21*seed);
     vec3 duskGlass=vec3(.67,.366,.115)*(.53+.417*seed);
     gl_FragColor.rgb=mix(vec3(.047,.061,.064),mix(noon,duskGlass,night),.11+.89*pane);
   `);
 };
 return mat;
}
function thermalWindow(root,x,rise,glass){
 const q=node(root,x,9.268,-12.038);
 const arched=(rx,ry,d,m)=>{
    const g=geo('lunette-'+[rx,ry],()=>patch(72,2,(u,v)=>[rx*cos(PI*u),ry*sin(PI*u)*v+.01,0]));
    mesh(q,g,m,0,0,-d);
 };
 arched(9.,rise,.045,M.courses);
 const rx=6.394,ry=rise-1.047;
 arched(rx,ry,.092,glass);
 for(let i=-6;i<=6;i++){
   const t=i/7,h=ry*Math.sqrt(1.-t*t);
   const principal=abs(i)===3;
   box(q,principal?M.sandstone:M.roofRib,t*rx,h*.5,-.161,principal?.243:.063,h,principal?.212:.074);
 }
 for(const height of [1.061,2.081,3.13]){
   const w=2*rx*Math.sqrt(1.-(height/ry)**2);
   box(q,M.roofRib,0,height,-.17,w,.064,.084);
 }
 voussoirs(q,'clerestory',rx-.065,ry-.024,.434,0,-.106,35,.293,-1);
 const outer=geo('dressedEnd'+rise,()=>patch(76,7,(u,v)=>{
   const [d,z,c]=[[.028,.164,.51],[.073,.223,.98],[.133,.268,1.],[.166,.247,.67],
    [.214,.198,.536],[.249,.243,.783],[.311,.243,.93],[.329,.044,.734]][Math.round(7*v)];
   return [(9.04-d)*cos(u*PI),(rise+.146-d)*sin(u*PI),-z,c];
 }));
 mesh(q,outer,M.dressed);
 // Rolled copper edge where the curved vault meets the stone face.
 const lip=geo('barrelCap'+rise,()=>patch(80,3,(u,v)=>{
   const h=.076*sin(PI*v);
   return [(9.031+h)*cos(PI*u),(rise+.083+h)*sin(PI*u),v*1.42-.243];
 }));
 mesh(q,lip,M.roofRib);
}
function engagedPier(root,x,front){
 const p=node(root,x,0,front);
 for(const [y,h,w,d,m] of [[.277,.554,.98,.328,M.soffit],[.553,.113,1.04,.349,M.sandstone],
  [.696,.159,.852,.296,M.sandstone],[4.075,6.61,.79,.243,M.sandstone],
  [7.321,.099,.84,.272,M.soffit],[7.467,.216,.938,.294,M.sandstone],
  [7.615,.124,1.02,.345,M.sandstone]]){
   box(p,m,0,y,0,w,h,d);
 }
}
// Carry each projecting sculpture terrace on a vaulted undercroft.
// Reuse the garden's voussoirs and stone courses at a lower spring line.
export function terraceBase(root,s){
 const h=5.456,low=h/ledge,half=8.977;
 const bay=node(root,38.5*s,0,-17.624);
 const arch=node(bay);arch.scale.y=low;
 const piers=[-half,-half/3,half/3,half];
 for(let i=1;i<piers.length;i++)loggiaBay(arch,piers[i-1],piers[i]);
 eaves(bay,h,half*2+.391,.766,false);
 const side=node(root,s*(38.5-half),0,-14.963,PI/2);
 const end=node(side);end.scale.y=low;
 loggiaBay(end,-2.661,2.661);
 eaves(side,h,5.386,.797,false);
 for(const x of piers){
    const pillar=node(bay,x,0,0);
    for(const [y,w,t,m] of [[.121,.947,.261,M.sandstone],[.312,.835,.138,M.soffit],
       [1.4,.647,2.191,M.courses],[2.44,.794,.078,M.soffit],[2.556,.831,.185,M.sandstone],[2.67,.956,.097,M.sandstone]]){
       box(pillar,m,0,y,0,w,t,w);
    }
 }
 box(bay,M.courses,0,-1.911,3.15,18.968,3.773,7.518);
 box(bay,M.sandstone,0,-.094,3.179,19.044,.19,7.61);
 box(root,M.courses,38.5*s,2.958,-12.058,19,5.998,.702);
 box(root,M.courses,47.724*s,2.953,1,.402,5.993,26.1);
 // Engaged stone pilasters frame the garden face of the upper arch.
 const front=node(root,0,6,-12.484);
 for(const x of [29.829,34.751,42.249,47.171])engagedPier(front,s*x,0);
 eaves(node(front,38.5*s,0,0),7.728,18.5,.48,false);
}

export function gardenFront(root){
 door(root,-20,18,2.92);door(root,20,18,2.92);
 door(root,-4.4,13.2,5.436);
 // The solid east return meets the column line. Deepen both the
 // masonry and its walking footprint, so the west entrance stays open.
 const wall=node(root,6.6,0,-13.839);
 box(wall,M.courses,0,4.312,.771,8.8,8.62,1.74);
 block(6.6,-13.068,8.8,1.74,0,'front');
 box(wall,M.soffit,0,.198,-.146,8.8,.394,.188);
 box(wall,M.sandstone,0,.426,-.159,8.8,.099,.231);
 for(const x of [-28.536,-23.891,-15.967,-11.601,-10.462,15.967,23.891,28.536]){
    engagedPier(root,x,-12.539);
 }
 box(wall,M.sandstone,0,.493,-.13,8.8,.042,.195);
 eaves(node(root,0,0,-12.132),8.682,57.94,.736);
 const glass=transomGlass();
 thermalWindow(root,-20,4.31,glass);
 thermalWindow(root,20,4.91,glass);
}
