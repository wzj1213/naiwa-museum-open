// Run after npm run review:assets. Only the generated local file is opened.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {releaseDir} from '../archive.mjs';
import credits from '../../src/credits.json' with {type:'json'};
import known from '../../licenses/wallpaper.json' with {type:'json'};

test('offline rights inventory is searchable, accessible on mobile and exports only the visible scope',async t=>{
 const browser=await chromium.launch({timeout:90000,
   ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'})});
 t.after(()=>browser.close());
 const context=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1248,height:800}});
 const page=await context.newPage(),unexpected=[];
 page.setDefaultTimeout(30000);
 page.on('pageerror',err=>unexpected.push(err.message));
 page.on('request',r=>{if(/^https?:/.test(r.url()))unexpected.push(r.url())});
 await page.goto(pathToFileURL(resolve(releaseDir(),'馆藏授权核对.html')).href);
 await page.evaluate(()=>document.fonts.ready);
 const stat=await page.locator('#rows .row').count();
 const count=Object.keys(credits).length+1,verified=Object.keys(known.items).length;
 assert.equal(stat,count-verified);
 await page.locator('#plate').evaluate(img=>img.decode());
 assert.ok(await page.locator('#plate').evaluate(img=>img.naturalWidth>200));
 const capture=async name=>{
   if(process.env.REVIEW_SCREENSHOTS)await page.screenshot({type:'jpeg',quality:80,
     path:resolve(process.env.REVIEW_SCREENSHOTS,name+'.jpg')});
 };
 await capture('inventory');
 await page.keyboard.press('ArrowRight');
 assert.ok((await page.textContent('#folio')).startsWith('002'));
 await page.locator('[data-state=recorded]').click();
 assert.equal(await page.locator('#rows .row').count(),verified);
 assert.match(await page.textContent('#rights'),/MIT/);
 await page.locator('[data-state=all]').click();
 assert.equal(await page.locator('#rows .row').count(),count);
 assert.deepEqual(await page.locator('.thumb img').evaluateAll(async imgs=>{
   const failed=[];
   for(const img of imgs){
     img.loading='eager';
     try{await img.decode()}catch{failed.push(img.parentElement.nextElementSibling.innerText)}
   }
   return failed;
 }),[]);
 await page.selectOption('#library','Naiwa Hub');
 await page.fill('#query','glb');
 assert.equal(await page.locator('.row').count(),3);
 const [download]=await Promise.all([page.waitForEvent('download'),page.click('#export')]);
 const stream=await download.createReadStream(),chunks=[];
 for await(const chunk of stream)chunks.push(chunk);
 const csv=Buffer.concat(chunks).toString('utf8').trim().split('\r\n');
 assert.equal(csv.length,4);
 assert.match(csv[0],/授权依据/);
 assert.ok(csv.slice(1).every(line=>line.includes('Naiwa Hub')&&line.includes('.glb')&&!line.includes('base64,')));
 await page.fill('#query','absent-work');
 assert.equal(await page.locator('.empty').isVisible(),true);
 assert.equal(await page.locator('#export').isDisabled(),true);
 await page.click('#clear');
 await page.fill('#query','laughter.mp3');
 await page.waitForFunction(()=>document.querySelector('audio').duration>3.6);
 await page.locator('audio').evaluate(el=>{el.muted=true;return el.play()});
 await page.waitForFunction(()=>document.querySelector('audio').currentTime>0);
 await page.click('#reset');
 assert.equal(await page.locator('audio').evaluate(el=>el.paused),true);
 await page.selectOption('#library','NaiWa Wallpaper');
 assert.equal(await page.locator('.row').count(),verified);
 await page.click('#reset');
 assert.equal(await page.locator('.row[aria-current=true]').count(),1);
 await page.click('#about');
 assert.match(await page.textContent('#help'),/Naiwa Museum contributors/);
 await page.keyboard.press('Escape');
 for(const width of [375,320,768,834,1280]){
   await page.setViewportSize({width,height:770});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);
   if(width>780)continue;
   if(width===375)await capture('inventory-mobile');
   await page.locator('.row').first().click();
   assert.ok(await page.locator('#plate').isVisible());
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'detail overflow at '+width);
   if(width===375)await capture('inventory-detail');
   await page.click('#next');
   await page.click('#back');
   assert.equal(await page.locator('.row[aria-current=true]').count(),1);
 }
 assert.deepEqual(unexpected,[]);
});
