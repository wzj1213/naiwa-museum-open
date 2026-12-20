import * as T from 'three';
import {canvas} from './base.js';
import {geo,node,mesh,materials as M,patch,box,cyl,shadow,PI,TAU,V,std} from './fabric.js';
const {cos,sin,abs,max,min,pow}=Math;
const dice=seed=>()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
const green={};
// A small, mipmapped coverage mask for the individual sprays of scale
// foliage. The volume and the orientation of each branchlet remain 3D.
function needles(){
 const surface=canvas(256,512),ctx=surface.getContext('2d');
 const rnd=dice(567123);
 ctx.fillStyle='#000';ctx.fillRect(0,0,256,512);
 ctx.lineCap='round';
 function twig(x,y,u,v,w,light){
   const c=Math.min(255,Math.round(light));
   ctx.strokeStyle='rgb('+c+','+c+','+c+')';
   ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
 }
 // The mask follows the changing width of a shoot. Let the side shoots
 // fork well inside the tapered geometry so no flat cut edge is visible.
 const centre=t=>128+5.7*sin(t*8.77)*sin(PI*t);
 for(let i=0;i<32;i++)twig(centre(i/32),512-i*16,centre((i+1)/32),496-i*16,9.4-i*.216,232);
 for(const s of [-1,1])for(let j=0;j<21;j++){
   const start=.054+(j+.86*rnd())*.04;
   const t=start+(.102+.134*rnd())*min(1,2.31*(1.-start));
   const width=102*min(t/.476,(1.-t)/.524);
   const x=centre(start),y=512*(1.-start);
   const dx=s*width*(.58+.422*rnd()),dy=-512*(t-start);
   const l=Math.hypot(dx,dy);
   const sideX=-dy/l,sideY=dx/l;
   twig(x,y,x+dx,y+dy,5.1,215);
   for(let i=0;i<10;i++){
     const a=.08+.089*i;
     const fx=x+dx*a,fy=y+dy*a;
     for(const sign of [-1,1]){
       const r=(.067+.147*rnd())*(1.05-.561*a);
       const breadth=sign*(8.+11.*rnd())*(1.-.527*a)*min(1.,width/59);
       const ux=dx*r+sideX*breadth,uy=dy*r+sideY*breadth;
       twig(fx,fy,fx+ux,fy+uy,3.2+2.9*rnd(),193+62*rnd());
       twig(fx+ux*.36,fy+uy*.36,fx+ux*.847+sign*sideX*5.4,fy+uy*.847+sign*sideY*5.4,3.1,248);
     }
   }
 }
 const map=new T.CanvasTexture(surface);
 map.anisotropy=4;
 return map;
}
function plants(){
 if(green.spray)return;
 const twosided={vertexColors:true,side:T.DoubleSide};
 green.core=std(0x3d472d,.91,0,twosided);
 green.spray=std(0x7e8c51,.77,.008,{...twosided,alphaMap:needles(),alphaTest:.397,alphaToCoverage:true});
 green.core.userData.plant=true;
 green.ground=std(0x48452d,.91);
 green.meadow=std(0x9eae5e,.84,0,twosided);
 green.meadow.userData.plant=true;green.meadow.userData.fine=true;
 green.spray.userData.plant=true;green.spray.userData.fine=true;
 green.astrantia=std(0xffefd5,.59,.008,twosided);
 green.astrantia.userData.botanical=true;
 green.hedge=std(0x72944d,.93,0,twosided);
 green.hedge.userData.plant=true;green.hedge.userData.fine=true;
}
// Small clusters of tapered blades share a vertex buffer, not a texture card.
// Vertex colour encodes the shade of the woody centre and the open tips.
function folio(){
 const coords=[],tint=[],tex=[],idx=[];
 function blade(origin,direction,side,pigment,hue=0,broad=false){
    const k=coords.length/3;
    const mid=origin.clone().addScaledVector(direction,broad?.56:.34);
    const tip=origin.clone().add(direction);
    const r=pigment*(1.+hue),g=pigment,b=pigment*(1.-hue);
    function vertex(x,y,z,t,u,v){
       coords.push(x,y,z);tint.push(r*t,g*t,b*t);tex.push(u,v);
    }
    vertex(origin.x,origin.y,origin.z,.31,.5,0);
    vertex(mid.x+side.x,mid.y+side.y,mid.z+side.z,.72,1,broad?.56:.34);
    vertex(mid.x-side.x,mid.y-side.y,mid.z-side.z,.81,0,broad?.56:.34);
    vertex(tip.x,tip.y,tip.z,1.133,.5,1);
    idx.push(k,k+1,k+2,k+2,k+1,k+3);
 }
 function finish(){
    const g=new T.BufferGeometry();
    for(const [name,data,size] of [['position',coords,3],['color',tint,3],['uv',tex,2]]){
      g.setAttribute(name,new T.Float32BufferAttribute(data,size));
    }
    g.setIndex(idx);g.computeVertexNormals();return g;
 }
 return {blade,finish};
}
function twig(f,at,spread,col,rnd){
 const a=rnd()*TAU,hue=(rnd()-.5)*.44;
 for(let j=0;j<5;j++){
   const v=TAU*j/5+a;
   const h=spread*(.64+.604*rnd());
   const width=h*(.066+rnd()*.055);
   const bend=rnd()*.61;
   const direction=V(cos(v)*bend,1.-.46*bend,sin(v)*bend).multiplyScalar(h);
   const axis=V(-sin(v+.24),rnd()*.54-.27,cos(v+.24)).multiplyScalar(width);
   f.blade(at,direction,axis,col*(.75+rnd()*.47),hue);
 }
}
function spire(theta,t){
 const swell=sin(theta*7+3*t+2*sin(theta*5-36*t))*.065+.094*sin(theta*3+16*t);
 const tuft=.057*sin(49*t-3.*theta)+.056*sin(22.*t+5.*theta+1.8*sin(13.*theta));
 const fold=.028*sin(39*t+sin(theta*9+t*7)*2.);
 return .113*pow(max(0,sin(pow(t,.728)*PI)),.59)*(1.31-.674*t+swell+fold+tuft);
}
function twigs(){
 const f=folio(),rnd=dice(771);
 for(let i=0;i<3668;i++){
   const a=i*2.39996,t=rnd()*.994;
   const h=.023+.038*rnd()-.012*t,rad=spire(a,t);
   const x=cos(a),z=sin(a);
   const r=rad*(.811+.272*rnd());
   const root=V(x*r,t,z*r);
   const tint=(.479+.538*t)*(.467+rnd()*.826+.258*sin(9*a+64*t));
   const hue=rnd()*.36-.2+.22*t;
   const tilt=.33+rnd()*.637;
   const d=V(.452*x,tilt,.452*z);
   // The interior shoots are short. Paired sprays fan away from a
   // branchlet, preserving the irregular edges of individual boughs.
   for(let j=0;j<6;j++){
     const b=a+2.398*j;
     const l=h*(.776+rnd()*.528),offset=.229+.56*rnd();
     const climb=V(x*.44+offset*cos(b),tilt+.31*rnd(),z*.44+offset*sin(b)).multiplyScalar(l);
     const side=V(-sin(b),.49*cos(a+b),cos(b)).multiplyScalar(l*.241);
     const bud=root.clone().addScaledVector(d,h*(.088*j));
     f.blade(bud,climb,side,tint*(.88+.029*j+rnd()*.34),hue,true);
   }
 }
 return f.finish();
}
export function cypress(p,x,z,h){
 plants();
 const q=node(p,x,0,z,z+x*.28);
 const body=geo('cypressCore',()=>patch(40,36,(u,t)=>{
   const a=u*TAU,r=spire(a,t);
   return [r*cos(a)*.944,t,r*sin(a)*.944,.47+.297*t+.076*sin(a*25-31*t),u*3,t*3];
 },true));
 cyl(q,M.wood,0,.642,0,.104,.135,.71,10);
 const tree=mesh(q,body,green.core,0,.67,0);tree.scale.setScalar(h);tree.castShadow=true;
 const crown=mesh(q,geo('cypressFoliage',twigs),green.spray,0,.67,0);crown.scale.setScalar(h);
 shadow(q,0,.486,0,2.26,2.26,M.contact);
}
function hedge(q,x,z,size,rnd){
 const p=node(q,x,.461,z,rnd()*TAU);
 p.scale.set(size,size*(.73+.24*rnd()),size);
 const model=geo('boxwood',()=>{
   const f=folio(),r=dice(885);
   for(let i=0;i<418;i++){
     const a=i*2.39996,t=r()*.5*PI;
     const center=V(cos(a)*cos(t),sin(t),sin(a)*cos(t)).multiplyScalar(.745+r()*.143);
     const shoot=center.clone().multiplyScalar(.244);
     for(let j=0;j<5;j++){
       const b=a+j*2.113;
       const direction=V(cos(b)*.139,.178*r(),sin(b)*.113).add(shoot);
       const side=V(-sin(b)*.081,r()*.071,cos(b)*.085);
       f.blade(center,direction,side,(.67+.54*sin(t))*(.53+r()*.88),.32*r()-.18,true);
     }
   }
   return f.finish();
 });
 const g=geo('boxwoodHeart',()=>patch(25,11,(u,v)=>{
    const a=TAU*u,b=PI*v/2;
    return [cos(a)*cos(b)*.86,.86*sin(b),sin(a)*cos(b)*.86,.46+.16*v];
 },true));
 const core=mesh(p,g,green.core);core.castShadow=true;
 mesh(p,model,green.hedge);
}
function meadow(width,depth){
 const f=folio(),buds=folio(),r=dice(2277);
 const count=width*depth*112;
 for(let i=0;i<count;i++){
   const x=(r()-.5)*width,z=(r()-.5)*depth;
   const wave=.5+.25*sin(x*4.68+.83*sin(z*7.3))+.25*cos(z*5.-sin(x*4.37));
   const origin=V(x,.457,z);
   const shade=.535+.69*r()+.18*wave;
   const height=.069+.143*r()+.097*wave;
   twig(f,origin,height,shade,r);
   if(wave>.62&&r()<.167){
     const h=height*(1.+r()*.41);
     const pivot=V(x,.543+h,z);
     f.blade(origin,V(0,h+.122,0),V(.014,0,.01),1.29,.35);
     for(let j=0;j<6;j++){
       const a=j*TAU/6,l=.031+.016*r();
       buds.blade(pivot,V(cos(a)*l,l*r(),sin(a)*l),V(-sin(a)*.013,.004,cos(a)*.013),.63+r()*.58,.091,true);
     }
   }
 }
 return [f.finish(),buds.finish()];
}
const fields=new Map();
export function parterre(q,width,seed){
 plants();
 const rnd=dice(seed);
 box(q,M.soffit,0,.126,0,width,.252,8.25);
 box(q,M.courses,0,.318,0,width-.135,.204,8.11);
 box(q,M.sandstone,0,.423,0,width-.036,.079,8.205);
 box(q,green.ground,0,.454,0,width-.215,.044,8.012);
 if(!fields.has(width))fields.set(width,meadow(width-.232,7.99));
 const [grass,flowers]=fields.get(width);
 const field=mesh(q,grass,green.meadow);
 const heads=mesh(q,flowers,green.astrantia);
 if(seed%2===0)field.rotation.y=heads.rotation.y=PI;
 for(const s of [-1,1]){
    for(let i=-4;i<=4;i++){
      hedge(q,s*(width*.5-.59),i*.881,.45+rnd()*.21,rnd);
    }
    for(let i=-2;i<=2;i++){
      hedge(q,i*.881,s*3.512,.464+rnd()*.18,rnd);
    }
 }
}

