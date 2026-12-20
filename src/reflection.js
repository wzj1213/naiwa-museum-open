import * as T from 'three';
import {MeshoptSimplifier} from 'three/addons/libs/meshopt_simplifier.module.js';

const supported=MeshoptSimplifier.supported?
 MeshoptSimplifier.ready.then(()=>true,()=>false):Promise.resolve(false);

// The mirror is 880 × 512 and is filtered before compositing. Reuse vertex
// buffers but keep a much smaller index for its pass. The original topology
// stays available for picking, the main camera and the sculpture viewer.
function reflectionGeometry(g,ratio){
 const src=g.index.array,vertices=g.attributes.position.array;
 const count=3*Math.floor(src.length*ratio/3);
 const [indices]=MeshoptSimplifier.simplify(src,vertices,3,count,.024);
 if(!indices.length||indices.length>src.length*.8)return g;
 const result=new T.BufferGeometry();
 for(const [key,attribute] of Object.entries(g.attributes))result.setAttribute(key,attribute);
 result.setIndex(new T.BufferAttribute(indices,1));
 result.boundingSphere=g.boundingSphere;
 return result;
}
const originals=new WeakMap();
export const fullDetail=g=>originals.get(g)||g;
// Only rays below the horizon can land on a horizontal mirror. The
// reflection camera flips X but keeps Y. Include the highest edge for
// rolled views, plus the lens jitter, ripple and blur sampling footprint.
export function mirrorRows(camera,height){
 if(!camera.isPerspectiveCamera||camera.position.y<=.01)return height;
 const m=camera.matrixWorld.elements,p=camera.projectionMatrix.elements;
 if(m[5]<.001)return height;
 const edge=m[9]+Math.abs(m[1])*(1+Math.abs(p[8]))/p[0];
 const horizon=edge*p[5]/m[5]-p[9];
 return Math.min(height,Math.max(1,Math.ceil((.514+.5*horizon)*height)+2));
}
// The cached matrix projects the previous image onto the same marble in
// world coordinates. Limit parallax and the uncovered border. Never reuse
// a moving view for a still, zoom change, fast turn, or a 4K exposure.
export function closeView(last,matrix,zoom){
 const a=last.elements,b=matrix.elements;
 const moved=(a[12]-b[12])**2+(a[13]-b[13])**2+(a[14]-b[14])**2;
 const turn=(a[8]-b[8])**2+(a[9]-b[9])**2+(a[10]-b[10])**2;
 return moved*zoom*zoom<.095**2&&turn*zoom*zoom<.037**2;
}
export async function prepareMirror(refl,scene,moon,onProgress){
 const enabled=await supported;
 const discard=[],replace=[],cache=new Map(),batches=[];
 scene.traverse(obj=>{
   if(obj.isPoints){discard.push(obj);return}
   if(!obj.isMesh||obj===refl)return;
   const g=obj.geometry,data=obj.material.userData;
   if(data.fine||data.botanical||obj.material.transparent&&obj.renderOrder===1){
     discard.push(obj);return;
   }
   if(!enabled||!g.index||!g.attributes.position||g.index.count<3700)return;
   batches.push(obj);
 });
 // Mesh simplification is synchronous. Yield between batches so the browser
 // can paint progress while the GPU compiles the main material variants.
 let slice=performance.now();
 for(let i=0;i<batches.length;i++){
   const obj=batches[i],g=obj.geometry,data=obj.material.userData;
   if(!cache.has(g)){
     if(onProgress&&performance.now()-slice>24){
       await onProgress(i/batches.length);
       slice=performance.now();
     }
     const ratio=g.index.count>34500?.124:.251;
     cache.set(g,reflectionGeometry(g,ratio));
   }
   const coarse=cache.get(g);
   if(coarse===g)continue;
   replace.push({obj,coarse,saved:null});
   // Use the same reduced index at a distance. Share all position, colour
   // and normal buffers. Close-ups and the study always use the sculpt.
   if(!g.userData.distant&&g.index.count>=24000&&
      (data.finish==='sculpture'||data.court||data.finish==='dressed'||data.finish==='trim'||data.finish==='brass')){
      g.userData.distant=coarse;
      originals.set(coarse,g);
   }
 }
 const render=refl.onBeforeRender,target=refl.getRenderTarget();
 const eye=new T.Matrix4(),lens=new T.Matrix4(),skipped=new T.Matrix4();
 let lastMoon=-1,lastFrame=-Infinity;
 let pending=false;
 const states=new Uint8Array(discard.length);
 refl.onBeforeRender=function(renderer,scene,camera){
    // Water distortion is animated in the compositing shader. A visitor
    // standing still can reuse the same reflected view between light changes.
    const now=performance.now();
    if(Math.abs(lastMoon-moon.value)<.02&&now-lastFrame<187&&lens.equals(camera.projectionMatrix)){
      if(eye.equals(camera.matrixWorld)&&!this.forceUpdate)return;
      if(this.userData.reuse&&!this.forceUpdate&&now-lastFrame<43&&
         (!pending||!skipped.equals(camera.matrixWorld))&&closeView(eye,camera.matrixWorld,camera.zoom)){
         pending=true;skipped.copy(camera.matrixWorld);
         this.userData.reuse();
         return;
      }
    }
    pending=false;
    eye.copy(camera.matrixWorld);lens.copy(camera.projectionMatrix);
    lastMoon=moon.value;lastFrame=now;
    for(let i=0;i<discard.length;i++){
      states[i]=discard[i].visible;
      discard[i].visible=false;
    }
    const rows=mirrorRows(camera,target.height);
    target.scissor.set(0,0,target.width,rows);
    target.scissorTest=rows<target.height;
    for(const q of replace){
      if(!q.obj.visible||q.obj.layers.mask===2)continue;
      q.saved=q.obj.geometry;q.obj.geometry=q.coarse;
    }
    // Shared objects on 0, the visitor's view on 1, mirror-only on 2.
    // Reflector initially inherits the visitor's camera layers.
    const layers=this.getReflectionCamera(camera).layers;
    layers.set(0);layers.enable(2);
    try{render.call(this,renderer,scene,camera)}
    finally{
      for(let i=0;i<discard.length;i++)discard[i].visible=!!states[i];
      for(const q of replace)if(q.saved){q.obj.geometry=q.saved;q.saved=null}
    }
 };
}
