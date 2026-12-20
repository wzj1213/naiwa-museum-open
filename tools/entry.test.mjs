// Browser tests target a fresh production build, without the diagnostic API.
import {test} from 'node:test';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {museumServer} from '../serve.mjs';

test('public entrances, gestures and recovery in the published museum',async t=>{
 const server=museumServer({origin:null});
 server.app.listen(0,'127.0.0.1');
 await once(server.app,'listening');
 const url='http://127.0.0.1:'+server.app.address().port+'/';
 let browser;
 t.after(async()=>{try{await browser?.close()}finally{await server.close()}});
 browser=await chromium.launch({
   ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
   args:['--enable-webgl','--enable-unsafe-swiftshader']
 });
 const page=await browser.newPage({viewport:{width:1056,height:656},reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(120000);
 const ready=async(name)=>{
   await page.waitForFunction(()=>!!document.body.dataset.ready);
   assert.equal(await page.getAttribute('body','data-ready'),'yes',await page.textContent('#arrival-help'));
   assert.equal(await page.locator('#loading').isVisible(),false);
   assert.equal(await page.evaluate(()=>typeof window.check),'undefined');
   if(name)await page.waitForFunction(title=>document.getElementById('zone-name').textContent===title,name,{timeout:9000});
   assert.deepEqual(errors,[]);
 };
 await t.test('home is a working 3D entrance and requests each pack only once',async()=>{
   await page.goto(url);
   await ready('天使圣殿');
   const files=await page.evaluate(()=>performance.getEntriesByType('resource')
     .filter(r=>r.name.endsWith('.bin')&&r.transferSize>0).map(r=>r.name));
   assert.ok(files.length>=5);
   assert.equal(files.length,new Set(files).size);
   assert.equal(await page.getAttribute('#music','aria-pressed'),'true');
   await page.keyboard.press('n');
   assert.equal(await page.getAttribute('#perspective','aria-pressed'),'true');
   await page.keyboard.press('n');
   await page.keyboard.press('r');
   await page.waitForSelector('#repertoire[open]',{timeout:8000});
   assert.equal(await page.locator('#act-list button').count(),4);
   await page.keyboard.press('Escape');
   await page.locator('#music').click();
   assert.equal(await page.getAttribute('#music','aria-pressed'),'false');
 });
 await t.test('invalid deep link returns to the nave and respects the saved mute',async()=>{
   await page.goto(url+'?view=not-a-painting');
   await ready('天使圣殿');
   assert.equal(await page.getAttribute('#music','aria-pressed'),'false');
 });
 await t.test('the gallery displays software and media terms separately',async()=>{
   await page.keyboard.press('g');
   await page.locator('#sources').click();
   await page.waitForSelector('#imprint[open]');
   const text=await page.textContent('#source-body');
   assert.match(text,/Copyright \(c\) 2026 Naiwa Museum contributors/);
   assert.match(text,/再分发许可仍待确认/);
   assert.match(text,/SIL OPEN FONT LICENSE/i);
   assert.deepEqual(errors,[]);
 });
 await t.test('an invitation joins a second browser to the same group without sharing page parameters',async()=>{
   await page.goto(url+'?syncStats=1');
   await ready();
   await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
   await page.keyboard.press('p');
   await page.waitForSelector('#companions[open]');
   await page.locator('#invite').click();
   const link=new URL(await page.inputValue('#copy-url'));
   assert.equal(link.origin+'/',url);
   assert.equal(link.search,'');
   assert.match(link.hash,/^#join=[A-Z0-9]{8}$/);
   const guest=await browser.newPage({viewport:{width:900,height:600},reducedMotion:'reduce'});
   guest.on('pageerror',err=>errors.push(err.message));
   try{
     await guest.goto(link.href);
     await guest.waitForSelector('body[data-ready="yes"]',{timeout:120000});
     await guest.keyboard.press('p');
     await Promise.all([page,guest].map(p=>p.waitForSelector('#party-rows button',{timeout:30000})));
     for(const client of [page,guest])assert.equal(await client.locator('#party-rows button').count(),1);
     assert.equal(server.ensemble.members.size,2);
   }finally{await guest.close()}
   await page.waitForSelector('#party-rows button',{state:'detached',timeout:30000});
   assert.deepEqual(errors,[]);
 });
 await t.test('one damaged painting recovers its own preview without redownloading the gallery',async()=>{
   const pack='**/assets/nave-*.bin',hits=[];
   const preview=r=>{if(r.url().includes('-entry-'))hits.push(r.url())};
   page.on('request',preview);
   await page.route(pack,async route=>{
     const response=await route.fetch();
     const body=await response.body();
     // Keep the length and RIFF/WEBP header intact, break just the first image.
     body.fill(0,16,4+body.readUInt32LE(0));
     await route.fulfill({contentType:'application/octet-stream',body});
   });
   try{
     await page.goto(url);
     await ready('天使圣殿');
     const expected=await page.evaluate(()=>new URL(window.tiles[window.packs['nave.bin'][0]],location.href).href);
     assert.ok(expected.includes('-entry-'));
     assert.deepEqual(hits,[expected]);
   }finally{await page.unroute(pack);page.off('request',preview)}
 });
 await t.test('a missing bundle offers a working retry at the original upper gallery',async()=>{
   const bundle='**/assets/museum-*.js';
   await page.route(bundle,r=>r.abort());
   await page.goto(url+'?view=aurora');
   await page.waitForSelector('#arrival-retry:visible',{timeout:12000});
   assert.equal(await page.getAttribute('body','data-ready'),'failed');
   await page.unroute(bundle);
   await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#arrival-retry').click()]);
   await ready('曙光雕塑馆');
 });
 await t.test('a slow script can arrive after the retry prompt without losing the visit',async()=>{
   const bundle='**/assets/museum-*.js';
   let resume;
   const gate=new Promise(resolve=>{resume=resolve});
   await page.route(bundle,async route=>{await gate;await route.continue()});
   try{
     await page.goto(url,{waitUntil:'commit'});
     await page.waitForSelector('#arrival-retry:visible',{timeout:45000});
     assert.equal(await page.getAttribute('body','data-ready'),null);
     assert.match(await page.textContent('#arrival-help'),/继续等候/);
     resume();
     await ready('天使圣殿');
   }finally{resume();await page.unroute(bundle)}
 });
 await t.test('a direct painting link can open its own exhibit label',async()=>{
   await page.goto(url+'?view=watch#join=FGHJ3456');
   await ready();
   await page.keyboard.press('e');
   await page.waitForSelector('#exhibit[open]',{timeout:9000});
   assert.equal(await page.textContent('#work-heading'),'夜巡');
   assert.deepEqual(errors,[]);
 });
 await t.test('bookmarks persist across galleries and links open a sculpture without forwarding the invitation',async()=>{
   await page.locator('#bookmark').click();
   assert.equal(await page.getAttribute('#bookmark','aria-pressed'),'true');
   await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
   await page.locator('#copy-work').click();
   assert.equal(await page.inputValue('#work-url'),url+'?work=watch');
   await page.goto(url+'?work=angel');
   await ready('天使圣殿');
   await page.keyboard.press('e');
   await page.waitForSelector('#exhibit[open]',{timeout:9000});
   assert.equal(await page.textContent('#work-heading'),'祈祷的奶蛙天使');
   assert.equal(await page.getAttribute('#bookmark','aria-pressed'),'false');
   await page.locator('#back').click();
   await page.keyboard.press('g');
   await page.locator('#filters [data-kind="收藏"]').click({timeout:9000});
   assert.equal(await page.locator('.entry:visible').count(),1);
   await page.locator('.entry:visible').click();
   assert.equal(await page.textContent('#work-heading'),'夜巡');
   assert.equal(await page.getAttribute('#bookmark','aria-pressed'),'true');
   await page.locator('#bookmark').click();
   await page.locator('#back').click();
   await page.waitForSelector('#no-work:visible',{timeout:8000});
 });
 await t.test('a lost graphics context closes dialogs, releases the visitor and offers recovery',async()=>{
   await page.waitForFunction(async()=>(await (await fetch('/healthz')).json()).online>0);
   await page.evaluate(()=>{
     const gl=document.getElementById('world').getContext('webgl2');
     gl.getExtension('WEBGL_lose_context').loseContext();
   });
   await page.waitForSelector('#arrival-retry:visible',{timeout:9000});
   assert.equal(await page.getAttribute('body','data-ready'),'failed');
   assert.equal(await page.locator('dialog[open]').count(),0);
   await page.keyboard.press('r');
   assert.equal(await page.locator('dialog[open]').count(),0);
   await page.waitForFunction(async()=>(await (await fetch('/healthz')).json()).online===0,null,{timeout:9000});
   assert.deepEqual(errors,[]);
 });
 await page.close();
 await t.test('missing WebGL 2 shows an actionable message and never joins the public room',async t=>{
   const fallback=await browser.newPage();
   t.after(()=>fallback.close());
   let connections=0;
   fallback.on('websocket',()=>connections++);
   await fallback.addInitScript(()=>{
     const get=HTMLCanvasElement.prototype.getContext;
     HTMLCanvasElement.prototype.getContext=function(type,...args){
       return type==='webgl2'?null:get.call(this,type,...args);
     };
   });
   await fallback.goto(url);
   await fallback.waitForSelector('#arrival-retry:visible',{timeout:15000});
   assert.match(await fallback.textContent('#loading'),/WebGL 2/);
   assert.equal(connections,0);
 });
 await t.test('the mobile entrance leaves the touch controls and action wheel reachable',async t=>{
   const mobile=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
   t.after(()=>mobile.close());
   mobile.on('pageerror',error=>errors.push(error.message));
   mobile.setDefaultTimeout(120000);
   await mobile.addInitScript(()=>{document.fonts.load=()=>new Promise(()=>{})});
   await mobile.goto(url+'?view=ambulatory');
   await mobile.waitForFunction(()=>!!document.body.dataset.ready);
   assert.equal(await mobile.getAttribute('body','data-ready'),'yes');
   await mobile.waitForFunction(()=>document.getElementById('zone-name').textContent==='天使回廊',null,{timeout:9000});
   for(const id of ['joystick','jump','acts']){
     const button=mobile.locator('#'+id);
     assert.ok(await button.isVisible(),id);
     const box=await button.boundingBox();
     assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=391&&box.y+box.height<=845,id);
   }
   await mobile.locator('#acts').tap({timeout:9000});
   await mobile.waitForSelector('#repertoire[open]',{timeout:9000});
   assert.deepEqual(errors,[]);
 });
});
