import test,{afterEach} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {block,solids} from '../src/layout.js';
import {wallVisibility,glimpseOfNave} from '../src/visibility.js';
import {instanceCells} from '../src/instances.js';
import {closeView,mirrorRows} from '../src/reflection.js';

afterEach(()=>{solids.length=0});

test('only a small, unzoomed camera step is eligible for a cached reflection',()=>{
 const eye=new T.Matrix4();
 const step=new T.Matrix4().makeTranslation(.065,0,0);
 assert.equal(closeView(eye,step,1),true);
 assert.equal(closeView(eye,step,2),false);
 assert.equal(closeView(eye,new T.Matrix4().makeTranslation(.1,0,0),1),false);
 assert.equal(closeView(eye,new T.Matrix4().makeRotationY(.035),1),true);
 assert.equal(closeView(eye,new T.Matrix4().makeRotationX(.055),1),false);
});

test('mirror scissor always includes projected floor, including zoom, roll and camera jitter',()=>{
 const camera=new T.PerspectiveCamera(57,1.62,.1,3550);
 camera.position.set(4,1.67,6);
 let cropped=0;
 const point=new T.Vector3();
 for(const pitch of [-1.4,-.5,-.15,0,.24,.64,1.2])for(const roll of [0,.034,-.12]){
   camera.rotation.set(pitch,.228,roll,'YXZ');camera.updateMatrixWorld();
   for(const zoom of [1,1.9]){
     camera.zoom=zoom;camera.updateProjectionMatrix();
     camera.projectionMatrix.elements[9]=.00025;
     const rows=mirrorRows(camera,512);
     if(rows<300)cropped++;
     for(let x=-48;x<=48;x+=1.7)for(let z=-12;z<=78;z+=2.1){
       point.set(x,.01,z).project(camera);
       if(Math.abs(point.x)>1||Math.abs(point.y)>1||Math.abs(point.z)>1)continue;
       assert(rows>=Math.min(512,(.5+point.y*.5)*512+7));
     }
   }
 }
 assert.ok(cropped>=18);
});

function gallery(){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(56,1.6,.055,172);
 const cube=new T.BoxGeometry(.5,.5,.5),material=new T.MeshBasicMaterial();
 function piece(x,y,z){
   const obj=new T.Mesh(cube,material);
   obj.position.set(x,y,z);scene.add(obj);return obj;
 }
 function walk(){
   scene.updateMatrixWorld(true);
   const cull=wallVisibility(scene);
   return (x,z,yaw=0,pitch=0)=>{
     camera.position.set(x,1.67,z);
     camera.rotation.set(pitch,yaw,0,'YXZ');
     camera.updateMatrixWorld(true);cull(camera);
   };
 }
 return {scene,camera,piece,walk};
}

test('wall blocks a complete silhouette, preserves glimpses through arches and clears on entry',()=>{
 const {piece,walk}=gallery();
 block(2.5,0,3,.45);
 const framed=piece(4,1.7,-4),clear=piece(0,1.7,-4),edge=piece(2,1.7,-4);
 const visit=walk();
 visit(0,4);assert(!framed.visible);assert(clear.visible);assert(edge.visible);
 visit(4,-1);assert(framed.visible);
 visit(4,-1,Math.PI);assert(!framed.visible);
 visit(4,-1);assert(framed.visible);
});
test('turning or zooming in place updates the view, including at a transverse wall',()=>{
 const {piece,walk,camera}=gallery();
 block(0,-2.5,3,.45,Math.PI/2);
 const near=piece(-.5,1.6,-3.3),across=piece(4,1.6,-4);
 const visit=walk();
 visit(-4,0,-Math.PI/2);assert(near.visible);assert(!across.visible);
 camera.zoom=1.72;camera.updateProjectionMatrix();
 visit(-4,0,-Math.PI/2);assert(!near.visible);
 visit(-4,0,-Math.PI/4);assert(near.visible);assert(!across.visible);
 visit(2,-3,-Math.PI/2);assert(across.visible);
});
test('floor reflections still see objects outside the direct view',()=>{
 const {piece,walk}=gallery();
 const above=piece(0,4,-6),behind=piece(0,2,6);
 const visit=walk();
 visit(0,0,0,-.8);
 assert(above.visible);
 assert(!behind.visible);
 visit(0,0,Math.PI);
 assert(!above.visible);
 assert(behind.visible);
});

test('only include the mirror when the ray can reach a polished floor tile',()=>{
 const {piece,walk}=gallery();
 const floor=piece(0,.01,10);floor.isReflector=true;floor.scale.set(116,.002,88);
 floor.userData.reflectingAreas=[[-29,29,-12,32]];
 const shrub=piece(0,.29,-21),tree=piece(0,4,-21),vault=piece(0,4,-6);
 const visit=walk();
 visit(0,0,0,-.12);
 assert.equal(shrub.layers.mask,2,'beyond the end of the floor');
 assert.equal(tree.layers.mask,1,'high enough for both eyes');
 visit(0,0,0,-.8);
 assert(vault.visible);
 assert.equal(vault.layers.mask,4,'only in the pool');
 visit(0,0,0,.4);
 assert.equal(vault.layers.mask,2,'only above the eye');
});

