import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {gameNotices} from '../tools/notices.mjs';
import metadata from '../package.json' with {type:'json'};
import lock from '../package-lock.json' with {type:'json'};
import example from '../tools/appwrite/public.example.json' with {type:'json'};

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
test('package metadata and game notices use the same software license and retain separate material terms',()=>{
 assert.equal(metadata.private,true);
 assert.equal(metadata.license,'MIT');
 assert.equal(lock.packages[''].license,metadata.license);
 assert.deepEqual(lock.packages[''].engines,metadata.engines);
 const offline=gameNotices('file'),sdk=gameNotices('appwrite');
 assert.ok(Object.values(offline).includes(read('LICENSE')));
 assert.ok(Object.values(offline).includes(read('NOTICE')));
 for(const key of ['Three.js','Meshoptimizer','Cinzel','Noto Serif SC','NaiWa-Wallpaper','naiwa-art-style','NaiWa-Universe']){
   assert.ok(offline[key].length>500,key);
   assert.equal(offline[key],sdk[key]);
 }
 assert.equal(offline['Appwrite Web SDK'],undefined);
 assert.equal(sdk['Appwrite Web SDK'],read('node_modules/appwrite/LICENSE'));
});
test('deploy templates have no configured project, token or automatic sign-in',()=>{
 assert.deepEqual(example,{endpoint:'',projectId:'',databaseId:'',collectionId:'',allowAnonymousSession:false});
 assert.equal(JSON.parse(read('wrangler.d1.jsonc.example')).d1_databases[0].database_id,'REPLACE_WITH_D1_ID');
 for(const entry of Object.values(lock.packages)){
   if(entry.resolved)assert.equal(new URL(entry.resolved).origin,'https://registry.npmjs.org');
 }
});
test('the exhibit inventory is complete and matches the source files',()=>{
 execFileSync(process.execPath,['tools/asset-register.mjs'],{cwd:fileURLToPath(root)});
});
test('documentation links resolve in a fresh source tree',()=>{
 for(const name of ['README.md','CONTRIBUTING.md','THIRD_PARTY.md','docs/HOSTING.md','docs/PLAY.md',
    'docs/ASSETS.md','tools/appwrite/README.md','tools/deploy/README.md','tools/serverless/README.md']){
   const text=read(name),doc=new URL(name,root);
   assert.equal((text.match(/^```/gm)||[]).length%2,0,name+' code fences');
   for(const [,path] of text.matchAll(/\]\(([^)\n]+)\)/g)){
     const link=new URL(path,doc);
     if(link.protocol==='file:'){
       assert.ok(link.href.startsWith(root.href),name+' outside project: '+path);
       const target=fileURLToPath(link);
       assert.ok(existsSync(target),name+' missing: '+path);
       if(link.hash){
         const headings=readFileSync(target,'utf8').match(/^#+ .+$/gm)||[];
         assert.ok(headings.some(h=>h.replace(/^#+ /,'').trim()===decodeURIComponent(link.hash.slice(1))),name+' missing heading: '+path);
       }
     }else{
       assert.ok(link.protocol==='https:'||(link.protocol==='http:'&&link.hostname==='127.0.0.1'),name+' unexpected link');
       assert.ok(!link.password&&!link.username,name+' credentials in link');
     }
   }
 }
});
