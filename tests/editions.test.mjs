import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {Texture} from 'three';
import {benches} from '../src/rooms.js';
import {readingPosition,block,solids,clear,visitFov,rayIsClear,arrivalPainting,arrivalView} from '../src/layout.js';
import {BY_KEY,readingRanges,withinReach,reachRadius,defaultReading} from '../src/protocol.js';
import {works} from '../src/collection.js';
import credits from '../src/credits.json' with {type:'json'};
import editions from '../src/editions.json' with {type:'json'};

test('the front door, room and unknown links never resolve to a boolean exhibit',()=>{
 const exhibits=works.map(work=>({work}));
 for(const view of [null,undefined,'','invalid','constructor','__proto__','toString','angel','creation']){
   const featured=arrivalPainting(view,exhibits);
   assert.equal(featured,null);
   assert.equal(featured?.work.id,undefined);
   assert.equal(arrivalView(view,1.6),null);
 }
 for(const view of ['cupola','fountain','ambulatory','aurora','laurel','cantata','cosmos']){
   assert.ok(arrivalView(view,1.6));
   assert.equal(arrivalPainting(view,exhibits)?.work.id,undefined);
 }
 for(const id of Object.keys(editions)){
   assert.equal(arrivalPainting(id,exhibits)?.work.id,id);
   assert.equal(arrivalPainting(id,[]),null);
 }
});

const file=path=>readFileSync(new URL('../'+path,import.meta.url));
function dimensions(webp){
 assert.equal(webp.toString('ascii',8,16),'WEBPVP8 ');
 return [webp.readUInt16LE(26)&16383,webp.readUInt16LE(28)&16383];
}
test('repainted works preserve the acquisition and its credit with matching on-wall previews',()=>{
 const list=readdirSync(new URL('../art/',import.meta.url));
 const ids=Object.keys(editions);
 assert.ok(ids.length>=12);
 assert.deepEqual(readdirSync(new URL('../art/editions/',import.meta.url)).filter(f=>f.endsWith('.webp')).sort(),
   ids.map(id=>id+'-imagegen.webp').sort());
 for(const [id,{prompt,focus,divide=50,detail}] of Object.entries(editions)){
   assert.ok(typeof detail==='string'&&detail.length>10&&divide>0&&divide<100,id);
   const work=works.find(w=>w.id===id);
   assert.equal(work.kind,'绘画');
   assert.ok(credits[id].url.startsWith('https://'));
   assert.ok(prompt.length>100&&focus.length===2&&focus.every(p=>p>0&&p<1));
   const source=list.filter(name=>name.startsWith(id+'.'));
   assert.equal(source.length,1);
   const paint=file('art/editions/'+id+'-imagegen.webp');
   assert.ok(!paint.equals(file('art/'+source[0])));
   const [w,h]=dimensions(paint);
   const [tw,th]=dimensions(file('assets/arrival/'+id+'-imagegen.webp'));
   const [ow,oh]=dimensions(file('assets/arrival/'+id+'.webp'));
   assert.ok(w>tw&&h>th);
   if(id==='apparition')assert.equal(tw,928,'keep the entrance sharp before streaming');
   else assert.ok(Math.max(tw,th)<=432,'avoid large previews away from the entrance');
   assert.ok(Math.abs(tw/th-w/h)<.01&&Math.abs(w/h-ow/oh)<.01,'aspect '+id);
 }
});

test('the upper gallery bench leaves room to see the whole portrait within reading range',t=>{
 const previous=solids.length;
 t.after(()=>{solids.length=previous});
 const site=BY_KEY.get('pierrot');
 const pt={x:site.x+.12,y:8.66,z:site.z},size=[3.07,3.798,.2];
 const normal=Math.PI/2,aspect=16/9,limit=reachRadius(site)-.25;
 const straight=readingPosition(site,pt,normal,size,limit,aspect);
 assert.ok(Math.abs(straight.yaw-normal)<.001);
 for(const b of benches)block(b.x,b.z,b.length,.815,b.yaw,'bench',b.level);
 assert.equal(clear(straight.x,straight.z,.445,false,site.level),false);
 for(const range of readingRanges){
   const p=readingPosition(site,pt,normal,size,reachRadius(site,range)-.25,aspect);
   assert.ok(p&&p.level===1&&clear(p.x,p.z,.445,false,1)&&rayIsClear(p,pt));
   assert.ok(withinReach(site,p.x,p.z,null,range,p.level));
   if(range===readingRanges[defaultReading]){
     const d=Math.hypot(p.x-pt.x,p.z-pt.z);
     assert.ok(Math.abs(p.yaw-normal)<.2);
     assert.ok(size[1]/(d*2*Math.tan(visitFov(aspect)*Math.PI/360))<.8);
   }
 }
});

