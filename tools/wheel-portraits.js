// Review build only. Save the result of check.wheelPortraits() to
// assets/ui/gestures.webp. One transparent sheet replaces four live 3D
// viewports when opening the wheel, even in the file:// build.
import * as T from 'three';
import {visitorRig} from '../src/visitor-rig.js';
import {visitorGeometry} from '../src/visitor-geometry.js';
import {visitorMaterial} from '../src/visitor-finish.js';

export function wheelPortraits(){
 const size=256,scene=new T.Scene();
 const camera=new T.PerspectiveCamera(45,1,.05,8);
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
 renderer.setSize(size*2,size*2);
 renderer.setClearColor(0,0);
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=.89;
 const light=(x,y,z,color,power)=>{
   const source=new T.DirectionalLight(color,power);
   source.position.set(x,y,z);scene.add(source);
 };
 scene.add(new T.HemisphereLight(0xffefdd,0xeeab7e,.96));
 light(-3,6,4,0xffefd8,2.4);
 light(3,1,4,0xcbe3ff,.79);
 light(2,4,-4,0xfff7e4,4.37);
 const rig=visitorRig();
 const actor=new T.Mesh(visitorGeometry(0,true),visitorMaterial('#9c4327',rig.joints,rig.expression,rig.smile));
 scene.add(actor);
 renderer.setScissorTest(true);
 const pose={id:1,t:1.43,k:1,active:1.37,seat:0,air:0,duck:0,phase:0,stride:0,
             tilt:0,pitch:0,bend:0,hi:0,turning:0,photographing:true};
 // row, column, gesture, camera distance, elevation, focus, field, azimuth
 for(const [col,row,act,d,y,h,fov,yaw] of [
   [0,1,{hi:1,active:1.01},2.57,1.14,1.001,32,.13],
   [1,1,{laugh:1,active:1.57},2.48,1.1,.938,34.5,-.114],
   [0,0,{sign:1},1.77,.48,.939,44.5,0],
   [1,0,{bend:.81},2.53,.568,.796,35.2,.231]
 ]){
   rig.pose({...pose,...act});
   actor.rotation.y=yaw;
   renderer.setViewport(size*col,size*row,size,size);
   renderer.setScissor(size*col,size*row,size,size);
   camera.position.set(0,y,d);camera.lookAt(0,h,0);
   camera.fov=fov;camera.updateProjectionMatrix();
   renderer.render(scene,camera);
 }
 const source=renderer.domElement.toDataURL('image/webp',.96);
 actor.material.dispose();renderer.dispose();renderer.forceContextLoss();
 return source;
}
