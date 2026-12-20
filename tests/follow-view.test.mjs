import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera} from 'three';
import {block,post,solids,clear} from '../src/layout.js';
import {body,moveBody,turn} from '../src/locomotion.js';
import {packPose} from '../src/protocol.js';
import {cameraFraction,followView,frameWork,normalDistance,closestDistance,furthestDistance} from '../src/follow-view.js';

const close=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<=tolerance,`${a} differs from ${b}`);
function fixture(){
 const pos={x:0,z:0,yaw:0,pitch:0,seat:0,lift:0,crouched:false};
 const prefs={third:true,distance:normalDistance};
 const reduce={matches:false},stride=body();
 const view=followView(pos,prefs,reduce);
 const camera=new PerspectiveCamera(60,1.7,.102,3550);
 const offset={x:0,y:0,z:0,zoom:1};
 let t=500;
 function frame(dt=16){t+=dt;return view.aim(camera,offset,stride,t)}
 frame();
 return {view,pos,prefs,reduce,camera,stride,offset,frame,now:()=>t};
}

test('idle 360 degree orbit and front/rear shortcut keep the published pose intact',()=>{
 const {view,pos,camera,frame,now}=fixture();
 const initial=packPose(pos);
 const start=camera.position.clone();
 view.reverse(now());
 frame(170);assert.ok(camera.rotation.y>0&&camera.rotation.y<Math.PI);
 for(let i=0;i<75;i++)frame();
 close(camera.position.x,0,.002);
 assert.ok(camera.position.z<-3);
 close(view.yaw,Math.PI);
 assert.deepStrictEqual(packPose(pos),initial);
 view.reverse(now());frame(70);
 view.orbit(.15,.04);
 const held=view.yaw;
 for(let i=0;i<80;i++)frame();
 close(view.yaw,held);
 assert.ok(camera.position.distanceTo(start)>3);
 assert.deepStrictEqual(packPose(pos),initial);
 view.release();
 close(pos.yaw,held);close(pos.pitch,camera.rotation.x);
});

test('returning from the front restores the exact orbit over a seated visitor',()=>{
 const {view,frame,now,camera,pos,reduce}=fixture();
 pos.seat=1;pos.pitch=.416;pos.yaw=-1.7;
 reduce.matches=true;view.reset();view.orbit(.18,.077);frame();
 const start=camera.position.clone(),angle=view.yaw,elevation=view.pitch;
 view.reverse(now());frame();
 assert.ok(camera.position.distanceTo(start)>4.5);
 view.reverse(now());frame();
 close(camera.position.distanceTo(start),0);
 close(turn(view.yaw,angle),0);close(view.pitch,elevation);
});

test('movement is screen-relative on all sides, including approaching the lens',()=>{
 for(const angle of [0,.59,-Math.PI/2,Math.PI,7.654])for(const [forward,side] of [[1,0],[-1,0],[0,1],[0,-1],[1,1]]){
   const {view,pos,stride,frame}=fixture();
   view.orbit(angle,0);
   for(let i=0;i<110;i++){
     const {x,z}=pos;
     moveBody(stride,pos,{forward,side},1/120,view.yaw);
     view.steer(pos.x-x,pos.z-z,1/120);
     frame(1000/120);
   }
   const direction=angle-Math.atan2(side,forward);
   close(turn(direction,pos.yaw),0,.00001);
   close(view.yaw,angle);close(turn(direction,Math.atan2(-pos.x,-pos.z)),0);
 }
});

test('strafing does not move the camera into the avatar or shift the view vertically',()=>{
 const {view,pos,camera,frame}=fixture();
 const start=camera.position.clone();
 for(const x of [1,-1]){
   for(let j=0;j<65;j++){view.steer(x,0,1/60);frame()}
   close(turn(pos.yaw,-Math.sign(x)*Math.PI/2),0,.001);
   close(camera.position.distanceTo(start),0);
 }
});

test('a thin frame or column between player and lens occludes even when the endpoint is clear',()=>{
 const size=solids.length;
 try{
   block(0,1.72,4,.09,.33,'frame');
   assert.ok(clear(0,3.2,.239,true));
   const f=cameraFraction(0,0,0,3.2);
   assert.ok(f>.4&&f<.49);
   assert.ok(clear(0,3.2*f,.239,true));
   assert.ok(!clear(0,3.2*f+.004,.239,true));
   post(1.6,0,.34);
   const column=cameraFraction(0,0,3.6,0);
   close(column*3.6,1.6-.34-.239,.003);
   block(0,-1.57,3,.8,0,'bench');
   close(cameraFraction(0,0,0,-3.2),1);
 }finally{solids.length=size}
});

test('a wall shortens the lens immediately, clears the head and extends smoothly on exit',()=>{
 const size=solids.length;
 try{
   block(0,4,6,.25);
   const {view,frame,pos,camera}=fixture();
   pos.z=3.39;
   let f=frame();
   assert.ok(camera.position.z<3.64&&camera.position.z>=pos.z);
   close(f.fade,0);
   assert.ok(view.enabled);
   pos.z=0;f=frame();
   assert.ok(camera.position.z>0&&camera.position.z<1.6&&f.moving);
   for(let i=0;i<90;i++)f=frame();
   close(f.fade,1);close(camera.position.z,normalDistance);
   assert.equal(f.moving,false);
   pos.z=2.56;
   for(let i=0;i<35;i++)f=frame();
   assert.equal(f.fade,0);
   for(const z of [2.5,2.54,2.5,2.55]){pos.z=z;assert.equal(frame().fade,0)}
 }finally{solids.length=size}
});

test('a guided arrival frames a narrow sculpture and a tall painting from the correct side of the shoulder',()=>{
 for(const distance of [closestDistance,normalDistance,furthestDistance])for(const seated of [false,true]){
   const {pos,view,prefs,camera,frame}=fixture();
   prefs.distance=distance;
   const focus=camera.position.clone().set(.6,seated?3.41:2.74,seated?-2.94:-4.72);
   const spot=frameWork(camera,distance,pos,focus,seated);
   close(spot.x,pos.x);close(spot.z,pos.z);
   Object.assign(pos,spot,{seat:seated?5:0});
   view.reset();frame();camera.updateMatrixWorld();
   const projected=focus.project(camera);
   close(projected.x,0,.001);close(projected.y,0,.003);
 }
});

test('distance is bounded and independent of body, bench, camera aspect and user motion preference',()=>{
 const {view,prefs,frame,pos,camera,reduce,now}=fixture();
 reduce.matches=true;
 view.dolly(-500);frame();
 close(prefs.distance,closestDistance);
 view.reverse(now());frame();close(view.yaw,Math.PI);
 camera.aspect=.425;camera.fov=78;
 const near=frame();
 assert.equal(near.fade,1);
 assert.ok(-camera.position.z>1.8);
 view.dolly(500);frame();close(prefs.distance,furthestDistance);
 view.orbit(0,50);frame();
 close(camera.rotation.x,Math.PI/2);
 assert.ok(camera.position.y>.6&&Math.abs(camera.position.z)>1.4);
 view.orbit(0,-50);pos.lift=.695;frame();
 assert.ok(camera.position.y<3.6&&camera.position.y>2.2);
 pos.seat=1;pos.lift=0;frame();assert.equal(view.enabled,true);
 assert.equal(prefs.distance,furthestDistance);
});
