import * as T from 'three';
import {glimpseOfNave} from '../visibility.js';
import {instanceCells} from '../instances.js';
import {swifts} from './swifts.js';
import {sunlightMaps} from './sun.js';
import {vegetation} from './groves.js';
import {terraces} from './terrace.js';
import {stonework} from './stone.js';
import {settlement} from './town.js';
import {soils,terrain} from './soil.js';
import {outdoors,heavens} from './air.js';

// The horizontal opening of the three garden arches at the northern
// wall. Conservatively include the full lintel and a margin either side.
const arches=[[-23.06,-16.94],[-10.02,1.22],[16.94,23.06]];
const upperArches=[[-41.68,-35.32],[35.32,41.68]];
const upperPortals=upperArches.map(([a,b])=>new T.Box3(new T.Vector3(a,5.92,-12.54),new T.Vector3(b,13.9,-11.46)));
const portals=arches.map(([a,b])=>new T.Box3(new T.Vector3(a,-.1,-12.3),new T.Vector3(b,8.67,-11.7)));

// Horizontal intervals of slopes dx / -dz through successive openings.
// A wall in the foreground can hide the entire valley even when all three
// garden arches lie inside the camera frustum. Include the mirror camera.
const openings=[
 [-12,arches],
 [14,[[-22.95,-17.05],[-3,3],[17.05,22.95]]],
 [30,[[-14.28,-9.72],[9.72,14.28]]],
 [54,[[-38.8,-33.2],[-14.8,-9.2],[9.2,14.8],[33.2,38.8]]]
];
export function gallerySight(eye,index=0,min=-Infinity,max=Infinity){
 if(index===openings.length)return true;
 const [z,spans]=openings[index],distance=eye.z-z;
 if(distance<.01)return true;
 for(const [a,b] of spans){
   const l=Math.max(min,(a-eye.x)/distance),r=Math.min(max,(b-eye.x)/distance);
   if(l<=r&&gallerySight(eye,index+1,l,r))return true;
 }
 return false;
}

// A distant object can cross a doorway at any height within its own
// bounding box. Test the most generous intersection at the terrace slab.
export function galleryArch(eye){
 // Even a ray towards the very top of the north arch must clear the
 // upper landing. Nothing outdoors is visible under the steps.
 return eye.z<13.62||eye.y>=5.91||
   eye.y+(13.91-eye.y)*(eye.z-13.62)/(eye.z+11.46)>=5.91;
}
export function throughGallery(eye,bounds){
 const {min,max}=bounds;
 if(eye.y>6.01&&max.y<5.99){
   const t=(eye.y-6)/(eye.y-max.y);
   const a=eye.x+(min.x-eye.x)*t,b=eye.x+(max.x-eye.x)*t;
   if((a>29&&b<48||a>-48&&b< -29)&&eye.z+(min.z-eye.z)*t>-18.09&&eye.z+(max.z-eye.z)*t<14)return false;
 }
 if(eye.z<=-11.45)return true;
 if(min.z>=-11.46)return false;
 if(eye.z>13.62){
   const t=(eye.z-13.62)/(eye.z-(max.y<eye.y?min.z:Math.min(max.z,-11.46)));
   if(eye.y+(max.y-eye.y)*t<5.91)return false;
 }
 const f=(eye.z+11.46)/(eye.z-min.z);
 const g=(eye.z+11.46)/(eye.z-Math.min(-11.46,max.z));
 if(eye.y+(max.y-eye.y)*(max.y>eye.y?g:f)<5.86)return false;
 const left=eye.x+(min.x-eye.x)*(min.x<eye.x?g:f);
 const right=eye.x+(max.x-eye.x)*(max.x>eye.x?g:f);
 const side=eye.x<0?0:1,[lo,hi]=upperArches[side];
 return left<=hi&&right>=lo;
}
export function throughGarden(eye,bounds){
 // A ray to any point below the museum has to clear the edge of its
 // foundation. If the entire cone meets the paving first, it is hidden.
 const {min,max}=bounds;
 if(max.y<-.02&&eye.y>.02){
   const t=eye.y/(eye.y-max.y);
   if(eye.x+(min.x-eye.x)*t>-29.35&&eye.x+(max.x-eye.x)*t<29.35&&
      eye.z+(min.z-eye.z)*t>-30.3&&eye.z+(max.z-eye.z)*t<30.3)return false;
 }
 if(eye.z<=-12.05)return true;
 if(min.z>=-12)return false;
 const f=(eye.z+12)/(eye.z-min.z);
 const g=(eye.z+12)/(eye.z-Math.min(-12,max.z));
 const left=eye.x+(min.x-eye.x)*(min.x<eye.x?g:f);
 const right=eye.x+(max.x-eye.x)*(max.x>eye.x?g:f);
 for(const [a,b] of arches)if(left<b&&right>a)return true;
 return false;
}

