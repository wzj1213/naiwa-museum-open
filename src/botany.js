import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {node,geo,patch,mesh,PI,TAU,V,ball,line,std} from './fabric.js';
const {sin,cos,sqrt,max,pow}=Math;
const randomSource=s=>()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296);
const palette={};
function surfaces(){
 if(palette.leaves)return;
 const surface=(color,options={})=>{
   const m=std(color,.57,.008,{vertexColors:true,side:T.DoubleSide,...options});
   m.userData.cast=true;m.userData.botanical=true;return m;
 };
 palette.stem=std(0x537142,.7);
 palette.leaves=[surface(0x586f32),surface(0x416448),surface(0x86986b),surface(0x315642)];
 palette.blooms=[surface(0xffede1),surface(0xff8092),surface(0xffb8a2),surface(0xca344f),surface(0xffdeb2),surface(0xfff8fc)];
 palette.lily=surface(0xfff9e7);palette.heart=std(0xfaca6a,.49,.045);
 palette.pips=std(0xfffaf2,.7,.01);
 palette.pips.userData.pollen=true;palette.heart.userData.pollen=true;
}
// Roses unfurl around a tight bud in five overlapping ranks. Subtle curls at
// the lip of each petal keep their silhouette irregular even from the back.
function roseGeometry(detail){
 const coarse=detail==='distant';
 const isFine=detail===true;
 const shape=geo('rosehead'+detail,()=>{
   const list=[],rnd=randomSource(421);
   for(let j=coarse?1:0;j<5;j++){
     const count=[4,5,6,7,8][j],r=[.17,.30,.49,.665,.85][j];
     const opening=[.1,.13,.26,.47,.73][j];
     for(let i=0;i<count;i++){
       const alpha=TAU*i/count+1.882*j+.19*rnd();
       const width=(1.74+.27*rnd())*PI/count;
       const tall=1.04-.072*j+rnd()*.11,phase=rnd()*TAU;
       const shape=patch(isFine?10:coarse?3:6,isFine?8:coarse?3:5,(s,t)=>{
          const u=s*2.-1.,edge=pow(Math.abs(u),2.8),f=t*t*t*t;
          const theta=alpha+width*u*(.38+.62*sin(t*1.87))-.37*(1.-t);
          const curl=f*(.068+.042*sin(5*u+phase))*(.3+.24*j);
          const rad=r*(.1+.89*sin((1.89-opening)*t))+.11*u*t+curl+opening*t*.145-.06*edge*t;
          const height=t*tall*(1.-.274*edge)+.038*sin(2.*u+phase)*t+.033*sin(8*u+phase)*f-.15*f*opening;
          const relief=.165+.82*pow(t,1.64)-.09*edge+.022*cos(12*u);
          return [cos(theta)*rad,sin(theta)*rad,height-.41,Math.max(.08,relief)];
       });
       const ca=shape.attributes.color;
       for(let n=0;n<ca.count;n++){
         const t=shape.attributes.uv.getY(n),a=ca.getX(n);
         ca.setXYZ(n,Math.min(1.24,a*1.18+.145),a*(.72+.28*t),a*(.60+.38*t));
       }
       list.push(shape);
     }
   }
   const flower=mergeGeometries(list,false);
   if(!coarse)flower.userData.distant=roseGeometry('distant');
   return flower;
 });
 return shape;
}
function leafGeometry(type=0){
 return geo('lanceolate'+type,()=>{
  const shape=(s,t)=>{
   const u=s*2-1,mid=1-Math.abs(u);
   const f=Math.max(0,sin(PI*t));
   const w=(type?.43:.235)*pow(f,type?.55:.89)*(.87+.17*t);
   const ridge=pow(mid,5.)*.048;
   return [w*u,t,.234*f+.087*u*t+.096*u*u*f+ridge*f-.054*t,
    .45+.46*t+.22*pow(mid,5.)+.09*cos(t*48.+8*mid)];
  };
  const leaf=patch(6,9,shape);
  leaf.userData.distant=patch(2,3,shape);
  return leaf;
 });
}
function leaf(p,from,to,face,twist,color=0,type=0){
 const vec=to.clone().sub(from),l=vec.length();
 const o=mesh(p,leafGeometry(type),palette.leaves[color]);
 o.position.copy(from);
 const up=vec.normalize(),x=up.clone().cross(face).normalize(),z=x.clone().cross(up).normalize();
 o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,up,z));
 o.rotateY(twist);
 o.scale.set(l,l,l);
}
function lily(p,center,dir,r){
 const n=node(p,...center.toArray());
 n.quaternion.setFromUnitVectors(V(0,0,1),dir);
 n.scale.setScalar(r);
 const shape=geo('trumpet',()=>{
   const plumes=[];
   for(let i=0;i<6;i++){
     const phi=i*PI/3;
     const h=patch(6,12,(u,v)=>{
       const b=u*2-1,rr=v*(i%2?.92:1);
       const w=b*.29*Math.pow(Math.max(0,sin(v*PI)),.72);
       const z=.76*sin(PI*v*.91)+.123*b*b-.36+.055*cos(phi*3);
       return [cos(phi)*rr-sin(phi)*w,sin(phi)*rr+cos(phi)*w,z,.38+.62*sin(v*2.24)];
     });plumes.push(h);
   }
   return mergeGeometries(plumes,false);
 });
 mesh(n,shape,palette.lily);
 for(let j=0;j<5;j++){
   const a=j*TAU/5,end=V(.175*cos(a),.175*sin(a),.58+.11*cos(2*a));
   line(n,palette.heart,V(0,0,-.25),end,.014,5);
   ball(n,palette.heart,end.x,end.y,end.z,.052,.025,.071,7);
 }
}
function rose(p,pt,dir,r,color,detail,turn){
 const b=mesh(p,roseGeometry(detail),palette.blooms[color]);
 b.position.copy(pt);b.quaternion.setFromUnitVectors(V(0,0,1),dir);
 b.rotateZ(turn);b.scale.setScalar(r);
}
function bunch(p,size,seed,detail=true){
 surfaces();
 const rnd=randomSource(seed),q=node(p);q.scale.setScalar(size);
 // Triangular gathered sprays of eucalyptus, long leaves and baby's breath.
 for(let i=0;i<(detail?30:14);i++){
   const a=TAU*i/(detail?30:14),h=.12+rnd()*1.16;
   const spread=.91+.44*rnd()-.29*h;
   const tip=V(spread*cos(a),h,spread*sin(a)),foot=V(.06*cos(a),-.21,.06*sin(a));
   line(q,palette.stem,foot,tip,.012,5);
   for(let j=0;j<(detail?6:4);j++){
     const u=.36+j*.12,s=j%2?1:-1;
     const from=foot.clone().lerp(tip,u);
     const b=a+s*(.49+.64*rnd()),l=.23+.14*rnd();
     const to=from.clone().add(V(cos(b)*l,.26*rnd()-.07+.13*h,sin(b)*l));
     leaf(q,from,to,V(cos(a+1.2),.93,sin(a+1.2)),s*(.15+.35*rnd()),(i+j)%4,i%3===0);
   }
   if(i%4===0){
     for(let j=0;j<7;j++){
       const start=foot.clone().lerp(tip,.66+.046*j);
       const center=start.clone().add(V((rnd()-.5)*.27,.194+rnd()*.23,(rnd()-.5)*.26));
       line(q,palette.stem,start,center,.005,4);
       for(let k=0;k<4;k++)ball(q,palette.pips,center.x+.025*cos(k*1.57),center.y,center.z+.025*sin(k*1.57),.026,.034,.026,6);
     }
   }
 }
 for(let j=0;j<3;j++){
   const count=(detail?[13,10,5]:[8,6,3])[j],spread=[.793,.57,.244][j];
   for(let i=0;i<count;i++){
    const a=TAU*i/count+j*1.2+rnd()*.22;
    const dir=V(cos(a),.245+.57*j+rnd()*.36,sin(a)).normalize();
    const t=.105*rnd();
    const pt=V((spread+t)*cos(a),.238+j*.35+rnd()*.189,(spread+t)*sin(a));
    const start=V(.054*cos(a),-.14,.054*sin(a));
    line(q,palette.stem,start,pt,.019,6);
    const r=(.18+.125*rnd())*(detail?1:1.14);
    if(i%6===0&&detail)lily(q,pt,dir,r*1.24);
    else rose(q,pt,dir,r,[0,1,0,3,0,2,4,2,5,0,1,3][(i+5*j)%12],detail,a+1.);
   }
 }
}
export function posy(root,x,y,z,size,seed){bunch(node(root,x,y,z),size,seed,size>1)}
