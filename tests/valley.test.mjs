import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {ground,byRiver,riverDistance,terrainPoint,waterLevel} from '../src/countryside/land.js';
import {throughGarden,throughGallery,galleryArch,countryside,gallerySight} from '../src/countryside/valley.js';
import {gravel} from '../src/countryside/terrace.js';

test('the river has a continuous channel, with a lower terrace below the parapet',()=>{
 for(let s=-200;s<430;s+=1.5){
   const bank=byRiver(s);
   assert.ok(riverDistance(...bank)<-9);
   assert.ok(ground(...bank)<waterLevel-.7);
 }
 for(let x=-29;x<=29;x++)assert.ok(ground(x,4.5)<gravel&&gravel<0);
 for(let i=1;i<=246;i++)assert.ok(terrainPoint(i,246)>terrainPoint(i-1,246));
});
test('the actual archways keep the landscape while the building hides underground crowns',()=>{
 const eye=new T.Vector3(-4,1.67,5);
 const box=(x,y,z)=>new T.Box3(new T.Vector3(x,y,z),new T.Vector3(x+1,y+1,z+1));
 assert.equal(throughGarden(eye,box(-4,1,-155)),true);
 assert.equal(throughGarden(eye,box(78,1,-125)),false);
 assert.equal(throughGarden(eye,box(-4,-8,-43)),false);
 eye.z=-29.64;
 assert.equal(throughGarden(eye,box(-4,-8,-43)),true);
 assert.equal(throughGarden(eye,box(8,-3,-30)),false);
});
test('distant galleries retain the few real lines of sight across three sets of doors',()=>{
 assert.equal(gallerySight({x:-36,z:42}),false);
 assert.equal(gallerySight({x:36,z:66}),false);
 assert.equal(gallerySight({x:0,z:21}),true);
 assert.equal(gallerySight({x:11.5,z:34}),true);
});
for(const low of [true,false])test('outdoor geometry and static sun on '+(low?'reduced':'full')+' detail',()=>{
 const sizes=[];
 const renderer={shadowMap:{enabled:true,needsUpdate:true},getRenderTarget:()=>null,setRenderTarget(target){
   if(target)sizes.push(target.width);
 },render(world){
   assert.ok(world.overrideMaterial.isShaderMaterial);
   assert.equal(world.getObjectByName('The river').visible,false);
   assert.ok(world.getObjectByName('The walled hill town').visible);
 }};
 const scene=new T.Scene(),night={value:0};
 const valley=countryside(scene,night,low,renderer);
 assert.deepEqual(sizes,low?[512,1024]:[1024,2048]);
 assert.deepEqual(renderer.shadowMap,{enabled:true,needsUpdate:true});
 const camera=new T.PerspectiveCamera(56,16/9,.102,3550);
 camera.position.set(0,1.67,-29.64);camera.rotation.x=-.185;camera.updateMatrixWorld();
 valley.paint(0,camera);
 const {root}=valley;
 assert.equal(root.parent,scene);
 assert.ok(root.getObjectByName('The walled hill town').visible);
 const parts=root.children.filter(o=>o.userData.landBands);
 assert.ok(parts.some(o=>!o.visible)&&parts.some(o=>o.visible));
 assert.equal(new Set(parts.map(g=>g.geometry.index)).size,1);
 const treeSamples=new Set();
 for(const obj of root.children){
   const g=obj.geometry;
   if(treeSamples.has(g))continue;
   treeSamples.add(g);
   const n=g.attributes.position.count;
   for(const a of Object.values(g.attributes)){
     assert.equal(a.count,n);
     assert.ok(a.array.every(Number.isFinite));
   }
   if(g.index)assert.ok(g.index.array.every(i=>i<n));
 }
 camera.position.set(0,1.67,22);camera.rotation.y=Math.PI;camera.updateMatrixWorld();
 valley.paint(1,camera);
 assert.equal(root.getObjectByName('The walled hill town').visible,false);
 assert.equal(root.getObjectByName('Atmosphere').visible,true);
 assert.equal(sizes.length,2);
});
test('upper terraces keep their own valley, including on a view over the stair landing',()=>{
 for(const x of [-38.5,38.5]){
   const eye=new T.Vector3(x,7.67,10);
   const box=(a,y,z)=>new T.Box3(new T.Vector3(a,y,z),new T.Vector3(a+1,y+1,z+1));
   assert.ok(throughGallery(eye,box(x,1,-185)));
   assert.ok(!throughGallery(eye,box(-x,1,-175)));
   assert.ok(!throughGallery(eye,box(x,-3,-45)));
   assert.ok(!galleryArch({y:1.67,z:25.4}));
   assert.ok(galleryArch({y:7.67,z:17}));
   eye.z=-17;
   assert.ok(throughGallery(eye,box(x,-3,-45)));
 }
});
