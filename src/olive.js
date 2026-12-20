import * as T from 'three';
import {PI,TAU,V,geo,mesh,patch,materials as M,ball,cyl,node,shadow,ring,std} from './fabric.js';
import {post} from './layout.js';
const {cos,sin,max,pow}=Math;

// A single olive tree on the east side of the skylight. Twigs and leaves grow
// in opposite pairs and sprays, so the crown is porous against the plaster.
export function olive(root,x,z){
 const p=node(root,x,0,z,.68);p.scale.set(.889,1.11,.889);
 let k=8127;
 const rnd=()=>((k=1664525*k+1013904223>>>0)/4294967296);
 const noise=a=>(rnd()-.5)*a;
 const linen=std(0xd3c8b2,.76,.01,{map:M.white.map});
 linen.userData.finish='trim';
 const soil=std(0x594436,.91);
 post(x,z,.791,'plant');
 shadow(p,0,.018,0,3.43,3.51);
 shadow(p,0,.019,0,2.43,2.49,M.contact);
 cyl(p,soil,0,.062,0,.662,.645,.124,58);
 const vessel=[[.608,.061],[.655,.079],[.691,.124],[.715,.199],[.784,.49],[.855,.785],
    [.864,.85],[.863,.868],[.855,.889],[.837,.898],[.804,.899],[.786,.886],[.782,.852],[.75,.706]];
 const pot=patch(152,vessel.length-1,(u,v)=>{
    const [r,y]=vessel[Math.round(v*(vessel.length-1))];
    return [sin(u*TAU)*r,y,cos(u*TAU)*r];
 });
 mesh(p,pot,linen).castShadow=true;
 cyl(p,soil,0,.837,0,.789,.75,.021,84);
 ring(p,M.bronze,0,.102,0,.679,.009,TAU,124).rotation.x=PI/2;
 // A bed of smooth river stones hides the junction of the woody roots.
 const stones=geo('pebble',()=>new T.IcosahedronGeometry(1,1));
 const tones=[0xb4a48b,0x998974,0x796755,0xd2c9b8].map(c=>std(c,.72));
 for(let j=0;j<310;j++){
   const t=j*2.39996,r=.22+.538*Math.sqrt(j/310),l=.031+.035*(.5+.5*sin(j*61.3));
   const stone=mesh(p,stones,tones[j%4],r*sin(t),.846+l*.17,r*cos(t));
   stone.scale.set(l,.42*l,.73*l);
   stone.rotation.set(.21*sin(j),j*4.067,.31*sin(t));
 }
 const bark=std(0x916f54,.84,0,{side:T.DoubleSide,vertexColors:true});
 bark.userData.cast=true;
 bark.userData.finish='bark';
 const foliage=std(0x9eac7c,.62,.021,{side:T.DoubleSide,vertexColors:true});
 foliage.userData.cast=true;
 foliage.userData.plant=true;
 foliage.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(!gl_FrontFacing)diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.55,1.42,2.25),.71);
    `);
 };
 const bud=std(0x646f28,.38,.06);
 const leaf=geo('oliveLeaf',()=>{
    const g=patch(2,4,(u,v)=>{
      const t=u*2-1,f=pow(max(0,sin(PI*v)),.77);
      return [t*f*.159,v,.054*t*t*f+.133*f-.214*v*v,.53+v*.51+.09*(1.-t*t)];
    });
    // Both ends converge to a point. Keep the curved midrib normals
    // but skip the four zero-area triangles on each of the 6,720 leaves.
    g.setIndex(Array.from(g.index.array).filter((_,i)=>i<12?i%6>=3:i<36||i%6<3));
    return g;
 });
 function taper(points,r1,r2,sides=7,steps=7){
   const path=new T.CatmullRomCurve3(points);
   const axis=path.computeFrenetFrames(steps,false);
   const shift=TAU*rnd();
   const model=patch(sides,steps,(u,v)=>{
     const i=Math.round(v*steps),theta=u*TAU;
     const fluting=sin(u*TAU*7+4*v+shift)+.6*cos(u*TAU*3+11*v+shift);
     const r=(r1+(r2-r1)*v)*(1.+fluting*.108);
     const pt=path.getPointAt(v).addScaledVector(axis.normals[i],cos(theta)*r)
         .addScaledVector(axis.binormals[i],sin(theta)*r);
     return [pt.x,pt.y,pt.z,.714+.159*fluting+.033*sin(u*127.+v*41.)];
   });
   mesh(p,model,bark);
   return path;
 }
 const up=V(0,1,0),direction=(a,y)=>V(sin(a),y,cos(a)).normalize();
 const shoot=(base,v,thickness)=>{
  const a=Math.atan2(v.x,v.z);
  const cp=base.clone().addScaledVector(v,.52).add(V(noise(.088),noise(.093),noise(.075)));
  const tip=base.clone().add(v);
  const path=taper([base,cp,tip],thickness,.0023,5,4);
  for(let i=0;i<8;i++){
    const ang=a+i*1.588+noise(.25),v=(i+1)/8;
    const origin=path.getPoint(v);
    const axis=path.getTangent(v);
    for(const d of [-1,1]){
      const end=V(sin(ang)*d,noise(1.29)+v*.51,cos(ang)*d);
      end.addScaledVector(axis,.97).normalize();
      const leafMesh=mesh(p,leaf,foliage,origin.x,origin.y,origin.z);
      leafMesh.quaternion.setFromUnitVectors(up,end);leafMesh.rotateY(rnd()*TAU);
      const l=.119+rnd()*.091;
      leafMesh.scale.set(l*(.74+.37*rnd()),l,l*(.56+rnd()));
    }
    if(i===3&&rnd()<.13)ball(p,bud,origin.x,origin.y-.026,origin.z,.025,.033,.025,7);
  }
 };
 const trunk=taper([V(0,.72,0),V(.115,1.17,.016),V(-.026,1.491,-.073),V(-.08,1.86,.034),V(.049,2.24,-.06),V(.155,2.97,-.022) ],.178,.054,23,33);
 for(let i=0;i<6;i++){
    const a=i*1.027;
    taper([direction(a,0).multiplyScalar(.49).setY(.86),direction(a,.11).multiplyScalar(.21).setY(.95),V(.093,1.191,0)],.022,.105,9,8);
 }
 function branch(origin,tip,r){
    const mid=origin.clone().lerp(tip,.41).add(V(noise(.33),noise(.48),noise(.28)));
    const main=taper([origin,mid,mid.clone().lerp(tip,.64).add(V(noise(.242),noise(.22),noise(.18))),tip],r,r*.22,12,12);
    const alpha=Math.atan2(tip.x-origin.x,tip.z-origin.z);
    for(let j=0;j<6;j++){
       const b=main.getPoint(.24+.144*j),a=alpha+noise(.84)+(j%2?1:-1)*1.15;
       const c=b.clone().addScaledVector(direction(a,.68+noise(1.24)),.51+rnd()*.34);
       const m=b.clone().lerp(c,.55).add(V(noise(.18),noise(.195),noise(.18)));
       const twig=taper([b,m,c],.024,.005,7,7);
       for(let u=0;u<7;u++){
         const t=.217+u*.129;
         const origin=twig.getPoint(t);
         const goal=direction(a+noise(.73)+(u%2?1:-1)*1.21,.51+noise(1.1));
         goal.addScaledVector(twig.getTangent(t),.53).normalize().multiplyScalar(.312+.247*rnd());
         shoot(origin,goal,.0084);
       }
    }
 }
 const limbs=[[.45,-.89,2.54,.03],[.57,.81,2.78,-.67],[.63,.52,2.73,.75],[.69,-.49,3.08,-.67],
   [.712,-.748,3.42,.48],[.777,.91,3.48,.26],[.8,-.16,3.57,-.74],[.86,.09,3.82,.76],[.92,-.41,4.14,.017],[1.,.44,4.18,-.23]];
 for(const [from,x,y,z] of limbs)branch(trunk.getPointAt(from),V(x,y,z),.081-(from-.45)*.061);
 return p;
}
