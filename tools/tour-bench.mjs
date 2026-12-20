// Local diagnostic build only. Measure submitted work, not display FPS.
// No images, private profile, remote account or public server are required.
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {museumServer} from '../serve.mjs';

const root=fileURLToPath(new URL('../review/',import.meta.url));
const low=process.argv.includes('--low');
const server=museumServer({root,origin:null});
let browser;
try{
 server.app.listen(0,'127.0.0.1');
 await once(server.app,'listening');
 browser=await chromium.launch({
   ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
   args:['--enable-webgl','--enable-unsafe-swiftshader']
 });
 const page=await browser.newPage({viewport:{width:1280,height:745},reducedMotion:'reduce'});
 page.setDefaultTimeout(120000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 if(low)await page.addInitScript(()=>{
   Object.defineProperty(navigator,'deviceMemory',{value:4});
   Object.defineProperty(navigator,'hardwareConcurrency',{value:4});
 });
 await page.goto('http://127.0.0.1:'+server.app.address().port+'/');
 await page.waitForFunction(()=>!!document.body.dataset.ready);
 assert.equal(await page.getAttribute('body','data-ready'),'yes',await page.textContent('#arrival-help'));
 const info=await page.evaluate(()=>{
   const {renderer,quality,soft,atmosphere}=window.check;
   const {width,height}=renderer.domElement;
   atmosphere.syncClock(1800000000000+30000*11);
   return {width,height,low:quality.low,software:!!soft,
     readyMs:Math.round(performance.getEntriesByName('museum:ready')[0].startTime)};
 });
 console.log(JSON.stringify({...info,simulatedDeviceHints:low}));
 const shots={home:0,bridge:13,gallery:'watch',oath:'oath',
   garden:{x:2.56,z:-27.16,yaw:3.15,pitch:.598},west:14,hall:3,valley:{x:1.4,z:-26.7,yaw:0,pitch:-.08}};
 await page.waitForTimeout(1600);
 for(const [label,target] of Object.entries(shots)){
   const stats=await page.evaluate(async target=>{
     const {walkUI,renderer:r,exhibits,pos,zones,stream,render,floor}=window.check;
     const p=typeof target==='string'?walkUI.readingSpot(exhibits.find(ex=>ex.work.id===target)):
       typeof target==='number'?zones[target]:target;
     walkUI.interrupt();
     Object.assign(pos,{x:p.x,z:p.z,yaw:p.yaw,pitch:p.pitch,level:p.level||0,seat:0});
     walkUI.refresh();render();
     // Advance the throttle for this one view. Wait for each visible map
     // before resetting counters, so lazy uploads do not skew the samples.
     for(let i=0;i<5;i++){
       window.tourTime=Math.max(window.tourTime||0,performance.now())+600;
       stream.visit(window.tourTime);
       await Promise.all([...stream.pending.values()].map(j=>j.promise));
       render();
       if(!stream.pending.size)break;
     }
     r.info.autoReset=false;
     try{
       // Count one complete draw including the reflection where visible.
       floor.refl.forceUpdate=true;
       r.info.reset();render();
       return {calls:r.info.render.calls,triangles:r.info.render.triangles,
         textures:r.info.memory.textures,upgraded:stream.ready.size};
     }finally{floor.refl.forceUpdate=false;r.info.autoReset=true}
   },target);
   assert.ok(stats.triangles>1000&&stats.calls>0,label);
   console.log(JSON.stringify({view:label,...stats}));
 }
 // Inspect the same centre ray as E. A link that ends on the wrong floor,
 // on a bench, behind a frame, or too far from the work fails the run.
 let checked=0;
 for(const [width,height] of [[1460,885],[390,844],[844,390],[320,568],[3440,1440]]){
   await page.setViewportSize({width,height});
   await page.waitForFunction(()=>Math.abs(check.camera.aspect-innerWidth/innerHeight)<.001);
   for(const third of [false,true]){
     if(await page.evaluate(()=>check.walkUI.third)!==third)await page.keyboard.press('n');
     await page.waitForFunction(value=>check.walkUI.third===value,third);
     const result=await page.evaluate(()=>{
       const {walkUI:w,camera:c,pos,exhibits,clear,roomAt}=window.check;
       const range=document.getElementById('reading-range');
       const failures=[];
       let count=0;
       for(let i=Number(range.min);i<=Number(range.max);i++){
         range.value=i;range.dispatchEvent(new Event('input'));
         for(const ex of exhibits){
           const p=w.readingSpot(ex),id=ex.work.id;
           count++;
           w.interrupt();
           Object.assign(pos,{x:p.x,z:p.z,yaw:p.yaw,pitch:p.pitch,level:p.level||0,seat:0});
           w.refresh();w.aim(c,performance.now());c.updateMatrixWorld();
           const hit=w.pick(innerWidth/2,innerHeight/2);
           if(!clear(p.x,p.z,.445,false,pos.level)||roomAt(p.x,p.z,pos.level)!==ex.work.hall||
             hit.ex?.work.id!==id)failures.push({id,range:i,hit:hit.ex?.work.id});
         }
       }
       return {count,failures};
     });
     assert.ok(result.count>0);
     assert.deepEqual(result.failures,[],JSON.stringify({width,height,third,failures:result.failures.slice(0,12)}));
     checked+=result.count;
   }
 }
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({readingPositions:checked,failed:0}));
}finally{
 try{await browser?.close()}finally{await server.close()}
}
