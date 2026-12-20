import test from 'node:test';
import assert from 'node:assert/strict';
import {Texture} from 'three';

globalThis.matchMedia=()=>({matches:true});
const {galleryTextures}=await import('../src/stream.js');
const {maps}=await import('../src/fabric.js');
const {outputModes,dimensions}=await import('../src/quality.js');

test('portrait and landscape output respect pixel and device limits',()=>{
 for(const [w,h] of [[1440,810],[810,1440]]){
   const target=w>h?[3840,2160]:[2160,3840];
   assert.deepEqual(dimensions(w,h,Infinity,4096,3840*2160),target);
   assert.equal(Math.max(...dimensions(w,h,Infinity,2048,3840*2160)),2048);
 }
});

test('auto resolution recovers even if the last idle frame stops the render loop',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const buttons=['auto','eco','ultra'].map(quality=>({dataset:{quality},setAttribute(){}}));
 const gl={MAX_VIEWPORT_DIMS:1,getParameter:key=>key===1?[4096,4096]:4096,isContextLost:()=>false};
 const renderer={getContext:()=>gl,domElement:{width:1800,height:1100}};
 let resizes=0;
 globalThis.devicePixelRatio=1;
 const storage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null,setItem(){}}});
 t.after(()=>{if(storage)Object.defineProperty(globalThis,'localStorage',storage);else delete globalThis.localStorage});
 globalThis.document={getElementById:()=>({addEventListener(){}}),querySelectorAll:()=>buttons};
 t.after(()=>{delete globalThis.devicePixelRatio;delete globalThis.document});
 const quality=outputModes({renderer,small:false,soft:true,resize:()=>resizes++});
 const full=quality.size(1800,1100);
 for(let i=1;i<=12;i++)quality.motion(i*40,true);
 assert.ok(quality.adapted);
 assert.ok(quality.size(1800,1100).x<full.x);
 quality.motion(520,false);
 t.mock.timers.tick(640);
 quality.motion(1160,true);
 t.mock.timers.tick(300);
 assert.ok(quality.adapted,'walking cancels the delayed restore');
 quality.motion(1460,false);
 t.mock.timers.tick(590);
 assert.equal(quality.adapted,false);
 assert.deepEqual(quality.size(1800,1100),full);
 assert.equal(resizes,2);
 for(let i=1;i<=7;i++)quality.motion(2100+i*210,true);
 assert.ok(quality.adapted,'a slow GPU should still qualify for adaptive resolution');
 quality.motion(3600,false);
 buttons[1].onclick();
 t.mock.timers.tick(1000);
 assert.equal(quality.mode,'eco');
 assert.equal(resizes,4);
});

test('a shutter timeout releases queued textures and a stalled decode frees its slot',async t=>{
 const keys=['zenith','ivory','strip','fresco','gild','plaster','pavestone'];
 globalThis.window={files:{},tiles:{}};
 globalThis.document={hidden:false,querySelector:()=>null};
 const starts=[];
 let aborted=0;
 globalThis.Image=class {
   width=2048;height=1024;
   decode(){return new Promise(done=>starts.push(done))}
   removeAttribute(name){assert.equal(name,'src');aborted++}
 };
 for(const key of keys){
   window.files[key]='data:image/webp;base64,AA==';window.tiles[key]='preview';
   maps[key]=new Texture({width:256,height:128});
 }
 t.after(()=>{
   for(const key of keys)delete maps[key];
   for(const key of ['Image','window','document'])delete globalThis[key];
 });
 t.mock.timers.enable({apis:['setTimeout']});
 const pos={x:0,z:-16,yaw:0,pitch:0},camera={fov:60,aspect:1.6,zoom:1};
 const renderer={capabilities:{maxTextureSize:4096},domElement:{height:864}};
 const stream=galleryTextures({pos,camera,renderer,quality:{mode:'eco'},request(){}},[]);
 stream.visit(performance.now()+2000);
 const photo=stream.prepare();
 assert.equal(starts.length,2);
 assert.ok(stream.pending.size>2);
 t.mock.timers.tick(8500);
 assert.equal(await photo,false);
 stream.release();
 assert.equal(stream.pending.size,2);
 const active=Array.from(stream.pending.values(),job=>job.promise);
 starts[0]();
 assert.equal(await active[0],true);
 t.mock.timers.tick(21501);
 assert.equal(await active[1],false);
 assert.equal(aborted,1);
 assert.equal(starts.length,2,'a late preview should not start a new 4K decode');
 assert.equal(stream.pending.size,0);
});
