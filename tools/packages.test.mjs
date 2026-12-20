// Exercise the actual release pages without extracting the archives to
// disk. All network access is restricted to the two local test fixtures.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {unzipSync} from 'three/addons/libs/fflate.module.js';
import {chromium} from 'playwright-core';
import {releaseDir} from './archive.mjs';
import {museumServer} from '../serve.mjs';
import {localAppwrite} from './appwrite/local.mjs';
import {localDB} from './sqlite.mjs';
import {handleSync} from '../server/sync/http.mjs';
import {SITES} from '../src/protocol.js';
import {gameNotices,noticeFiles} from './notices.mjs';

const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json',
 '.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2',
 '.bin':'application/octet-stream','.glb':'model/gltf-binary','.mp3':'audio/mpeg'};
const folders={live:'web/',static:'',appwrite:'site/',serverless:'dist/'};
function site(kind,entryOnly=false){
 const name='naiwa-'+kind,prefix=name+'/'+folders[kind];
 const zip=readFileSync(resolve(releaseDir(),name+'.zip'));
 const notices=new Set(Object.values(noticeFiles).map(path=>name+'/'+path));
 const files=unzipSync(zip,{filter:file=>{
   assert.ok(!/(?:^|\/)(?:\.git|\.env|\.npmrc|\.dev\.vars|\.wrangler|\.DS_Store)(?:\/|\.|$)/.test(file.name),file.name);
   if(notices.has(file.name))return !entryOnly;
   if(!file.name.startsWith(prefix))return false;
   const path=file.name.slice(prefix.length);
   if(entryOnly)return path==='index.html';
   return ['index.html','manifest.json','appwrite.json'].includes(path)||
     /^assets\/[\w.-]+-[a-f0-9]{16}\.\w+$/.test(path);
 }});
 const bytes=path=>Buffer.from(files[prefix+path].buffer,files[prefix+path].byteOffset,files[prefix+path].length);
 if(entryOnly)return bytes('index.html');
 for(const path of notices)assert.deepEqual(Buffer.from(files[path]),readFileSync(path.slice(name.length+1)),path);
 if(kind==='appwrite')assert.deepEqual(JSON.parse(bytes('appwrite.json')),JSON.parse(readFileSync('tools/appwrite/public.example.json')));
 const keys=new Set(JSON.parse(bytes('manifest.json')));
 for(const key of keys)assert.ok(files[prefix+key]?.length,key);
 keys.add('index.html');
 if(kind==='appwrite')keys.add('appwrite.json');
 return name=>keys.has(name)?bytes(name):null;
}
async function eventually(check,message){
 const end=Date.now()+45000;
 while(!check()){
   assert.ok(Date.now()<end,message);
   await wait(120);
 }
}

