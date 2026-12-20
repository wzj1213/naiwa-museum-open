import * as T from 'three';
import {mesh,std,V,TAU} from './fabric.js';

// Ivy roots in the planting trough behind the coping. The stems follow
// the stepped stone, hanging free below it. Every leaf is slightly cupped.
export function tendrils(root){
 const mat=std(0x7a9141,.734,.014,{vertexColors:true,side:T.DoubleSide});
 mat.userData.plant=mat.userData.cast=true;
 const {sin,cos}=Math;
 let seed=460031;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 function cascade(x,z,face,half,h){
   const points=[],colors=[],indices=[];
   function vertex(p,c,r,g,b){
     points.push(p.x,p.y,p.z);
     colors.push(c*r,c*g,c*b);
   }
   function leaf(p,size,a,depth,hue){
     const i=points.length/3;
     const along=V(sin(a),-cos(a),face*(.24+.756*random())).normalize().multiplyScalar(size);
     const side=V(cos(a),sin(a),.73*(random()-.5)).normalize().multiplyScalar(size);
     const shade=depth*(.55+.658*random());
     const tint=.741+hue*.716;
     const v=(u,w,k,c)=>{
       const q=p.clone().addScaledVector(along,u).addScaledVector(side,w);
       q.z+=face*size*k;
       vertex(q,c*shade,tint,1.,1.209-.536*hue);
     };
     v(.386,0,.126,1.049);v(0,0,0,.663);
     v(-.139,.433,0,.837);v(.212,.356,-.051,.879);
     v(.349,.531,-.052,.931);v(.635,.234,.012,1.);
     v(1,0,.063,1.23);v(.599,-.24,-.047,1.);
     v(.341,-.521,-.025,1.039);v(.254,-.329,-.081,.87);v(-.146,-.408,-.032,.819);
     for(let k=1;k<=10;k++)indices.push(i,i+k,i+1+k%10);
   }
   const count=Math.ceil(half*14);
   for(let j=0;j<count;j++){
     const f=j/(count-1)*2-1;
     const length=h*(.64+.48*random())*(1.-Math.abs(f)*.62)*(.52+.48*random());
     const phase=random()*TAU,bend=(random()-.5)*.57;
     const base=x+f*half;
     const k=Math.round(11.4*length)+4;
     let prev=-1;
     for(let m=0;m<=k;m++){
       const t=m/k;
       const drift=sin(7.*t+phase)*.097+sin(3.*t+phase)*.136;
       const y=7.985-t*length;
       const c=.797-.188*T.MathUtils.smoothstep(t*length,.37,.826);
       const p=V(base+drift+bend*t,y,z+face*(c+cos(phase)*.087));
       const at=points.length/3;
       vertex(p,.326,1.,.547,.373);vertex(p.clone().add(V(.014,.002,0)),.461,1.,.536,.32);
       if(prev>=0)indices.push(prev,at,prev+1,prev+1,at,at+1);
       prev=at;
       for(let l=0;l<2;l++){
         const q=p.clone();q.z+=face*.024*random();
         const a=(.28+random()*1.19)*(l?1:-1);
         leaf(q,(.086+.132*random())*(1.-.43*t),a,.623+.462*t+.316*cos(phase),random()**2);
       }
     }
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(points,3));
   g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
   // Give each cascade its true origin for the spatial batcher. Merging
   // all nine at (0,0,0) kept both arcades visible from every gallery.
   g.setIndex(indices);g.computeVertexNormals();g.translate(-x,-7,-z);
   mesh(root,g,mat,x,7,z);
 }
 for(const [x,w,h] of [[-25.459,1.31,2.31],[-11.34,1.886,3.19],[-9.532,.69,1.19],[23.072,1.19,1.84]]){
   cascade(x,-14.5,-1,w,h);
 }
 for(const [x,w,h] of [[-19.321,1.236,2.62],[-17.48,.76,1.19],[-4.392,1.27,2.19],[9.972,1.263,1.91],[19.176,1.843,2.959]]){
   cascade(x,-28.73,1,w,h);
 }
}