test('fixed instances compact, restore in original order and skip identical GPU uploads',()=>{
 const {scene,walk,camera}=gallery();
 const row=new T.InstancedMesh(new T.BoxGeometry(.25,.25,.25),new T.MeshBasicMaterial(),4);
 row.userData.cullInstances=true;
 const x=[-10.2,.55,10.2,-.55];
 x.forEach((v,i)=>row.setMatrixAt(i,new T.Matrix4().makeTranslation(v,1.67,-7)));
 const original=row.instanceMatrix.array.slice();
 const active=()=>Array.from({length:row.count},(_,i)=>+row.instanceMatrix.getComponent(i,12).toFixed(2));
 scene.add(row);
 const visit=walk();
 visit(0,0);assert.deepEqual(active(),[.55,-.55]);
 const {version}=row.instanceMatrix;
 visit(.04,0);assert.equal(row.instanceMatrix.version,version);
 visit(0,0,1.1);assert.deepEqual(active(),[-10.2]);
 visit(0,0,-1.1);assert.deepEqual(active(),[10.2]);
 visit(0,6);assert.deepEqual(active(),x);
 assert.deepEqual(row.instanceMatrix.array,original);
 camera.zoom=2;camera.updateProjectionMatrix();visit(0,6);
 assert.deepEqual(active(),[.55,-.55]);
});

test('a batch across the garden wall keeps just the instances visible in its doorway',()=>{
 const {scene,walk}=gallery();
 const row=new T.InstancedMesh(new T.BoxGeometry(.25,.25,.25),new T.MeshBasicMaterial(),2);
 row.userData.cullInstances=true;
 row.setMatrixAt(0,new T.Matrix4().makeTranslation(7,1.67,-18));
 row.setMatrixAt(1,new T.Matrix4().makeTranslation(-1,1.67,-18));
 scene.add(row);
 const visit=walk();
 visit(0,0);assert.equal(row.count,1);assert.equal(row.instanceMatrix.array[12],-1);
 visit(2,-12.6);assert.equal(row.count,1);
 visit(3,-12.6);assert.equal(row.count,2);
});

test('a visible grove keeps its colours aligned through empty, partial and full views',()=>{
 const trees=new T.InstancedMesh(new T.BoxGeometry(.5,1,.5),new T.MeshBasicMaterial(),4);
 for(let i=0;i<4;i++){
   trees.setMatrixAt(i,new T.Matrix4().makeTranslation(i%2*8,0,i));
   trees.setColorAt(i,new T.Color(.25*i,.6,.4));
 }
 const colors=trees.instanceColor.array.slice(),matrices=trees.instanceMatrix.array.slice();
 const {list,compact}=instanceCells(trees,6,.23);
 assert.equal(list.length,2);
 for(const part of list)part.active=false;
 compact();assert.equal(trees.count,0);
 list[1].active=true;compact();
 assert.equal(trees.count,2);
 assert.deepEqual(trees.instanceColor.updateRanges,[{start:0,count:6}]);
 assert.deepEqual(trees.instanceMatrix.updateRanges,[{start:0,count:32}]);
 assert.equal(trees.instanceColor.getX(0),.25);
 assert.equal(trees.instanceColor.getX(1),.75);
 assert.equal(trees.instanceMatrix.array[14],1);
 assert.equal(trees.instanceMatrix.array[30],3);
 list[0].active=true;compact();
 assert.deepEqual(trees.instanceColor.array,colors);
 assert.deepEqual(trees.instanceMatrix.array,matrices);
});

test('the gallery floor reflects only through a visible garden door',()=>{
 const {camera,piece,walk}=gallery();
 const floor=piece(0,.01,32.985);
 floor.isReflector=true;floor.scale.set(192,.002,180.03);
 const visit=walk();
 visit(-.4,-18,.546,-.28);
 assert.equal(floor.visible,false);
 visit(-18.96,-16.143,-1.48,.103);
 assert.equal(floor.visible,true);
 visit(1.24,-22,Math.PI,-.17);
 assert.equal(floor.visible,true);
 visit(1.24,-22,Math.PI,1.173);
 assert.equal(floor.visible,false);
 camera.zoom=2;camera.updateProjectionMatrix();
 visit(8,-14.4,Math.PI,-.43);
 assert.equal(floor.visible,false);
 visit(-5,-14.4,Math.PI,-.43);
 assert.equal(floor.visible,true);
});
test('the side rooms only pay for a second floor pass when a doorway is in view',()=>{
 const camera=new T.PerspectiveCamera(53,1.45,.055,172);
 for(const s of [-1,1]){
   const visible=(x,y,z,dx,dy,dz)=>{
     camera.position.set(s*x,y,z);
     camera.lookAt(s*dx,dy,dz);camera.updateMatrixWorld(true);
     return glimpseOfNave(camera,new T.Frustum().setFromProjectionMatrix(
       new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)));
   };
   assert.ok(!visible(38,7.67,4,38,8,-12));
   assert.ok(visible(38,7.67,4,29,7,10.6));
   assert.ok(visible(37,1.67,27,29,2,27.4));
   assert.ok(!visible(31,1.67,27,40,4,21));
 }
});
