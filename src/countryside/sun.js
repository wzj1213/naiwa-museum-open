import * as T from 'three';
import {sunX,sunV} from './land.js';

// Two small orthographic shadow maps for the stationary scene outside.
// Parallel shadows can be sampled from world coordinates. No extra render
// per frame, including when the visitor moves, jumps or photographs in 4K.
export const solarGLSL=`
 uniform highp sampler2DShadow nearDepth,farDepth;
 uniform vec3 nearArea,farArea;
 uniform vec2 shadowStep;
 uniform vec2 sunSlope;
 float shelter(highp sampler2DShadow atlas,vec3 area,vec2 p,float h,float pixel){
   vec2 coord=(p-area.xy)/area.z+.5;
   float edge=max(abs(coord.x-.5),abs(coord.y-.5));
   if(edge>.498)return 1.;
   float bias=.009+pixel*area.z*.812;
   float z=.5-(h+bias)/256.;
   float r=pixel*.687;
   float d=texture(atlas,vec3(coord+vec2(.73,.41)*r,z));
   d+=texture(atlas,vec3(coord+vec2(-.41,.73)*r,z));
   d+=texture(atlas,vec3(coord-vec2(.73,.41)*r,z));
   d+=texture(atlas,vec3(coord-vec2(-.41,.73)*r,z));
   return mix(d*.25,1.,smoothstep(.437,.497,edge));
 }
 float directSun(vec3 site){
   vec2 p=vec2(site.x,-30.-site.z)-sunSlope*site.y;
   vec2 q=abs(p-nearArea.xy)/nearArea.z;
   if(max(q.x,q.y)<.444)return shelter(nearDepth,nearArea,p,site.y,shadowStep.x);
   return shelter(farDepth,farArea,p,site.y,shadowStep.y);
 }
`;
export function sunlightMaps(low){
 const kernel=(x,v,span,edge)=>{
   const depthTexture=new T.DepthTexture(edge,edge,T.UnsignedIntType);
   depthTexture.magFilter=depthTexture.minFilter=T.LinearFilter;
   depthTexture.compareFunction=T.LessEqualCompare;
   const target=new T.WebGLRenderTarget(edge,edge,{format:T.RedFormat,depthTexture,stencilBuffer:false});
   return {target,depth:{value:depthTexture},area:{value:new T.Vector3(x,v,span)},step:1/edge};
 };
 const near=kernel(0,-10,119,low?512:1024),far=kernel(0,122,754,low?1024:2048);
 const sunSlope={value:new T.Vector2(sunX,sunV)};
 const uniforms={nearDepth:near.depth,farDepth:far.depth,nearArea:near.area,farArea:far.area,
  shadowStep:{value:new T.Vector2(near.step,far.step)},sunSlope};
 function expose(renderer,root,exclude){
   const bake=new T.Scene(),camera=new T.Camera();
   const shader=new T.ShaderMaterial({
     uniforms:{area:near.area,sunSlope},side:T.DoubleSide,colorWrite:false,
     vertexShader:`
       uniform vec3 area;
       uniform vec2 sunSlope;
       void main(){
         vec3 p=position;
         #ifdef USE_INSTANCING
         p=(instanceMatrix*vec4(position,1.)).xyz;
         #endif
         vec2 st=vec2(p.x,-30.-p.z)-sunSlope*p.y;
         gl_Position=vec4(2.*(st-area.xy)/area.z,-p.y/128.,1.);
       }`,
     fragmentShader:'void main(){gl_FragColor=vec4(0.);}'
   });
   const excluded=new Set(exclude);
   const old=root.parent,prev=renderer.getRenderTarget();
   const visible=root.children.map(m=>[m,m.visible,m.frustumCulled]);
   const shadowPass=renderer.shadowMap.enabled;
   const needsShadow=renderer.shadowMap.needsUpdate;
   try{
     renderer.shadowMap.enabled=false;
     bake.add(root);bake.overrideMaterial=shader;
     for(const [m] of visible){
       m.visible=!excluded.has(m)&&m.name!=='Atmosphere';
       m.frustumCulled=false;
     }
     for(const cascade of [near,far]){
       shader.uniforms.area=cascade.area;shader.uniformsNeedUpdate=true;
       renderer.setRenderTarget(cascade.target);renderer.render(bake,camera);
     }
   }finally{
     if(old)old.add(root);else root.removeFromParent();
     for(const [m,on,cull] of visible){m.visible=on;m.frustumCulled=cull}
     renderer.setRenderTarget(prev);
     renderer.shadowMap.enabled=shadowPass;
     renderer.shadowMap.needsUpdate=needsShadow;
     shader.dispose();
   }
 }
 return {uniforms,expose};
}