test('production transport and gallery matrix',async t=>{
 // The HTML making a native socket connection must itself be served over
 // loopback. A synthetic Playwright response has no local address space.
 const root=mkdtempSync(resolve(tmpdir(),'naiwa-entry-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 writeFileSync(resolve(root,'index.html'),site('live',true));
 const ws=museumServer({root,origin:null});
 ws.app.listen(0,'127.0.0.1');
 await once(ws.app,'listening');
 t.after(()=>ws.close());
 const sdk=await localAppwrite();
 t.after(()=>sdk.close());
 const db=localDB();t.after(()=>db.close());
 for(let code=1;code<=SITES.length;code++)
   db.db.prepare('INSERT INTO museum_prayers(code,total) VALUES (?,1)').run(code);
 const browser=await chromium.launch({timeout:90000,
   ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
   args:['--enable-webgl','--enable-unsafe-swiftshader']});
 t.after(()=>browser.close());
 const matrix=[
   ['static','static','watch'],['live','ws','watch'],['serverless','http','apparition'],
   ['appwrite','appwrite','pierrot'],['appwrite','appwrite','pierrot',true],['offline','file','oath']
 ];
 for(const [kind,mode,work,configured] of matrix){
   await t.test(kind+(configured?' with local SDK fixture':''),async()=>{
     const offline=kind==='offline',app=kind==='appwrite',http=mode==='http';
     const origin=app?sdk.origin:'http://127.0.0.1:'+ws.app.address().port;
     const sub=mode==='ws'?'/':'/exhibit/milk/';
     const root=offline?pathToFileURL(resolve('index.html')).href:origin+sub;
     const files=offline?null:site(kind);
     const p=await browser.newPage({offline,serviceWorkers:'block',viewport:{width:1024,height:676},reducedMotion:'reduce'});
     p.setDefaultTimeout(120000);
     const errors=[],receipts=[];
     p.on('pageerror',err=>errors.push(err.message));
     p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,200))});
     const unexpected=url=>errors.push('Unexpected request: '+url.pathname);
     try{
       // Let Chromium perform the local upgrade with its native Origin and
       // binary frame handling. Intercept only unexpected destinations.
       const expected=mode==='ws'?'/live':configured?'/v1/realtime':'';
       await p.routeWebSocket(url=>url.origin!==origin.replace('http:','ws:')||url.pathname!==expected,
         socket=>{unexpected(new URL(socket.url()));return socket.close()});
       await p.route('**/*',async route=>{
         const req=route.request(),url=new URL(req.url());
         if(offline&&url.protocol==='file:'&&url.pathname===new URL(root).pathname)return route.continue();
         if(!offline&&url.origin===origin){
           if(configured&&url.pathname.startsWith('/v1/'))return route.continue();
           if(url.pathname.startsWith(sub)){
             const file=url.pathname.slice(sub.length)||'index.html';
             if(mode==='ws'&&file==='index.html')return route.continue();
             if(configured&&file==='appwrite.json')return route.fulfill({json:sdk.config});
             if(http&&file==='api/sync'&&req.method()==='POST'){
               const headers=await req.allHeaders(),body=req.postData();
               const response=await handleSync(new Request(url,{method:'POST',headers,body}),{DB:db});
               const input=JSON.parse(body),data=await response.json();
               if(!input.leave){
                 receipts.push([input.known||0,data.scores?.length]);
                 if(receipts.length===2)db.db.exec('UPDATE museum_prayers SET total=total+1 WHERE code=1');
               }
               return route.fulfill({status:response.status,json:data});
             }
             const data=files(file);
             if(data)return route.fulfill({contentType:types[extname(file)],body:data});
           }
         }
         unexpected(url);await route.abort();
       });
       await p.goto(root+(offline?'':'?work='+work+'#join=FGHJ3456'));
       await p.waitForFunction(()=>!!document.body.dataset.ready);
       assert.equal(await p.getAttribute('body','data-ready'),'yes',await p.textContent('#arrival-help'));
       assert.equal(await p.evaluate(()=>document.querySelector('meta[name="museum-transport"]')?.content||'file'),mode);
       assert.equal(await p.evaluate(()=>typeof window.check),'undefined');
       assert.deepEqual(await p.evaluate(()=>window.notices),gameNotices(mode));
       if(offline)assert.equal(await p.textContent('#zone-name'),'天使圣殿');
       else{
         await p.keyboard.press('e');
         await p.waitForSelector('#exhibit[open]');
         assert.equal(await p.textContent('#work-heading'),({watch:'夜巡',pierrot:'白衣皮埃罗',apparition:'天使向奶蛙显现'})[work]);
         await p.locator('#bookmark').click();
         assert.equal(await p.getAttribute('#bookmark','aria-pressed'),'true');
         await p.keyboard.press('Escape');
       }
       if(mode==='ws')await eventually(()=>ws.ensemble.members.size===1,'Node never joined');
       if(configured)await eventually(()=>sdk.db.size===1,'Appwrite never joined');
       if(http){
         await eventually(()=>receipts.length>=4,'Missing poll');
         const n=SITES.length;
         assert.deepEqual(receipts.slice(0,4),[[0,n],[n,0],[n,n],[n+1,0]]);
       }
       assert.deepEqual(errors,[]);
     }finally{await p.close()}
   });
 }
});
