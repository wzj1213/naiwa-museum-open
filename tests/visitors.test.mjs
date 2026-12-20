import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {gestureGeometry,laughGeometry,visitorGeometry,HALO,HEAD,CHEST,JOINTS,DIGITS,limb} from '../src/visitor-geometry.js';
import {visitorRig,laughView} from '../src/visitor-rig.js';
import {handSize} from '../src/fingers.js';
import {laughTime} from '../src/gestures.js';
import {arrivalView,visitFov} from '../src/layout.js';

function validMesh(g,budget){
 const size=g.attributes.position.count;
 assert.ok(g.index.count>0&&g.index.count/3<=budget);
 assert.equal(g.groups.length,0);
 for(const a of ['position','normal','color','finish','joint']){
   const attr=g.attributes[a];
   assert.equal(attr.count,size);
   assert.ok(attr.array.every(Number.isFinite));
 }
 assert.ok(g.index.array.every(i=>i<size));
 const joints=g.attributes.joint;
 for(let j=0;j<size;j++){
   const a=joints.getX(j),b=joints.getY(j),w=joints.getZ(j);
   assert.ok(Number.isInteger(a)&&a>=0&&a<JOINTS);
   assert.ok(Number.isInteger(b)&&b>=0&&b<JOINTS);
   assert.ok(w>=0&&w<=1);
 }
}

test('share three visitor meshes, two arm views and a single-pass first-person laugh',()=>{
 for(const [level,budget] of [45500,17000,5800].entries()){
   const g=visitorGeometry(level);
   assert.equal(g,visitorGeometry(level));
   validMesh(g,budget);
 }
 for(const greeting of [false,true]){
   const g=gestureGeometry(greeting);
   assert.equal(g,gestureGeometry(greeting));validMesh(g,greeting?2800:5600);
 }
 const arms=gestureGeometry(false,true),hug=gestureGeometry(false,true,true);
 assert.equal(hug,gestureGeometry(false,true,true));
 const sleeves=laughGeometry(false);
 assert.equal(laughGeometry(true),hug);
 assert.equal(sleeves.index,hug.index);
 assert.equal(sleeves.attributes.position,hug.attributes.position);
 assert.ok(sleeves.drawRange.count>0&&sleeves.drawRange.count<=2400*3);
 const parts=new Set();
 for(const i of sleeves.index.array.subarray(0,sleeves.drawRange.count))parts.add(sleeves.attributes.finish.getZ(i));
 assert.deepEqual(parts,new Set([0,14]),'only arms and cuffs at the horizon');
 validMesh(hug,19000);
 for(const key in arms.attributes)assert.equal(hug.attributes[key],arms.attributes[key]);
 assert.deepEqual(hug.index.array.subarray(0,arms.index.count),arms.index.array);
 const extra=new Set();
 for(const i of hug.index.array.subarray(arms.index.count))extra.add(hug.attributes.finish.getZ(i));
 for(const part of [1,2,4,5,9])assert.ok(extra.has(part),'belly, collar and pendant stay together');
 for(const part of [6,7,8,10,11])assert.ok(!extra.has(part),'no halo, face, wings or cape in the view model');
});

