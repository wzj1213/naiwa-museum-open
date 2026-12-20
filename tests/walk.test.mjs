import test,{afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {block,post,solids,radius,clear,homeView} from '../src/layout.js';
import {body,moveBody,halt,turn,gait,unsettled,pathTo,follow} from '../src/locomotion.js';

const point=()=>({x:0,z:0,pitch:0,yaw:0});
const go={side:0,forward:1,pace:1};
const stop={...go,forward:0};
const rates=[24,30,60,90,120,144,240];
const length=p=>Math.hypot(p.x,p.z);
const close=(number,expected,delta=.00001)=>assert.ok(Math.abs(number-expected)<delta,`${number} vs ${expected}`);
afterEach(()=>{solids.length=0});

function trial(hz,controls){
 const b=body(),p=point();
 for(let i=0;i<hz;i++)moveBody(b,p,controls,1/hz);
 const d=length(p);
 for(let i=0;i<hz;i++)moveBody(b,p,stop,1/hz);
 return {d,coast:length(p)-d};
}

test('frame rate and diagonal motion do not change distance',()=>{
 const base=trial(120,go);
 for(const hz of rates){
   const walk=trial(hz,go),diagonal=trial(hz,{...go,side:1});
   close(walk.d,base.d);close(diagonal.d,base.d);
   close(walk.coast,base.coast,.0002);
   assert.ok(walk.coast<.09);
   assert.ok(trial(hz,{...go,run:true}).coast<.17);
   assert.ok(trial(hz,{...go,slow:true}).coast<.04);
 }
});
test('very short taps register and reversal responds within 40 ms',()=>{
 const b=body(),p=point();
 moveBody(b,p,go,.012);
 assert.ok(-p.z>.001);
 for(let i=0;i<120;i++)moveBody(b,p,go,1/120);
 const backwards={...go,forward:-1};
 for(let i=0;i<4;i++)moveBody(b,p,backwards,.01);
 assert.ok(b.forward<0);
});
test('pressing into a wall slides along it without storing momentum',()=>{
 block(0,-1,16,.2);
 const p=point(),b=body();
 for(let i=0;i<240;i++)moveBody(b,p,{...go,side:1},1/120);
 assert.ok(p.x>4.42);
 close(p.z,-.9+radius);close(b.forward,0);
 const x=p.x,z=p.z;
 halt(b);
 moveBody(b,p,stop,.04);
 close(p.x,x);close(p.z,z);assert.equal(unsettled(b,false),false);
});
test('entrance sightline clears the basin, bench and garden portal',()=>{
 post(-.94,-2.49,3.674,'statue');
 block(6.545,-8.755,3.314,.815,0,'bench');
 block(6.6,-12,8.80,.438);block(1.62,-12,1.164,1.012);
 post(1.766,-11.498,.37*1.194);
 for(const hz of rates){
   const p=homeView(1.6),start={...p},b=body();
   for(let i=0;i<7*hz;i++){
     moveBody(b,p,go,1/hz);
     assert.ok(clear(p.x,p.z,radius-.00001));
     close((start.x-p.x)*Math.cos(p.yaw),(start.z-p.z)*Math.sin(p.yaw));
   }
   assert.ok(p.z< -13);
 }
});
test('turns take the shortest arc and a route never cuts through a plinth',()=>{
 close(turn(Math.PI-.03,-Math.PI+.03),.06);
 post(0,0,1.1,'statue');
 const p={x:-3,z:1.1,yaw:0,pitch:0};
 const end={x:3,z:1.1,yaw:-2.43,pitch:.245};
 const path=pathTo(p,[{x:-1.5,z:2},{x:1.5,z:2},end]);
 for(let i=0;i<1500&&!path.done;i++){
    const yaw=p.yaw;follow(path,p,1/120);
    assert.ok(Math.abs(turn(yaw,p.yaw))<2.431/120);
    assert.ok(clear(p.x,p.z,.3149));
 }
 assert.equal(path.done,true);
 for(const k of Object.keys(end))close(p[k],end[k]);
});
test('reduced motion suppresses gait and sprint lens changes, retains deliberate zoom',()=>{
 const b=body();
 for(let i=0;i<36;i++)gait(b,.104,1/60,true,true,true);
 assert.equal(b.run,0);assert.equal(b.sway,0);assert.equal(b.focus,1);
 b.scroll=.2;halt(b);
 assert.equal(unsettled(b,false),false);
});
