import * as T from 'three';
import {limb,HEAD,CHEST} from './visitor-geometry.js';
import {slope} from './skylight.js';

// Soft footprints for the nearby visitors. Reuse the static sun map for
// occlusion by the architecture. Project the rig in actor space so moving
// a hand doesn't require a new depth pass over the entire museum.
const quad=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
const distanceField=`
 varying vec2 ground;
 uniform vec4 limbs[9],feet;
 uniform vec3 strength;
 float segment(vec4 ends,float radius){
   vec2 a=ground-ends.xy,d=ends.zw-ends.xy;
   float t=clamp(dot(a,d)/max(.0001,dot(d,d)),0.,1.);
   return length(a-d*t)-radius;
 }
 float heel(vec2 p){
   vec2 r=(ground-p)*vec2(10.6,6.69);
   return exp(-dot(r,r));
 }
 float shade(){
   float foot=heel(feet.xy)+heel(feet.zw);
   vec2 under=ground*vec2(2.91,3.16);
   float ambient=strength.y*(.52*foot+.251*exp(-dot(under,under)));
   float chest=segment(limbs[0],.314);
   float arms=min(segment(limbs[1],.091),segment(limbs[2],.091));
   float legs=min(segment(limbs[3],.116),segment(limbs[4],.116));
   float back=min(segment(limbs[5],.129),segment(limbs[6],.129));
   float shins=min(segment(limbs[7],.09),segment(limbs[8],.09));
   float sd=min(min(chest,back),min(arms,min(legs,shins)));
   float blur=strength.z;
   float alpha=1.-smoothstep(-blur,blur,sd);
   float projected=alpha*strength.x*getShadowMask();
   return 1.-(1.-ambient)*(1.-projected);
 }
`;
export function footprint(actor,joints,moon){
 const limbs=Array.from({length:9},()=>new T.Vector4());
 const feet=new T.Vector4(),strength=new T.Vector3(),region=new T.Vector4();
 const mat=new T.ShadowMaterial({color:0x292a39,depthWrite:false,fog:false});
 mat.customProgramCacheKey=()=> 'visitor-penumbra';
 mat.onBeforeCompile=s=>{
   s.uniforms.limbs={value:limbs};s.uniforms.feet={value:feet};
   s.uniforms.strength={value:strength};s.uniforms.region={value:region};
   s.vertexShader='varying vec2 ground; uniform vec4 region;\n'+
     s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n ground=position.xz*region.zw+region.xy;');
   s.fragmentShader=s.fragmentShader.replace('void main()',distanceField+'\nvoid main()')
     .replace(/opacity\s*\*\s*\(\s*1\.0\s*-\s*getShadowMask\(\)\s*\)/,'shade()');
 };
 const pad=new T.Mesh(quad,mat);
 pad.receiveShadow=true;pad.renderOrder=1;pad.visible=false;
 actor.add(pad);
 const v=new T.Vector3();
 let dx=0,dz=0,alt=0;
 function point(pair,end,bone,x=0,y=0,z=0){
   v.set(x,y,z).applyMatrix4(joints[bone]);
   pair.setComponent(end,v.x+dx*(v.y+alt));
   pair.setComponent(end+1,v.z+dz*(v.y+alt));
 }
 function update(enabled,distance,lift){
   pad.visible=enabled;
   if(!enabled)return;
   const s=Math.sin(actor.rotation.y),c=Math.cos(actor.rotation.y);
   dx=slope*(c-s);dz=slope*(s+c);alt=lift;
   const sun=(1.-moon.value)*(1.-T.MathUtils.smoothstep(distance,5.3,8.1));
   const garden=1.-T.MathUtils.smoothstep(actor.position.z,-14.,-10.8);
   strength.set((.218+.382*garden)*sun,Math.exp(-lift*2.93),.083+.089*lift+.064*(1.-garden));
   point(limbs[0],0,CHEST,0,.48,.012);
   point(limbs[0],2,HEAD,0,1.102,.067);
   for(let i=0;i<2;i++){
     const base=limb(i),sign=2*i-1;
     point(limbs[1+i],0,base+1);
     point(limbs[1+i],2,base+8,0,.063,0);
     point(limbs[3+i],0,base+14,0,.057+.089*5);
     point(limbs[3+i],2,base+11,0,.057+.089*2);
     point(limbs[5+i],0,base);
     point(limbs[5+i],2,base,sign*.422,.247,-.096);
     point(limbs[7+i],0,base+11,0,.057+.089*2);
     point(limbs[7+i],2,base+9,0,-.036,.057);
     v.set(0,-.064,.063).applyMatrix4(joints[base+9]);
     feet.setComponent(i*2,v.x);feet.setComponent(i*2+1,v.z);
   }
   let x0=-.94,x1=.94,z0=-.94,z1=.94;
   for(const a of limbs){
     x0=Math.min(x0,a.x-.54,a.z-.54);x1=Math.max(x1,a.x+.54,a.z+.54);
     z0=Math.min(z0,a.y-.54,a.w-.54);z1=Math.max(z1,a.y+.54,a.w+.54);
   }
   region.set((x0+x1)*.5,(z0+z1)*.5,x1-x0,z1-z0);
   pad.position.set(region.x,.022-lift,region.y);
   pad.scale.set(region.z,1,region.w);
 }
 return {update,dispose:()=>mat.dispose()};
}