const rest={t:0,id:1,k:1,pitch:0,turning:0,bend:0,hi:0,active:0,air:0,seat:0,duck:0,stride:0,phase:0};
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} ≠ ${b}`);
test('the same rig handles running, crouching, greeting, sitting and bowing',()=>{
 const actor=visitorRig(),table=actor.joints.slice();
 assert.equal(table.length,JOINTS);
 for(let j=0;j<180;j++){
   const t=j/24,x=.5+.5*Math.sin(t*5),seat=+(j>=85);
   actor.pose({...rest,k:j%2,t,pitch:1.57*Math.cos(t),turning:Math.sin(t),
     bend:j%3?0:x,hi:j%3===1?x:0,active:t,air:seat?0:x,seat,duck:seat?0:1.-x,
     stride:Math.sin(t*13),phase:t*8,folded:[x,1.-x]});
   actor.joints.forEach((m,i)=>{
     assert.equal(m,table[i]);
     assert.ok(m.elements.every(Number.isFinite));
     close(m.determinant(),1);
   });
 }
});
test('the halo clears the head and the toes meet the floor',()=>{
 const actor=visitorRig();actor.pose(rest);
 const top=new T.Vector3(0,1.407,.046).applyMatrix4(actor.joints[HEAD]);
 assert.ok(new T.Vector3().setFromMatrixPosition(actor.joints[HALO]).y>top.y);
 for(let i=0;i<2;i++){
   const toe=new T.Vector3(0,-.071,.063).applyMatrix4(actor.joints[limb(i)+9]);
   close(toe.y,0,.008);
 }
});
test('the shutter suppresses an accidental blink but preserves a prayer',()=>{
 const actor=visitorRig();
 const t=3.83+.269-2.071+.101;
 actor.pose({...rest,t});close(actor.expression.x,1);
 actor.pose({...rest,t,photographing:true});close(actor.expression.x,0);
 for(const seat of [0,1]){
    actor.pose({...rest,t,bend:1,seat,photographing:true});close(actor.expression.x,1);
    const wrist=i=>new T.Vector3().setFromMatrixPosition(actor.joints[limb(i)+8]);
    close(wrist(0).distanceTo(wrist(1)),.096);
 }
});
test('curated links have finite walkable camera poses with no arbitrary user coordinates',()=>{
 for(const aspect of [.46,1,1.73,2.4]){
   assert.ok(visitFov(aspect)<=78);
   const a=arrivalView('fountain',aspect),b=arrivalView('cupola',aspect);
   assert.ok(Math.hypot(a.x,a.z+22.08)>4.3&&a.z> -28);
   assert.ok(Object.values(a).every(Number.isFinite));
   assert.ok(Math.hypot(b.x+.94,b.z+2.49)>5);
   assert.equal(arrivalView('x=0,z=-22.08',aspect),null);
 }
});

test('folded fingers share body attributes, preserve the draw budgets and have opposite directions',()=>{
 for(const [level,budget] of [55200,17000,5800].entries()){
   const atRest=visitorGeometry(level),sign=visitorGeometry(level,true);
   assert.equal(atRest.index!==sign.index,level===0);
   for(const key in sign.attributes)assert.equal(sign.attributes[key],atRest.attributes[key]);
   assert.equal(sign,visitorGeometry(level,true));
   validMesh(sign,budget);
 }
 const hand=gestureGeometry(false,true);
 validMesh(hand,15600);
 validMesh(gestureGeometry(true,true),7800);
 assert.equal(hand.attributes.position,gestureGeometry(false).attributes.position);
 const actor=visitorRig();
 for(const seat of [0,1]){
   actor.pose({...rest,seat,sign:1,active:1,t:1});
   const wrists=[0,1].map(i=>actor.joints[limb(i)+8]);
   const [left,right]=wrists.map(m=>new T.Vector3().setFromMatrixPosition(m));
   // In the reference the wrists overlap vertically, both elbows are
   // level and the raised fingertips stay just under the mouth.
   assert.ok(left.y-right.y>.11&&left.y-right.y<.17&&right.x-left.x>.17);
   const elbows=[0,1].map(i=>new T.Vector3().setFromMatrixPosition(actor.joints[limb(i)+4]));
   assert.ok(Math.abs(elbows[0].y-elbows[1].y)<.052);
   const ends=wrists.map(m=>new T.Vector3(0,.215*handSize.sign,0).applyMatrix4(m));
   const mouth=new T.Vector3(0,1.068,.34).applyMatrix4(actor.joints[HEAD]);
   assert.ok(ends[0].y<right.y-.085&&ends[1].y>left.y+.085&&ends[1].y<mouth.y);
   assert.ok(new T.Vector3(0,0,1).transformDirection(actor.joints[HEAD]).y>.091);
   assert.ok(left.z>.4&&right.z>.4);
   for(const [i,m] of wrists.entries()){
     const direction=new T.Vector3(0,1,0).transformDirection(m);
     assert.ok(direction.y*(2*i-1)>.98);
   }
 }
});

test('the sign keeps a level upper arm, with one forearm sloping to support the raised fingers',()=>{
 const actor=visitorRig();
 for(const seat of [0,1])for(const stride of [-1,0,1]){
   actor.pose({...rest,seat,stride,sign:1,t:1.21,active:1.21,turning:.94});
   const inverse=actor.joints[CHEST].clone().invert();
   const joint=(side,k)=>new T.Vector3().setFromMatrixPosition(actor.joints[limb(side)+k]).applyMatrix4(inverse);
   for(let i=0;i<2;i++){
     const shoulder=joint(i,1),elbow=joint(i,4),wrist=joint(i,8);
     assert.ok(Math.abs(shoulder.y-elbow.y)<.039);
     assert.ok(Math.abs(elbow.x)>.397&&elbow.z>.25);
     assert.ok(wrist.z-elbow.z>.22);
     if(i)assert.ok(elbow.y-wrist.y>.088&&elbow.y-wrist.y<.13);
     else assert.ok(wrist.y>=elbow.y&&wrist.y-elbow.y<.032);
   }
 }
});

test('the first-person sign looks at the backs of the same two posed hands',()=>{
 const actor=visitorRig();
 actor.pose({...rest,sign:1});
 const wrist=i=>actor.joints[limb(i)+8];
 const viewer=[0,1].map(i=>new T.Vector3(0,0,1).transformDirection(wrist(i)));
 actor.hands(0,0,1,1.4,1);
 for(const i of [0,1]){
   const side=2*i-1;
   const anchor=new T.Vector3().setFromMatrixPosition(wrist(i));
   assert.ok(anchor.x*side<-.08);
   assert.ok(new T.Vector3(0,1,0).transformDirection(wrist(i)).y*side>.98);
   assert.ok(new T.Vector3(0,0,1).transformDirection(wrist(i)).dot(viewer[i])<-.95);
 }
});

test('laughing uses a closed smiling gaze, jaw pulses and a clean transition back to neutral',()=>{
 const actor=visitorRig();
 let peak=0,low=1;
 for(let i=0;i<=120;i++){
   const t=i*.025;
   actor.pose({...rest,t,active:t,laugh:1,seat:i%2,photographing:true});
   close(actor.expression.x,1);close(actor.expression.w,0);
   assert.equal(actor.smile.x,1);
   peak=Math.max(peak,actor.smile.y);
   low=Math.min(low,actor.smile.y);
   for(const m of actor.joints)close(m.determinant(),1);
 }
 assert.ok(peak>.99&&low<.57);
 actor.pose({...rest,photographing:true});
 assert.deepEqual(actor.smile.toArray(),[0,0]);
 close(actor.expression.x,0);
});

test('the first-person laugh follows the same arms, fingertips and breathing as the visible body',()=>{
 const visitor=visitorRig(),self=visitorRig();
 const relative=(rig,i)=>rig.joints[CHEST].clone().invert().multiply(rig.joints[i]);
 for(const k of [1,0])for(const t of [.05,.204,.311,.572,1.37,1.49,2.01,3.52,3.8,3.93]){
   const laugh=laughTime(t);
   visitor.pose({...rest,k,t:t+53,id:21,laugh,active:t,seat:Number(laugh===1),turning:.4});
   self.hands(0,0,t,.46,0,laugh,k);
   assert.deepEqual(self.smile.toArray(),visitor.smile.toArray());
   for(let i=DIGITS;i<JOINTS;i++)assert.deepEqual(self.joints[i],visitor.joints[i]);
   for(let i=0;i<2;i++)for(let j=1;j<=8;j++){
     const index=limb(i)+j;
     const a=relative(self,index).elements,b=relative(visitor,index).elements;
     for(let d=0;d<16;d++)close(a[d],b[d]);
   }
 }
 self.hands(0,0,1,1.7,1);
 assert.deepEqual(self.smile.toArray(),[0,0]);
 assert.equal(self.expression.w,-1);
});

// Mirror the vertex shader on one palm or both. The two hands share these matrices.
// Applying only rigid joint centres would miss folds between the joints.
function palmVertices(g,actor,both=false){
 const {position,joint,finish}=g.attributes;
 const points=[],bones=new Set();
 for(const i of g.index.array){
   const side=finish.getZ(i)===12?1:both&&finish.getZ(i)===13?-1:0;
   if(points[i]||!side)continue;
   const b=joint.getY(i),w=joint.getZ(i);
   bones.add(b);
   const rest=new T.Vector3().fromBufferAttribute(position,i);
   rest.x*=side;
   const a=rest.clone();
   if((b-DIGITS)%3!==0)a.applyMatrix4(actor.joints[b-1]);
   a.lerp(rest.applyMatrix4(actor.joints[b]),w);
   a.x*=side;
   const taper=T.MathUtils.smoothstep(position.getY(i),handSize.throat,handSize.palm);
   const open=T.MathUtils.lerp(handSize.rest,1,Math.max(0,actor.expression.w));
   const size=T.MathUtils.lerp(open,handSize.sign,taper*Math.max(0,-actor.expression.w));
   points[i]=a.multiplyScalar(size).applyMatrix4(actor.joints[joint.getX(i)]);
 }
 assert.equal(bones.size,15);
 return points;
}

test('a level laugh keeps the fingers below the frame even during the reach, release and zoom',()=>{
 const self=visitorRig(),mesh=new T.Object3D(),project=laughView(mesh,self);
 const hug=laughGeometry(true),sleeves=laughGeometry(false);
 const transform=new T.Matrix4();
 for(const [aspect,zoom] of [[16/9,1],[.46,1],[1.27,1.72],[2.35,.96]]){
   const camera=new T.PerspectiveCamera(visitFov(aspect),aspect,.102,3550);
   camera.zoom=zoom;camera.updateProjectionMatrix();
   for(const t of [.155,.21,.244,.278,.31,.48,1.37,2.703,3.64,3.72,3.85]){
     const laugh=laughTime(t);
     camera.rotation.set(0,1.12,0,'YXZ');
     project(camera,t,laugh,1);
     assert.ok(mesh.visible);
     assert.equal(mesh.geometry,sleeves);
     // Test the actual geometry on the first frame beyond the sleeve
     // cut, so the index range change cannot pop a fingertip into view.
     camera.rotation.x=-.076;
     project(camera,t,laugh,1);
     assert.equal(mesh.geometry,hug);
     transform.multiplyMatrices(camera.projectionMatrix,mesh.matrix);
     const tips=palmVertices(hug,self,true);
     assert.ok(tips.every(v=>v.applyMatrix4(transform).y < -1));
   }
 }
});

test('looking down progressively reveals the laugh without moving the camera or changing the grip',()=>{
 const self=visitorRig(),mesh=new T.Object3D(),project=laughView(mesh,self);
 const chest=new T.Matrix4(),wrists=[new T.Vector3(),new T.Vector3()];
 const p=new T.Vector3();
 for(const k of [0,1])for(const aspect of [.44,1,1.78,2.31]){
   const camera=new T.PerspectiveCamera(visitFov(aspect),aspect,.102,3550);
   camera.position.set(2,1.67,7);
   let last=-Infinity;
   for(const pitch of [.8,0,-.16,-.33,-.59,-.84,-1.18,-1.42]){
     camera.rotation.set(pitch,1.1,0,'YXZ');
     camera.updateMatrixWorld();
     const eye=camera.matrixWorld.clone();
     project(camera,1.37,1,k);
     camera.updateMatrixWorld();
     assert.deepEqual(camera.matrixWorld,eye);
     assert.equal(mesh.visible,pitch<.8);
     if(!mesh.visible)continue;
     if(!pitch){
       // A sliver of each sleeve should show at the bottom of the frame.
       // Apply the same two joint weights as the live sleeve shader.
       const {position,joint}=mesh.geometry.attributes;
       const pv=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,mesh.matrix);
       const q=new T.Vector3(),sides=new Set();
       for(const i of mesh.geometry.index.array.subarray(0,mesh.geometry.drawRange.count)){
         p.fromBufferAttribute(position,i);
         q.copy(p).applyMatrix4(self.joints[joint.getY(i)]);
         p.applyMatrix4(self.joints[joint.getX(i)]).lerp(q,joint.getZ(i)).applyMatrix4(pv);
         if(p.y>=-1&&Math.abs(p.x)<1){
           assert.ok(p.y<-.78&&Math.abs(p.x)>.35);
           sides.add(Math.sign(p.x));
         }
       }
       assert.equal(sides.size,2);
     }
     chest.copy(self.joints[CHEST]).invert();
     for(let i=0;i<2;i++){
       p.setFromMatrixPosition(self.joints[limb(i)+8]).applyMatrix4(chest);
       if(!pitch)wrists[i].copy(p);
       else close(p.distanceTo(wrists[i]),0);
     }
     p.set(0,.52,.375).applyMatrix4(self.joints[CHEST]).applyMatrix4(mesh.matrix);
     assert.ok(-p.z>camera.near);
     p.applyMatrix4(camera.projectionMatrix);
     assert.ok(p.y>last);
     if(!pitch)assert.ok(p.y < -1);
     if(pitch===-1.42)assert.ok(p.y>-.7&&p.y<-.25);
     last=p.y;
   }
 }
});

function checkFolds(g,points){
 const faces=[],ids=g.index.array;
 for(let k=0;k<ids.length;k+=3){
   const a=points[ids[k]],b=points[ids[k+1]],c=points[ids[k+2]];
   if(!a)continue;
   faces.push({a,b,c,box:new T.Box3().setFromPoints([a,b,c])});
 }
 faces.sort((p,q)=>p.box.min.y-q.box.min.y);
 const ray=new T.Ray(),dir=new T.Vector3(),hit=new T.Vector3();
 function cuts(a,b,t){
   ray.set(a,dir.subVectors(b,a));
   return ray.intersectTriangle(t.a,t.b,t.c,false,hit)&&hit.distanceToSquared(a)<dir.lengthSq();
 }
 const pierces=(p,q)=>cuts(p.a,p.b,q)||cuts(p.b,p.c,q)||cuts(p.c,p.a,q);
 const has=(p,v)=>p.a===v||p.b===v||p.c===v;
 for(let i=0;i<faces.length;i++){
   const p=faces[i];
   for(let j=i+1;j<faces.length;j++){
     const q=faces[j];
     if(q.box.min.y>p.box.max.y)break;
     if(!q.box.intersectsBox(p.box)||has(q,p.a)||has(q,p.b)||has(q,p.c))continue;
     assert.ok(!pierces(p,q)&&!pierces(q,p),'a bent finger intersects another surface');
   }
 }
}

test('the index and middle extend while the other fingers curl without piercing the palm',()=>{
 const actor=visitorRig();
 for(const g of [visitorGeometry(2),visitorGeometry(1),visitorGeometry(0),gestureGeometry(false,true)]){
   for(const sign of [.47,.65,.83,1]){
     actor.pose({...rest,sign});
     checkFolds(g,palmVertices(g,actor));
   }
 }
 const wrist=new T.Matrix4().copy(actor.joints[limb(1)+8]).invert();
 const g=gestureGeometry(false,true),points=palmVertices(g,actor),tips=Array.from({length:5},()=>new T.Box3());
 points.forEach((p,i)=>{
   if(g.attributes.finish.getY(i)<.94)return;
   tips[Math.floor((g.attributes.joint.getY(i)-DIGITS)/3)].expandByPoint(p.applyMatrix4(wrist));
 });
 const [index,middle,ring,little,thumb]=tips.map(box=>box.getCenter(new T.Vector3()));
 assert.ok(index.y>.19&&middle.y>index.y&&middle.x>index.x+.026);
 assert.ok(ring.y<.08*handSize.sign&&little.y<.08*handSize.sign&&thumb.z>ring.z+.018*handSize.sign);
});

test('the two thumbs hook into the sign without cutting through the opposite hand',()=>{
 const rig=visitorRig(),g=gestureGeometry(false,true);
 for(const fp of [true,false])for(const sign of [.78,.94,1]){
   if(fp)rig.hands(0,0,1,.48,sign);
   else rig.pose({...rest,sign});
   checkFolds(g,palmVertices(g,rig,true));
 }
});

test('resting hands stay compact and the sign keeps a narrow wrist and longer fingers',()=>{
 const rig=visitorRig(),g=gestureGeometry(false,true);
 function measure(sign){
   rig.pose({...rest,sign});
   const inv=rig.joints[limb(1)+8].clone().invert();
   let reach=0,wrist=0;
   palmVertices(g,rig).forEach((point,i)=>{
     point.applyMatrix4(inv);
     reach=Math.max(reach,point.length());
     if(g.attributes.position.getY(i)<handSize.throat)wrist=Math.max(wrist,point.length());
   });
   return {reach,wrist};
 }
 const a=measure(0),b=measure(1);
 assert.ok(a.reach>.17&&a.reach<.21);
 assert.ok(b.reach>.25&&b.reach<.29);
 close(a.wrist,b.wrist);
});

test('praying brings the mirrored palms together without crossing the centre plane',()=>{
 const actor=visitorRig(),g=gestureGeometry(false,true);
 for(const fp of [false,true])for(const bend of [.45,.61,.75,1]){
   if(fp)actor.hands(bend,0,1,1.5);
   else actor.pose({...rest,bend});
   const inv=fp?new T.Matrix4():actor.joints[CHEST].clone().invert();
   const hand=palmVertices(g,actor);
   let gap=Infinity;
   hand.forEach(p=>{gap=Math.min(gap,p.applyMatrix4(inv).x)});
   assert.ok(gap>=0);
   if(bend===1){assert.ok(gap<.002);checkFolds(g,hand)}
 }
});

test('a seated visitor lifts off the lap continuously and clears the clasp during the sign',()=>{
 const actor=visitorRig(),g=gestureGeometry(false,true);
 const wrist=()=>new T.Vector3().setFromMatrixPosition(actor.joints[limb(1)+8]);
 for(const action of ['sign','laugh','bend','hi']){
   actor.pose({...rest,seat:1,turning:.79});
   const start=wrist();
   actor.pose({...rest,seat:1,turning:.79,[action]:.001});
   assert.ok(wrist().distanceTo(start)<.001);
 }
 const gem=new T.Vector3(0,.701,.451);
 for(const stride of [-1,0,1])for(const sign of [.2,.51,.72,.86,1]){
   actor.pose({...rest,stride,sign});
   const inv=actor.joints[CHEST].clone().invert();
   const hand=palmVertices(g,actor);
   hand.forEach(point=>assert.ok(point.applyMatrix4(inv).distanceTo(gem)>.027));
 }
});
