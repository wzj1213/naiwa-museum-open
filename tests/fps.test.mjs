import test,{afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {block,post,seatHeight,bounds,solids,radius} from '../src/layout.js';
import {body,moveBody,jump,halt,verticalOffset,pathTo,follow,unsettled} from '../src/locomotion.js';
import {packPose,VERSION,STRIDE,FRAME,peerState} from '../src/protocol.js';
import {Ensemble} from '../server/ensemble.mjs';

const make=()=>({x:0,z:0,yaw:0,pitch:0});
const tick=(b,p,ms=1/120,forward=0,side=0,crouch=false,run=false)=>moveBody(b,p,{side,forward,pace:1,run,crouch},ms);
afterEach(()=>solids.length=0);
test('a single leap is frame-rate independent, airborne presses cannot double jump',()=>{
 for(const fps of [24,30,60,90,120,144,240]){
   const p=make(),b=body();
   jump(b);let max=0;
   for(let i=0;i<fps;i++){
     if(i===Math.floor(.097*fps))jump(b);
     tick(b,p,1/fps);
     max=Math.max(max,b.y);
   }
   assert.ok(max>.689&&max<.702);assert.equal(b.y,0);assert.ok(b.grounded);
 }
});
test('short landing buffer, crouch eye height and standing height after release',()=>{
 const p=make(),b=body();
 jump(b);for(let j=0;j<54;j++)tick(b,p);jump(b);
 for(let j=0;j<20;j++)tick(b,p);
 assert.ok(b.y>.26&&b.vy>0);
 for(let j=0;j<86;j++)tick(b,p,1/120,0,0,true);
 assert.ok(p.crouched);assert.ok(Math.abs(verticalOffset(b,true)+.55)<.0001);
 assert.equal(unsettled(b,false,true),false);
 assert.equal(unsettled(b,false,false),true);
 for(let j=0;j<70;j++)tick(b,p);
 assert.equal(verticalOffset(b,true),0);
});
test('a jumper can land on a bench, then step off with a short grace interval',()=>{
 block(0,-1.44,3.5,.815,0,'bench');
 const p=make(),b=body();
 for(let j=0;j<120;j++)tick(b,p,1/120,1);
 const z=p.z;assert.ok(z>-.73);
 jump(b);for(let j=0;j<23;j++)tick(b,p,1/120,1);
 for(let j=0;j<55;j++)tick(b,p);
 assert.equal(b.y,seatHeight);
 for(let i=0;i<180&&b.grounded;i++)tick(b,p,1/120,1);
 assert.ok(!b.grounded&&b.coyote>0);
 jump(b);tick(b,p);assert.ok(b.vy>0);
 for(let j=0;j<140;j++)tick(b,p);
 assert.equal(b.y,0);assert.ok(p.z<z-.88);
});
test('upward motion never bypasses railings, walls or art and horizontal inertia survives a turn',()=>{
 const p=make(),b=body();
 post(0,-2.2,.5,'statue');
 jump(b);for(let i=0;i<120;i++)tick(b,p,1/120,1,0,false,true);
 assert.ok(p.z>=-2.2+.5+radius-.001);
 solids.length=0;halt(b,p);
 for(let i=0;i<23;i++)tick(b,p,1/120,1);
 jump(b);tick(b,p,1/120,1);
 const start=p.z;p.yaw=Math.PI*.5;
 for(let i=0;i<11;i++)tick(b,p);
 assert.ok(start-p.z>.27&&Math.abs(p.x)<.001);
 for(let i=0;i<800;i++){if(i%72===0)jump(b);tick(b,p,1/120,1,0,false,true)}
 assert.equal(p.x,-29+radius); // the original nave is narrower than the south wing
 Object.assign(p,{x:-44,z:67});halt(b,p);
 for(let i=0;i<270;i++)tick(b,p,1/120,1,0,false,true);
 assert.equal(p.x,bounds.left+radius);
});
test('a guide leaving a bench respects support and lands without snapping or sliding',()=>{
 block(0,0,3.1,.816,0,'bench');
 const p=make(),b=body();
 b.y=p.lift=seatHeight;
 const goal={x:0,z:-5.5},path=pathTo(p,[goal]);
 let falling=0;
 for(let i=0;i<480&&!path.done;i++){
   const prevZ=p.z,prevY=b.y;
   follow(path,p,1/120,1,b);
   if(!b.grounded)falling++;
   assert.ok(Math.abs(prevZ-p.z)<.06);
   assert.ok(Math.abs(prevY-b.y)<.056);
 }
 assert.ok(falling>15&&path.done&&b.grounded);
 assert.equal(b.y,0);assert.equal(p.lift,0);assert.ok(Math.abs(p.z-goal.z)<.005);
});
test('one packed byte carries both foot elevation and crouch to another client',()=>{
 const state=new Ensemble(),frames=[];
 const connect=()=>state.join({send:f=>frames.push(f),readyState:1,bufferedAmount:0},{v:VERSION,party:''});
 const a=connect(),b=connect();
 state.receive(a,Buffer.from(packPose({...make(),x:3})));
 state.receive(b,Buffer.from(packPose({...make(),lift:1.25,crouched:true})));
 state.tick();
 const packet=frames.find(f=>f[0]===FRAME);
 assert.equal(packet.length,1+STRIDE);
 const view=peerState(new DataView(packet.buffer,packet.byteOffset,packet.byteLength),1);
 assert.equal(view.lift,1.25);assert.equal(view.crouch,1);
});
