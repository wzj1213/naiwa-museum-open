import * as T from 'three';
import {box,plane,mesh,ring,shadow,cyl,node,geo,PI,TAU,ball,line,V,std,materials as M,patch,paintTex,plain} from './fabric.js';
import {additions,wing} from './rooms.js';
import {canvas} from './base.js';
import {posy} from './botany.js';
import {post} from './layout.js';
import {works,halls} from './collection.js';

const {sin,cos,min,abs}=Math;
const colours={
 lantern:0xffedcc, rose:0xecd1cb, barrel:0xe6dfc7, glass:0xd6e6dc,
 paper:0xfff2d8, stars:0xb6cedd, crown:0xe4c5b6, studio:0xcee0df
};
const goldRim=(p,y,r,width,m=M.brass)=>{
 const lip=ring(p,m,0,y,0,r,width,TAU,112);lip.rotation.x=PI/2;lip.castShadow=false;return lip;
};
// One engraved inscription over each passage, seen from both approach paths.
const names=new Map();
function inscription(p,room,y,z,width=3.62){
 if(!names.has(room)){
   const c=canvas(880,146),g=c.getContext('2d');
   const name=halls[room];
   g.textAlign='center';g.textBaseline='middle';g.fillStyle='#583b21';
   g.font='560 81px Inscription';g.fillText(name.roman,137,73,182);
   g.fillStyle='#ac823e';g.fillRect(266,25,3,94);
   g.font='620 90px Palace,serif';g.fillStyle='#37261a';
   g.fillText(name.name.split('').join(' '),559,73,531);
   const label=plain(0xfff9f3,{map:paintTex(c),transparent:true,alphaTest:.33,depthWrite:false});
   label.userData.plaque=true;names.set(room,label);
 }
 plane(p,names.get(room),0,y,z,width,width*146/880);
}
function door(root,x,z,yaw,behind,ahead,portal,entry=false){
 const span=entry?4.26:5.28;
 portal(root,x,z,24,yaw,span,null,8.6,entry?6.55:6.73);
 for(const side of [-1,1]){
   const q=node(root,x,0,z,yaw+(side<0?PI:0));
   const dest=side<0?ahead:behind;
   const plateW=entry?4.45:3.96;
   box(q,M.ledge,0,7.538,.49,plateW,.86,.10);
   box(q,M.white,0,7.541,.55,plateW-.052,.795,.054);
   box(q,M.brass,0,7.118,.511,plateW+.02,.022,.105);
   inscription(q,dest,7.534,.584,plateW-.25);
   // Bronze springers and impost blocks mark the width of the clear aisle.
   for(const s of [-1,1]){
     box(q,M.ledge,s*(span*.5+.126),.343,.507,.319,.682,.152);
     box(q,M.brass,s*(span*.5+.126),.66,.521,.326,.043,.156);
   }
 }
}
// A constellation hung from the lantern. Use baked rings and individually
// modelled planets so the orbits have depth from any of the four entries.
function armillary(p,height){
 const q=node(p,0,height,0,-.482);
 const satin=std(0xd8ab62,.306,.724,{emissive:0xdc8438,emissiveIntensity:.28});
 const opal=std(0xfff3dd,.337,.07,{map:M.white.map,emissive:0xffd79c,emissiveIntensity:.78});
 const r=1.967;
 for(const side of [-1,1]){
   const b=node(q,0,0,0,side*.544);
   ring(b,satin,0,0,0,r,.024,TAU,88);
 }
 line(q,satin,V(0,-2.17,0),V(0,3.05,0),.022);
 for(const s of [-1,1]){
   cyl(q,M.gold,0,s*1.97,0,.088,.088,.153,20);
   ball(q,M.brass,0,s*2.087,0,.082);
 }
 ball(q,opal,0,0,0,.64,.64,.64,48);
 const system=node(q);
 system.rotation.x=1.218;system.rotation.z=.25;
 for(const [radius,angle,size,metal] of [[1.175,.694,.138,M.lapis],[1.485,3.97,.155,M.gold],[2.35,5.25,.252,opal],[3.39,2.94,.32,M.lapis]]){
   ring(system,satin,0,0,0,radius,.021,TAU,104);
   const sphere=node(system,cos(angle)*radius,sin(angle)*radius,0);
   ball(sphere,metal,0,0,0,size,size,size,24);
   if(radius>3)ring(sphere,M.gold,0,0,0,.526,.036,TAU,56).rotation.x=.426;
 }
 ring(system,satin,0,0,0,2.504,.047,TAU,112);
 for(let k=0;k<60;k++){
   const tip=node(system);tip.rotation.z=k*TAU/60;
   const major=k%5===0;
   box(tip,M.brass,2.437,0,0,.145,major?.044:.021,.022);
   if(major)ball(tip,M.candle,2.507,0,0,.043,.043,.043,10);
 }
 for(let i=0;i<3;i++){
   const theta=i*TAU/3;
   const x=1.762*cos(theta),z=1.762*sin(theta);
   const a=new T.Vector3(x,z,0).applyEuler(system.rotation).multiplyScalar(2.508/1.762);
   line(q,M.brass,a,V(x,3.02,z),.011,6);
 }
}
// Slim brass shades over the principal pictures. The underside alone
// emits light, leaving the moulding and gilt edges legible at night.
function pictureLight(root,x,z,y,turn,width){
 const q=node(root,x,y,z,turn),len=Math.min(width*.541,2.92);
 for(const s of [-1,1]){
   const pin=s*len*.307;
   box(q,M.bronze,pin,.028,.028,.125,.183,.105);
   line(q,M.brass,V(pin,.059,.08),V(pin,.145,.508),.023,9);
   line(q,M.brass,V(pin,.145,.508),V(pin,.052,.618),.023,9);
   ball(q,M.brass,pin,.145,.508,.034,.034,.034,10);
   cyl(q,M.brass,s*len*.5,0,.618,.081,.081,.052,16).rotation.z=PI*.5;
 }
 const hood=node(q,0,0,.618);
 hood.rotation.x=.35;
 cyl(hood,M.brass,0,0,0,.066,.066,len,16).rotation.z=PI*.5;
 box(hood,M.bronze,0,-.038,0,len,.064,.142);
 box(hood,M.candle,0,-.072,0,len-.092,.013,.092);
}
// A radial lantern with stone ribs and a real opening. The painted
// soffit never spans the aperture, so the moving sky shines through.
function lantern(root,room){
 const {x,z,vault}=room,skies=vault==='stars',flower=vault==='rose';
 const p=node(root,x,9.256,z),r=skies?7.19:flower?4.2:5.65,R=9.64;
 const bands=flower?20:skies?24:16;
 const cap=geo('pendant-ceiling',()=>patch(128,3,(u,v)=>{
   const a=u*TAU,c=cos(a),s=sin(a),reach=12.026/Math.max(abs(c),abs(s)),q=R+(reach-R)*v;
   return [c*q,0,s*q,.91-.108*v,.11*q*c,.11*q*s];
 }));
 mesh(p,cap,M.stucco);
 const bowl=patch(bands*10,16,(u,v)=>{
   const a=u*TAU,step=.5+.5*cos(a*bands),bend=Math.sin(v*PI/2);
   const dist=R+(r-R)*v;
   const groove=sin(v*PI)*step;
   return [cos(a)*dist,2.62*bend-.127*groove,sin(a)*dist,.96-.116*groove,u*8,v];
 });
 const fill=M.stucco.clone();fill.color.set(skies?0x41637f:flower?0xffdfd3:0xffefd9);
 mesh(p,bowl,fill);
 for(const [y,w,t,mat] of [[.002,R,.135,M.white],[.075,R-.216,.038,M.brass],[2.581,r+.16,.046,M.brass],[2.61,r,.145,M.white],[2.82,r+.013,.054,M.gold]])
   goldRim(p,y,w,t,mat);
 const opening=mesh(p,geo('drum-'+r,()=>patch(122,1,(u,v)=>[cos(TAU*u)*r,2.6+.22*v,sin(TAU*u)*r,.914,u*14,v])),M.stucco);
 opening.castShadow=false;
 const rib=geo('rib-'+r,()=>patch(16,4,(u,v)=>{
   const h=PI*.5*u,dist=R+(r-R)*u,t=(v-.5)*PI;
   return [dist,2.62*sin(h)-.126*sin(PI*u)-.058*cos(t),.076*sin(t),.96];
 }));
 for(let i=0;i<bands;i++){
   const q=node(p,0,0,0,i*TAU/bands);
   mesh(q,rib,skies?M.gold:M.white).castShadow=false;
 }
 if(flower||skies){
    if(skies){
       goldRim(p,2.835,.169,.041,M.brass);
       for(const s of [-1,1]){
          box(p,M.brass,0,2.828,s*r*.1225,.049,.058,r*.245);
          box(p,M.brass,s*r*.1225,2.828,0,r*.245,.058,.049);
       }
       armillary(p,-.192);
    }
    // Brass radial glazing bars, with a small central open rosette.
    goldRim(p,2.83,r*.245,.041,M.brass);
    for(let i=0;i<bands/2;i++){
       const d=node(p,0,0,0,i*TAU*2/bands);
       box(d,M.brass,r*.624,2.83,0,r*.76,.064,.057);
    }
 }
}
function skylight(root,r){
 const p=node(root,r.x,9.25,r.z),paper=r.vault==='paper',a=paper?5.7:6.77,b=paper?7.6:5.02;
 for(const s of [-1,1]){
    box(p,M.white,s*(6+a*.5),.102,0,12.04-a,.22,24.02);
    box(p,M.white,0,.102,s*(6+b*.5),2*a,.22,12.04-b);
    const mat=paper?M.wood:M.ledge;
    for(const [y,t,offset] of [[-.028,.13,0],[.194,.229,.008],[.38,.077,.02]]){
      box(p,mat,s*(a+offset),y,0,t,t,2*b+t);
      box(p,mat,0,y,s*(b+offset),2*a+t,t,t);
    }
 }
 for(let j=-3;j<=3;j++){
    box(p,paper?M.wood:M.brass,j*a/4,.192,0,.056,.09,2*b);
    box(p,paper?M.wood:M.brass,0,.197,j*b/4,2*a,.072,.048);
 }
 if(paper)for(const s of [-1,1]){
    for(let i=-3;i<=3;i++)box(p,M.ledge,s*(6+a*.5),-.024,i*3,12-a,.055,.155);
 }
}
// Two low stone garden pots follow the turn from the rose room
// to the harvest paintings. Neither projects into a viewing position.
function roses(root,x,z,k,seed){
 const q=node(root,x,0,z,seed);q.scale.setScalar(k);
 post(x,z,.624*k,'plant');
 shadow(q,0,.018,0,2.954,2.954);
 shadow(q,0,.021,0,1.83,1.83,M.contact);
 const profile=[[.45,0],[.482,.044],[.482,.101],[.458,.142],[.407,.195],[.415,.263],
   [.488,.346],[.538,.481],[.574,.698],[.582,.901],[.61,.913],[.615,.957],[.58,.99],[.523,.99],[.505,.83]];
 const pot=geo('rosePot',()=>patch(76,profile.length-1,(u,v)=>{
   const [radius,y]=profile[Math.round(v*(profile.length-1))],theta=u*TAU;
   const r=radius+.013*sin(18*theta)*sin(PI*v);
   return [sin(theta)*r,y,cos(theta)*r,.81+.16*y+.08*sin(18*theta),2*u,v];
 }));
 mesh(q,pot,M.shell).castShadow=true;
 goldRim(q,.909,.596,.017);
 cyl(q,M.wood,0,.847,0,.502,.5,.02,26);
 posy(q,0,.941,0,.912,seed);
}
function dress(root,room,column,galleryRoof){
 const {vault,x,z}=room;
 const tint=M.wall.clone();tint.color.set(colours[vault]);
 const panels=node(root,x,0,z);
 for(let side=0;side<4;side++){
   const wall=room.walls[side],pass=wall.length!==3,face=pass?.477:.2015;
   const q=node(panels,0,0,0,-side*PI/2);
   const front=-12+face;
   // Plaster fields end at the reveal. A narrow upper rail throws
   // a shadow; only a single gilt line runs around each bay.
   for(const sign of pass?[-1,1]:[0]){
     const gap=z===42&&side===0?2.49:3.02;
     const off=sign*(11.51+gap)*.5,len=pass?11.51-gap:23.02;
     plane(q,tint,off,4.108,front+.012,len,7.591);
     box(q,M.ledge,off,.407,front+.035,len,.198,.082);
     box(q,M.white,off,.542,front+.04,len,.067,.106);
     box(q,M.brass,off,.594,front+.038,len,.018,.093);
     box(q,M.ledge,off,7.972,front+.045,len,.115,.106);
     box(q,M.brass,off,7.881,front+.042,len,.028,.066);
   }
   if(!pass){
     for(const s of [-1,1])column(root,x+cos(side*PI/2)*s*4.05+sin(side*PI/2)*11.26,
        z+sin(side*PI/2)*s*4.05-cos(side*PI/2)*11.26,8.6,.323);
   }
 }
 for(const a of [-1,1])for(const b of [-1,1]){
   const post=node(panels,a*11.29,0,b*11.29);
   box(post,M.white,0,4.28,0,.614,8.56,.614);
   for(const [y,h,d,m] of [[.139,.276,.948,M.ledge],[.39,.213,.806,M.white],[.54,.042,.757,M.brass],[8.34,.202,.79,M.ledge],[8.507,.136,.94,M.ledge]])
     box(post,m,0,y,0,d,h,d);
   shadow(post,0,.016,0,2.68,2.68);
 }
 if(vault==='rose'){
   roses(root,x-10.327,z+10.046,1.135,244);
   roses(root,x+10.07,z-10.283,.996,302);
 }
 if(['rose','stars','lantern'].includes(vault))lantern(root,room);
 else if(['paper','studio'].includes(vault))skylight(root,room);
 else galleryRoof(root,x,z,24,24,vault==='glass'?3.5:4.67,vault==='crown'?PI/2:0,
      vault==='glass'?'glass':vault==='crown'?'fresco':'plain');
}
export function salons(root,{portal,column,painting,galleryRoof}){
 // Sharing every internal wall and threshold avoids coincident surfaces.
 for(const s of [-1,1]){
   const left=s<0;
   door(root,s*12,30,0,3,left?5:12,portal,true);
   portal(root,s*36,30,24,0,0);
   for(const v of [12,36])portal(root,s*v,78,24,0,0);
   for(const v of [42,66])portal(root,s*48,v,24,PI/2,0);
 }
 for(const [i,x] of [-36,-12,12,36].entries()){
    door(root,x,54,0,[6,5,12,11][i],i+7,portal);
 }
 for(const z of [42,66]){
    const rooms=z===42?[6,5,12,11]:[7,8,9,10];
    for(let i=0;i<3;i++)door(root,-24+i*24,z,PI/2,rooms[i],rooms[i+1],portal);
 }
 for(const room of wing)dress(root,room,column,galleryRoof);
 for(const {key,x,z,quarter,hall,feature,pair} of additions){
    const ratio=works.find(w=>w.id===key).aspect;
    const maxWidth=hall<5?4.25:pair?2.48:feature?6.78:5.44;
    const height=hall<5?3.47:pair?3.59:feature?4.29:ratio<1?3.78:3.63;
    const w=min(maxWidth,ratio*height);
    const middle=1.173+w/ratio*.5+(ratio>1.62&&!feature?.19:.035);
    painting(root,key,x,z,middle,w,quarter*PI/2,hall<5?.266:.248);
    if(feature)pictureLight(root,x,z,middle+w/ratio*.5+.445,quarter*PI/2,w);
 }
}
