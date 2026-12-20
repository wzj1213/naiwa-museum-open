// Development only. In the local review build call await check.bakeCourtyard()
// to capture the finished court. The public client just reads the two small
// prefiltered probes from assets/stone/court.webp, even for a crowd.
import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {waterTime} from '../src/water.js';
import {canvas} from '../src/base.js';

export async function bakeCourtyard({camera,renderer,scene,walkUI,render,pos,stream,atmosphere,floor,exhibits}){
 const old={...pos};
 Object.assign(pos,{x:1.58,z:-27,yaw:Math.PI,pitch:.37});
 walkUI.refresh();render();await stream.prepare();
 const w=1024,h=512;
 const atlas=canvas(w,h*2),ctx=atlas.getContext('2d',{alpha:false});
 const cube=new T.WebGLCubeRenderTarget(w>>2,{type:T.HalfFloatType});
 const probe=new T.CubeCamera(.18,2300,cube);
 probe.position.set(0,3.629,-22.08);
 probe.layers.enable(1);
 const image=new T.WebGLRenderTarget(w,h);
 const quad=new FullScreenQuad(new T.ShaderMaterial({
   uniforms:{energy:{value:cube.texture}},
   vertexShader:`varying vec2 st;
     void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`varying vec2 st;
     uniform samplerCube energy;
     void main(){
       float a=(st.x-.5)*6.2831853,h=(.5-st.y)*3.14159265;
       vec3 dir=vec3(sin(a)*cos(h),sin(h),cos(a)*cos(h));
       vec3 col=max(textureCube(energy,dir).rgb,vec3(.0));
       gl_FragColor=vec4(col/(col+.662),1.);
     }`
 }));
 const hidden=exhibits.find(ex=>ex.work.id==='ascension').figure;
 const visible=[];
 scene.traverse(o=>{
   if(o.isMesh||o.isPoints){
     visible.push([o,o.visible]);
     o.visible=o!==floor.refl&&!o.isPoints&&!o.material.userData.fine&&o.material.userData.probe!==false;
   }
 });
 hidden.visible=false;
 try{
   for(let i=0;i<2;i++){
     waterTime(0,i);atmosphere.paint(performance.now()*.001,i);
     cube.texture.needsPMREMUpdate=false;
     probe.update(renderer,scene);
     renderer.setRenderTarget(image);quad.render(renderer);
     const pixels=new Uint8Array(4*w*h);
     renderer.readRenderTargetPixels(image,0,0,w,h,pixels);
     ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),w,h),0,i*h);
   }
 }finally{
   for(const [o,v] of visible)o.visible=v;
   hidden.visible=true;
   renderer.setRenderTarget(null);
   quad.material.dispose();quad.dispose();cube.dispose();image.dispose();
   stream.release();Object.assign(pos,old);walkUI.refresh();render();
 }
 return atlas.toDataURL('image/webp',.938);
}