export function countryside(scene,night,low,renderer,zenith){
 const root=new T.Group();root.name='Val d’Oro';scene.add(root);
 const solar=sunlightMaps(low);
 const env=outdoors(night,solar);
 const soil=soils(low);
 heavens(root,env,zenith);
 const {land,river}=terrain(root,env,soil,low);
 const stone=stonework(root,env,soil);
 terraces(stone,soil);
 const town=settlement(stone,soil);
 vegetation(root,env,soil,town,low);
 soil.finish();
 solar.expose(renderer,root,[...land,river]);
 const birds=swifts(root,env);
 const terrainSet=new Set(land),batches=[];
 for(const mesh of root.children){
   if(mesh.name==='Atmosphere')continue;
   if(!mesh.isInstancedMesh&&!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
   const box=mesh.isInstancedMesh?mesh.boundingBox:mesh.geometry.boundingBox;
   // The marble reflector skips the direct-view layer. Ground below
   // it cannot contribute to a reflection. Keep the sky and high towers.
   if(mesh===river||mesh.isInstancedMesh||terrainSet.has(mesh)||box.max.y<0)mesh.layers.set(1);
   // An opening may only reveal a handful of trees from a hillside.
   // Leave a wind margin around each patch and keep the complete shadow.
   const patches=mesh.isInstancedMesh?instanceCells(mesh,box.max.y< -28?44:6,.23):null;
   batches.push({mesh,box,bands:mesh.userData.landBands,patches});
 }
 const frustum=new T.Frustum(),view=new T.Matrix4();
 const previous=new T.Matrix4();
 let eye,mainView,loggia,flight;
 const inView=b=>frustum.intersectsBox(b)&&(mainView&&throughGarden(eye,b)||loggia&&throughGallery(eye,b));
 return {root,paint(t,camera){
   env.time.value=t;
   view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
   const flying=night.value<.66;
   if(flight===flying&&previous.equals(view))return;
   flight=flying;previous.copy(view);
   frustum.setFromProjectionMatrix(view);
   eye=camera.position;
   const x=Math.abs(eye.x);
   const upper=x>29&&eye.z<30||x>25&&eye.z>8.84&&eye.z<12.7&&eye.y>5.88;
   mainView=eye.z<=-11.7||glimpseOfNave(camera,frustum)&&gallerySight(eye)&&portals.some(portal=>frustum.intersectsBox(portal));
   loggia=upper&&galleryArch(eye)&&(eye.z<=-11.45||frustum.intersectsBox(upperPortals[+(eye.x>=0)]));
   const vista=mainView||loggia;
   for(const {mesh,box,bands,patches} of batches){
     mesh.visible=vista&&(mesh!==birds||flying)&&inView(box)&&(!bands||bands.some(inView));
     if(!mesh.visible||!patches)continue;
     let changed=false;
     for(const part of patches.list){
       const active=inView(part.box);
       if(part.active!==active){part.active=active;changed=true}
     }
     if(changed)patches.compact();
     mesh.visible=mesh.count>0;
   }
 }};
}