test('a reduced-motion stop within one throttle interval still upgrades the final view, only once',async t=>{
 globalThis.matchMedia=()=>({matches:true});
 globalThis.window={tiles:{front:'entry',back:'entry'},files:{front:'data:image/webp;base64,AA==',back:'data:image/webp;base64,AQ=='}};
 globalThis.document={hidden:false,querySelector:()=>null};
 let decodes=0,wakes=0;
 globalThis.Image=class {
    width=1672;height=941;naturalWidth=1672;
    async decode(){decodes++}
 };
 const {galleryTextures}=await import('../src/stream.js');
 const {maps}=await import('../src/fabric.js');
 const exhibits=['front','back'].map((id,i)=>{
   maps[id]=new Texture({width:432,height:243});
   return {work:{id,hall:0,level:0},pt:{x:0,y:2.4,z:i?4:-4},yaw:i*Math.PI,
    hit:{geometry:{parameters:{width:4,height:2.25}}}};
 });
 t.after(()=>{
   delete maps.front;delete maps.back;
   for(const key of ['Image','matchMedia','window','document'])delete globalThis[key];
 });
 t.mock.timers.enable({apis:['setTimeout']});
 const pos={x:0,z:0,yaw:0,pitch:0},camera={fov:60,aspect:1.6,zoom:1};
 const renderer={capabilities:{maxTextureSize:4096},domElement:{height:864}};
 const stream=galleryTextures({pos,camera,renderer,quality:{mode:'auto'},request:()=>wakes++},exhibits);
 const start=performance.now()+2000;
 stream.visit(start);
 await stream.pending.get('front').promise;
 assert.equal(maps.front.image.width,1672);
 const baseline=wakes;
 pos.yaw=Math.PI;
 for(let i=1;i<40;i++)stream.visit(start+i*10);
 assert.equal(maps.back.image.width,432);
 t.mock.timers.tick(409);
 assert.equal(wakes,baseline);
 t.mock.timers.tick(11);
 assert.equal(wakes,baseline+1);
 stream.visit(start+430);
 await stream.pending.get('back').promise;
 assert.equal(maps.back.image.width,1672);
 // Preparing a 4K photo cannot add any pixels to an already native image.
 assert.equal(await stream.prepare(),true);
 assert.equal(decodes,2);
 stream.release();
 t.mock.timers.tick(2500);
 assert.equal(wakes,baseline+2);
});

test('photo textures stay sharp until capture and give memory back to the active room',async t=>{
 globalThis.matchMedia=()=>({matches:true});
 globalThis.window={tiles:{zenith:'sky',ivory:'floor'},files:{zenith:'data:image/webp;base64,AA==',ivory:'data:image/webp;base64,AQ=='}};
 globalThis.document={hidden:false,querySelector:()=>null};
 globalThis.Image=class {width=2048;height=2048;naturalWidth=2048;async decode(){}};
 const {galleryTextures}=await import('../src/stream.js');
 const {maps}=await import('../src/fabric.js');
 const preview={width:256,height:256};
 maps.zenith=new Texture(preview);maps.ivory=new Texture(preview);
 t.after(()=>{
   delete maps.zenith;delete maps.ivory;
   for(const key of ['Image','matchMedia','window','document'])delete globalThis[key];
 });
 const pos={x:0,z:-16,yaw:0,pitch:0},camera={fov:60,aspect:1.6,zoom:1};
 const renderer={capabilities:{maxTextureSize:4096},domElement:{height:864}};
 const stream=galleryTextures({pos,camera,renderer,quality:{mode:'eco'},request(){}},[]);
 const start=performance.now()+2000;
 stream.visit(start);
 await stream.pending.get('zenith').promise;
 assert.equal(await stream.prepare(),true);
 assert.equal(maps.zenith.image.width,2048);
 assert.equal(maps.ivory.image.width,2048);
 stream.release();
 assert.equal(maps.zenith.image.width,2048);
 assert.equal(maps.ivory.image,preview);
 pos.z=2;stream.visit(start+600);
 await stream.pending.get('ivory').promise;
 assert.equal(maps.ivory.image.width,2048);
 assert.equal(maps.zenith.image,preview);
 assert.deepEqual([...stream.ready.keys()],['ivory']);
});
