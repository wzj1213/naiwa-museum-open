import * as T from 'three';
import {castMetal,soften,inlay} from './casting.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {materials as M,TAU,PI,V,mesh,node,ball,ring,box,cyl,line,patch,plane,std,plain,shadow,sweep} from './fabric.js';
import {takeGLB,takeBuffer} from './base.js';
const {sin,cos,pow,abs,max,sqrt}=Math;

// A tapered carving swept along a spine, with extra channels for surface folds.
function carved(p,mat,coords,radii,sections=30,round=16,ratio=1){
 const path=new T.CatmullRomCurve3(coords.map(t=>V(...t)),false,'catmullrom',.46);
 const frames=path.computeFrenetFrames(sections,false);
 const shape=patch(round,sections,(u,v)=>{
   const i=Math.round(v*sections),f=v*(radii.length-1),j=Math.min(radii.length-2,Math.floor(f));
   const r=T.MathUtils.lerp(radii[j],radii[j+1],f-j);
   const point=path.getPointAt(v).addScaledVector(frames.normals[i],r*cos(TAU*u)).addScaledVector(frames.binormals[i],r*ratio*sin(TAU*u));
   return [...point.toArray(),.76+.24*sin(PI*v),u,v];
 });
 return mesh(p,weldSeam(shape,round,sections),mat);
}
function wing(p,side){
 // The long primaries fan out from the wrist. Each row of coverts overlaps
 // only the roots of the preceding row and follows the same curved vane.
 const curve=new T.CatmullRomCurve3([[1.035,.953],[1.59,1.143],[2.215,1.496],[2.843,1.982],[3.433,2.608],
    [3.858,3.247],[4.107,3.838],[4.168,4.395]].map(([x,y])=>V(x,y,0)));
 function feather(u,row,index,front,end,wide,sections,slices){
   const tip=curve.getPointAt(u);
   const a=.787+1.464*pow(u,1.116)-row*.068;
   const b=2.583+.83*(1-pow(1-u,1.78))+.06*row;
   const dx=tip.x-a,dy=tip.y-b,l=Math.hypot(dx,dy);
   // Stronger sweep on the longest feathers. Individual ends are offset
   // slightly so two adjacent tiers never share the same silhouette.
   const bend=-.139-.071*cos(6.23*u+.67)-.115*u;
   const rake=.047*cos(index*8.25+.6);
   const spread=wide*(1.+.105*sin(u*16.+row*6.8)+.06*sin(index*7.27));
   const sideCut=sin(1.671*index+row*4.75);
   function points(s,v){
     const t=end*v,theta=TAU*s;
     const h=cos(theta),shade=sin(theta);
     const bow=bend*sin(PI*t)-.047*sin(TAU*t)*u;
     const rate=PI*bend*cos(PI*t)-TAU*.047*cos(TAU*t)*u;
     const tx=dx-dy*rate/l,ty=dy+dx*rate/l,len=Math.hypot(tx,ty);
     const x=a+dx*t-dy*bow/l,y=b+dy*t+dx*bow/l;
     let shape=pow(max(0,sin(PI*pow(v,.79))),.558);
     if(row<2){
       const barbs=abs(v-.729-.122*sideCut);
       shape*=1.-.079*(1.-T.MathUtils.smoothstep(barbs,0,.044))*pow(max(0,h),8);
     }
     const w=h*spread*(1.+.115*h)*shape;
     const spine=pow(abs(shade),19);
     const z=-.435-.149*u-.33*u*u*t-.077*t+front*(row*.115-.046*sin(t*PI)+rake*t*.54);
     const relief=shade*shape*spread*(.339+.145*spine+.050*(1.-v));
     const height=z+relief+front*w*(.212+.035*sin(u*11.));
     const light=.636+.393*v+.045*spine-.076*pow(abs(h),3);
     return [side*(x-ty*w/len),y+tx*w/len,height,light,.5+h*.5,v];
   }
   const g=patch(slices,sections,points,side<0);
   weldSeam(g,slices,sections);
   mesh(p,g,M.quill);
 }
 // The shoulder is a single convex band under the small feathers.
 const shoulder=[[.717,2.426,-.448],[1.155,2.928,-.481],[1.522,3.304,-.523],[1.99,3.476,-.533],[2.50,3.572,-.623],[3.006,3.681,-.708],[3.485,3.877,-.822]].map(([x,y,z])=>[side*x,y,z]);
 carved(p,M.model,shoulder,[.197,.308,.303,.224,.17,.084,.002],53,20,1.06);
 for(const [row,count,len,width,n,r] of [[0,17,1,.238,27,20],[1,16,.702,.207,20,16],[2,15,.486,.165,17,16],[3,14,.325,.14,15,14]]){
   for(let i=0;i<count;i++){
     const u=(i+.265*(row%2))/(count-.98+.37*(row%2));
     const v=len*(1.+.019*cos(4.8*i+row*.2));
     feather(u,row,i,1,v,width,n,r);
     if(row===1||row===2)feather(u,row,i,-1,v,width,14,14);
   }
 }
}
// Close the shading seam of a periodic surface. The UV split remains
// intentional so its material coordinate can cover one full revolution.
export function weldSeam(g,w,h){
 const n=g.attributes.normal;
 const q=V(),p=V();
 for(let j=0;j<=h;j++){
   const a=j*(w+1),b=a+w;
   q.fromBufferAttribute(n,a);p.fromBufferAttribute(n,b);q.add(p).normalize();
   n.setXYZ(a,q.x,q.y,q.z);n.setXYZ(b,q.x,q.y,q.z);
 }
 return g;
}
function aureole(p,y,z,r){
 // A gilt ring with twelve engraved marks, suspended above the shoulders.
 const a=node(p,0,y,z);
 const bronze=std(0xe8ad58,.224,.81,{emissive:0xffb142,emissiveIntensity:.29});
 const gilt=std(0xffdda3,.21,.65,{emissive:0xffc263,emissiveIntensity:1.14});
 const enamel=plain(0xffffff);enamel.color.setRGB(5.76,3.66,1.18);
 const veil=M.light.clone();veil.color.setRGB(1.63,.803,.255);veil.opacity=.39;
 const center=plane(a,veil,0,0,-.10,4.91,4.91);center.renderOrder=1;
 for(const [radius,w,d,mat] of [[r-.11,.014,0,gilt],[r,.051,.0,bronze],[r,.019,.046,enamel],[r,.017,-.046,enamel],[r+.122,.011,.014,gilt]]){
   ring(a,mat,0,0,d,radius,w,TAU,184);
 }
 for(let i=0;i<12;i++){
   const q=node(a);q.rotation.z=i*TAU/12;
   if(i%3===0){
     const high=i===0?.283:.168;
     const star=node(q,0,r+.157,.019);
     for(const sign of [-1,1]){
       line(star,gilt,V(),V(.088*sign,0,0),.038,5,.001);
       line(star,gilt,V(),V(0,sign*high,0),.036,5,.001);
     }
     ball(star,enamel,0,0,0,.039,.05,.045,16);
     if(i===0)plane(star,M.shine,0,0,0,.48,.48);
   }else{
     ball(q,bronze,0,r+.122,.008,.04,.04,.025,12);
     ball(q,enamel,0,r+.122,.019,.023,.021,.021,10);
   }
   for(let j=-2;j<=2;j++){
     const mark=node(q);mark.rotation.z=j*.04363;
     line(mark,gilt,V(0,r-.102,.01),V(0,r-(j===0?.028:.065),.005),.007,6,.003);
   }
 }
}
function cloak(p){
 const bank=(a,theta,n)=>pow(.5+.5*cos(a-theta),n);
 const smooth=T.MathUtils.smoothstep;
 function sample(u,t){
   const a=(u-.5)*TAU;
   const s=bank(a,1.455,4.67),tuck=bank(a,-1.94,4.71);
   const fall=.685+2.022*s+.757*tuck+.477*bank(a,3.26,5.4)
        +.026*sin(7.*a+.616)+.039*cos(4.*a+.11);
   // Separate pleats descend vertically near the base, then gently
   // turn as the weight of the mantle runs across the torso.
   const low=1.-smooth(t,.012,.871),beside=bank(a,.92,5.51)+tuck;
   const v=t+.352*t*(1-t)*sin(2.*a+.517)+.195*t*(1-t)*cos(3.*a+2.38*t);
   const foldRadius=.824+.178*cos(a*3.-.612)+.114*cos(a*5.);
   const seam=.18*sin(3.*a+t*2.64)+.112*sin(4.*a-1.76*t)+.126*beside*sin(6.*a+1.36*t);
   const phase=TAU*(3.89*t+.037*sin(7.*a+8.3*t)+.451*t*(1.-t)*sin(4.*a+5.*t)+seam);
   const arch=.5-.5*cos(phase+.45*sin(phase+.22));
   const twist=a-.17*t+.213*sin(a+.41)*t+.106*sin(4.*a+3.1*t);
   const q=13.*twist+1.24*cos(4.*a-4.61*t)+.75*sin(7.*a+6.2*t);
   const flutes=.66*cos(q+.694*sin(q+.26))+.236*sin(21.*twist-2.41*t)+.176*cos(27.*twist+.8*t);
   const drape=sin(PI*t);
   const gathering=sin(5.*a-2.52*t+.226*cos(11.*twist))*.044+.032*sin(8.*a+4.2*t);
   const hem=smooth(t,.911,1.);
   const y=fall*v-.062+.069*t+drape*gathering*.846+.021*sin(phase)*drape*foldRadius+.053*sin(PI*smooth(t,.855,1.))-.018*hem;
   const fit=1.536-.172*(y-1.176)**2+.119*s*smooth(y,1.527,2.396);
   const crest=sin(PI*smooth(t,.85,1.));
   const strength=.68+.32*sin(2.*a+8.*t);
   const lip=.056*crest+.002*smooth(t,.84,.91);
   const radius=fit+.165+.315*pow(1.-t,2.7)+gathering
       +(.126*low+.016*beside)*flutes+.034*low*sin(12.*a-9.*t)+.039*sin(4.*a-4.76*t)
       +(.119+.113*strength)*foldRadius*(arch-.49)*drape+.022*drape*sin(14.*twist+7.*t)
       +.038*sin(phase*1.8+4.*a)*drape
       +lip-.39*hem;
   const r=radius;
   const detail=.769+.196*(arch-.32)*drape+.131*flutes*low+.16*crest;
   return [r*sin(a),y,.955*r*cos(a),detail,3*u,t];
 }
 mesh(p,weldSeam(patch(324,142,sample),324,142),M.silk);
}
export let carving;
function prayingArms(root,data){
 const [count,n]=new Uint32Array(data,0,2);
 const coords=new Uint16Array(data,8,3*count),tris=new Uint16Array(data,8+6*count,n);
 for(const side of [-1,1]){
   const g=new T.BufferGeometry();
   const p=Float32Array.from(coords,(v,i)=>(v/16384-.5)*(i%3?1:side));
   const ids=tris.slice();
   if(side<0)for(let i=0;i<n;i+=3){const tmp=ids[i];ids[i]=ids[i+1];ids[i+1]=tmp}
   g.setAttribute('position',new T.BufferAttribute(p,3));
   g.setIndex(new T.BufferAttribute(ids,1));
   g.setAttribute('uv',new T.BufferAttribute(new Float32Array(count*2),2));
   g.setAttribute('color',new T.BufferAttribute(new Float32Array(count*3).fill(.98),3));
   g.computeVertexNormals();
   if(side===1)carving=g;
   mesh(root,g,M.model);
 }
}
function marbleLight(root,coverage){
 if(!coverage)return;
 const mask=new Uint8Array(coverage);
 let offset=0;
 root.traverse(m=>{
   if(!m.isMesh||![M.model,M.quill,M.silk].includes(m.material))return;
   const col=m.geometry.attributes.color;
   if(!col)return;
   for(let i=0;i<col.count;i++){
     const sky=mask[offset++]/255*1.19;
     const lit=.246+.854*pow(sky,.815);
     const tone=.20+.80*col.getX(i);
     const value=lit*tone;
     col.setXYZ(i,value,value*(.967+.033*sky),value*(.943+.057*sky));
   }
 });
 if(offset!==mask.length)throw Error('Sculpture geometry changed. Run node tools/bake-relief.mjs before building.');
}
export function makeAngel(root,hands=takeBuffer('prayer.bin'),coverage=takeBuffer('relief.bin')){
 const p=node(root);
 const profile=new T.CatmullRomCurve3([
   V(.10,-.04,0),V(1.12,.07,0),V(1.39,.47,0),V(1.52,1.1,0),V(1.41,1.76,0),
   V(1.18,2.32,0),V(1.04,2.76,.072),V(.954,3.22,.117),V(.926,3.43,.138),V(.817,3.755,.177),V(.61,4.016,.19),V(.31,4.158,.2),V(0,4.199,.2)
 ]);
 const body=patch(106,92,(u,v)=>{
   const {x:r,y,z}=profile.getPoint(v),a=TAU*u;
   const h=Math.exp(-((y-3.42)**2)/.035);
   const muzzle=h*.159*pow(max(0,cos(a)),5);
   const ao=1-.33*Math.exp(-((y-1.67)**2)/.12)*max(0,cos(a))-.17*Math.exp(-((y-.68)**2)/.06);
   return [r*sin(a),y,z+r*.91*cos(a)+muzzle,ao,u*2.4,v*1.5];
 });
 mesh(p,weldSeam(body,106,92),M.model);
 const iris=std(0xb2bf7b,.26,.045), pupil=std(0x120e0a,.076,.235),mouth=std(0x3f291c,.62),glint=plain(0xfffdfa);
 glint.color.setScalar(2.1);
 iris.userData.gem='iris';pupil.userData.gem='onyx';
 for(const side of [-1,1]){
   const eye=node(p,.505*side,3.745,.768,.57*side);
   eye.rotation.x=-.35;
   ball(eye,iris,0,0,0,.262,.239,.114,44);
   ball(eye,pupil,-.022*side,.015,.066,.175,.169,.098,44);
   ball(eye,glint,-.067,.082,.154,.031,.027,.012,10);
   ball(eye,glint,.066,.019,.156,.012,.011,.01,8);
   wing(p,side);
 }
 sweep(p,mouth,[[-.342,3.406,.995],[-.26,3.401,1.077],[-.157,3.398,1.114],[0,3.397,1.137],[.157,3.398,1.114],[.26,3.401,1.077],[.342,3.406,.995]],.026,36,9);
 cloak(p);
 prayingArms(p,hands);
 aureole(p,3.797,-.667,1.291);
 marbleLight(p,coverage);
}
// Turn the base as one continuous profile, including the bevels which
// catch the grazing light at the rim. The flutes die into both collars.
function plinth(p,r,h,water){
 const profile=[
  [.047,.866,0,.31],[.062,.899,0,.4],[.088,.927,0,.59],[.118,.949,0,.67],
  [.129,.949,0,.78],[.146,.941,0,.735],[.161,.933,0,.71],[.182,.93,.39,.79],
  [.223,.93,1,.9],[.776,.93,1,.96],[.817,.93,.44,.85],[.837,.933,0,.71],
  [.85,.941,0,.747],[.864,.955,0,.91],[.879,.963,0,1],
  [.89,.965,0,.986],[.977,.965,0,.98],[.99,.961,0,1],[1,.955,0,.995]
 ];
 const count=water?156:Math.round(r*62);
 const steps=count*7, rows=profile.length-1;
 const g=patch(steps,rows,(u,v)=>{
    const [y,w,reeds,ao]=profile[Math.round(v*rows)];
    const t=u*TAU;
    const relief=.5+.5*cos(count*t);
    const bevel=reeds*pow(relief,.692);
    const radius=r*w-.0157*bevel;
    const shade=ao*(1-.264*bevel);
    return [radius*sin(t),h*y,radius*cos(t),shade];
 });
 mesh(p,weldSeam(g,steps,rows),M.shell).castShadow=true;
 cyl(p,M.white,0,h-.006,0,.955*r,.955*r,.012,176);
 cyl(p,M.bronze,0,h*.036,0,r*.879,r*.877,.071*h,144);
 for(const [y,offset,d,m] of [[.086,.929,.011,M.brass],[.139,.946,.008,M.brass],[.846,.941,.009,M.gold],[.882,.961,.010,M.brass]]){
   const bead=ring(p,m,0,h*y,0,r*offset,d,TAU,164);
   bead.rotation.x=PI/2;bead.castShadow=false;
 }
 if(water){
    ring(p,M.gold,0,h+.0002,0,r*.918,.004,TAU,160).rotation.x=PI/2;
    shadow(p,0,.022,0,r*2.52,r*2.52,M.contact);
 }else{
    shadow(p,0,.021,0,r*2.96,r*2.96,M.contact);
    shadow(p,0,.022,0,r*3.73,r*3.73);
 }
 return h;
}
export function base(p,r,h,water=false){
 if(water||r>1)return plinth(p,r,h,water);
 const volume=cyl(p,M.white,0,h*.54,0,r*.954,r*.954,h*.886,116);
 volume.castShadow=true;
 for(const [y,bottom,top,depth,m] of [[.032,.897,.90,.064,M.dark],[.073,.909,.909,.033,M.brass],[.105,.94,.951,.036,M.ledge],[.973,.951,.948,.04,M.white],[.996,.942,.935,.008,M.ledge]]){
   const layer=cyl(p,m,0,h*y,0,top*r,bottom*r,h*depth,108);
   layer.castShadow=false;
 }
 ring(p,M.brass,0,.886*h,0,.955*r,.0098,TAU,104).rotation.x=PI*.5;
 shadow(p,0,.021,0,r*2.97,r*2.97,M.contact);
 shadow(p,0,.022,0,r*3.68,r*3.65);
 return h;
}
export async function importStudy(key,parent,h,stone){
 const gltf=await new GLTFLoader().parseAsync(takeGLB(key==='god'?'bronze':key),'');
 const obj=gltf.scene;
 const bounds=new T.Box3().setFromObject(obj,true),size=bounds.getSize(V()),center=bounds.getCenter(V());
 const scale=h/size.y;
 obj.scale.multiplyScalar(scale);
 obj.position.set(-center.x*scale,-bounds.min.y*scale-.027,-center.z*scale);
 if(key==='angel')obj.position.add(V(-.223,.084,-.61));
 obj.traverse(m=>{
   if(!m.isMesh)return;
   m.castShadow=m.receiveShadow=true;
   if(stone){m.material=M.sun}
   else{
     const pigment=m.material.map||m.material.emissiveMap;
     if(key!=='god')m.geometry=soften(m.geometry,key!=='frog');
     m.material=castMetal(key,pigment);
   }
 });
 parent.add(obj);
 if(!stone)inlay(parent,key);
 return obj;
}