// Only a small part of the gardens is visible through the arches. Add
// branches progressively while crossing the colonnade. Each geometry is
// distributed in random order, so the silhouette stays continuous.
export function gardenLOD(scene,small){
 const foliage=[],details=[],pollen=[];
 scene.traverse(o=>{
   if(!o.isMesh)return;
   const g=o.geometry;
   if(o.material.userData.fine&&g.index){
     // Instanced shrubs on opposite sides share buffers, but not their
     // visible draw ranges. Do not thin a nearby crown to match a far one.
     const part=new T.BufferGeometry();
     for(const [k,attribute] of Object.entries(g.attributes))part.setAttribute(k,attribute);
     part.setIndex(g.index);
     if(!g.boundingSphere)g.computeBoundingSphere();
     part.boundingSphere=g.boundingSphere;
     if(!g.boundingBox)g.computeBoundingBox();
     part.boundingBox=g.boundingBox;
     o.geometry=part;
     const bounds=new T.Box3().setFromObject(o);
     foliage.push({g:part,n:g.index.count,bounds});
   }
   if(o.material.userData.pollen){
     if(o.isInstancedMesh&&!o.boundingSphere)o.computeBoundingSphere();
     const bounds=new T.Box3().setFromObject(o);
     pollen.push({o,bounds,n:o.count||1});
   }
   if(g.userData.distant){
     if(o.isInstancedMesh&&!o.boundingSphere)o.computeBoundingSphere();
     const bounds=new T.Box3().setFromObject(o);
     const data=o.material.userData;
     const reach=data.botanical?(small?3.1:5.8):data.finish==='sculpture'||data.court?(small?7.6:11.38):small?6.8:9.67;
     details.push({obj:o,bounds,near:g,far:g.userData.distant,reach});
   }
 });
 return (eye,zoom=1,photo=false)=>{
   const scale=photo?1.85:zoom;
   for(const {g,n,bounds} of foliage){
     const dist=bounds.distanceToPoint(eye)/scale;
     const coverage=1.-T.MathUtils.smoothstep(dist,1.76,small&&!photo?8.89:13.5);
     const density=.049+(photo?.951:small?.434:.93)*coverage;
     g.setDrawRange(0,6*Math.floor(n*density/6));
   }
   for(const {o,bounds,n} of pollen){
     // The baby's breath and anthers are smaller than a pixel at this range.
     if(o.isInstancedMesh)o.count=bounds.distanceToPoint(eye)<12.5*scale?n:0;
   }
   for(const {obj,bounds,near,far,reach} of details){
     const distance=bounds.distanceToPoint(eye)/scale;
     if(distance<reach)obj.geometry=near;
     else if(distance>reach+.98)obj.geometry=far;
   }
 };
}
