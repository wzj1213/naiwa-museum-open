import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Vector3,PerspectiveCamera} from 'three';
import {arrivalView,visitFov} from '../src/layout.js';
import {canPray,BY_KEY} from '../src/protocol.js';
import {compact} from '../tools/compact.mjs';
import {unpack} from '../src/models.js';

function geometry(file){
 const n=file.readUInt32LE(12);
 const json=JSON.parse(file.subarray(20,20+n));
 const base=file.byteOffset+28+n;
 const attribute=(i,m,T=Float32Array)=>new T(file.buffer,
   base+(json.bufferViews[i].byteOffset||0),json.accessors[i].count*m);
 return {n:json.accessors[0].count,positions:attribute(0,3),normals:attribute(1,3),
    light:attribute(2,2),faces:attribute(3,1,Uint16Array)};
}
const file=readFileSync(new URL('../assets/model/bronze.glb',import.meta.url));
const original=geometry(file);

test('the bronze is a single closed surface, including all ten fingertips',()=>{
 const {n,faces,light}=original;
 assert.ok(faces.length/3<34000);
 assert.ok(light.every(x=>x>=0&&x<=1));
 assert.ok(light.some((x,i)=>i%2===0&&x<.51));
 assert.ok(light.some(x=>x>.97));
 const ring=Array.from({length:n},()=>new Map());
 for(let i=0;i<faces.length;i++){
   const a=faces[i],b=faces[i-i%3+(i+1)%3],c=faces[i-i%3+(i+2)%3];
   assert.ok(a!==b&&a!==c&&b!==c&&a<n);
   assert.equal(ring[a].has(b),false);
   ring[a].set(b,c);
 }
 const surface=new Set([0]);
 for(const i of surface){
   const links=ring[i],first=links.keys().next().value;
   let j=first;
   for(let k=0;k<links.size;k++){
     assert.equal(links.has(j),true);
     assert.equal(ring[j].has(i),true);
     surface.add(j);j=links.get(j);
     if(k+1<links.size)assert.notEqual(j,first,'pinched vertex');
   }
   assert.equal(j,first);
 }
 assert.equal(surface.size,n);
 assert.equal(n-faces.length/6,2);
});

test('compaction preserves the surface and sky visibility in the online copy',async()=>{
 const buf=compact(file,false);
 assert.ok(buf.byteLength<340*1024);
 const output=geometry(Buffer.from(await unpack(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),false)));
 assert.equal(output.faces.length,original.faces.length);
 for(const key of ['positions','normals','light']){
   const a=original[key],b=output[key];
   assert.equal(a.length,b.length);
   assert.ok(a.every((v,i)=>Number.isFinite(v)&&Math.abs(b[i]-v)<.00007));
 }
});

test('garden view keeps both hands visible and out of the original near prayer preset',()=>{
 const points=[],bounds=new Box3();
 for(let i=0;i<original.positions.length;i+=3){
   const v=new Vector3().fromArray(original.positions,i);
   points.push(v);bounds.expandByPoint(v);
 }
 // Match the pedestal stack, 3.9 m cast and forward pitch in palace.garden.
 const height=3.9/(bounds.max.y-bounds.min.y),origin=bounds.getCenter(new Vector3());
 origin.y=bounds.min.y;
 const east=new Vector3(1,0,0);
 for(const p of points){
   p.sub(origin).multiplyScalar(height);p.y-=.027;
   p.applyAxisAngle(east,.134);p.y+=1.81;p.z-=22.08;
 }
 for(const aspect of [.375,.4,.42,390/844,.5,9/16,.61,.72,.75,1,1.24,1.32,1.56,1.63,16/9,2.4]){
   const view=arrivalView('fountain',aspect);
   assert.ok(view.z> -29.3);
   const fountain=BY_KEY.get('ascension');
   assert.equal(canPray(view,fountain.code,view.yaw,0),false);
   const aim=Math.atan2(view.x-fountain.x,view.z-fountain.z);
   assert.equal(canPray(view,fountain.code,aim),Math.hypot(view.x,view.z-fountain.z)<=3.47+2.9);
   const camera=new PerspectiveCamera(visitFov(aspect),aspect,.102,3550);
   camera.position.set(view.x,1.67,view.z);
   camera.rotation.set(view.pitch,view.yaw,0,'YXZ');camera.updateMatrixWorld();
   const projected=new Vector3();let extent=0;
   for(const p of points)extent=Math.max(extent,Math.abs(projected.copy(p).project(camera).x));
   assert.ok(extent<.949,`aspect ${aspect}, projected extent ${extent}`);
 }
});
