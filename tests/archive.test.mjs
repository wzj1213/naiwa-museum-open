import test from 'node:test';
import {strict as assert} from 'node:assert';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {stageSite} from '../tools/archive.mjs';
import {brotliCompressSync,gzipSync} from 'node:zlib';

function bundle(t){
 const dir=mkdtempSync(join(tmpdir(),'naiwa-test-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const input=join(dir,'source'),dest=join(dir,'zip');
 const put=(name,string)=>writeFileSync(join(input,name),string);
 const hash=createHash('sha256').update('hello').digest('hex').slice(0,16);
 const key='assets/museum-'+hash+'.js';
 mkdirSync(join(input,'assets'),{recursive:true});
 put('manifest.json',JSON.stringify([key]));put('arrival.json',JSON.stringify([key]));
 put(key,'hello');put('index.html','museum');put('_headers','cache rules');
 return {input,dest,put,key};
}
test('handoff stages only listed data and excludes host configuration, old files and caches',t=>{
 const {input,dest,put,key}=bundle(t);
 for(const name of ['.env','appwrite.json','assets/old.js',key+'.br','index.html.gz'])put(name,'private');
 stageSite(input,dest);
 assert.deepEqual(readdirSync(dest).sort(),['_headers','arrival.json','assets','index.html','manifest.json']);
 assert.deepEqual(readdirSync(join(dest,'assets')), [key.slice(7)]);
 assert.equal(readFileSync(join(dest,key),'utf8'),'hello');
});
test('a partial or changed build is rejected before it can replace a published archive',t=>{
 const {input,dest,put,key}=bundle(t);
 put(key,'stale');assert.throws(()=>stageSite(input,dest),/Modified asset/);
 put('arrival.json','["absent"]');assert.throws(()=>stageSite(input,dest),/Incomplete/);
 put('arrival.json','["../other"]');put('manifest.json','["../other"]');
 assert.throws(()=>stageSite(input,dest),/Invalid asset/);
});
test('archive verification catches mixed deployment modes, duplicate arrivals and stale entries',t=>{
 const {input,dest,put,key}=bundle(t);
 const head='<meta name="museum-transport" content="http">';
 put('index.html',head);
 assert.throws(()=>stageSite(input,dest,{mode:'ws'}),/Expected a ws site/);
 assert.throws(()=>stageSite(input,dest,{mode:'http'}),/Unreferenced/);
 put('index.html',head+key);
 put('arrival.json',JSON.stringify([key,key]));
 assert.throws(()=>stageSite(input,dest,{mode:'http'}),/Incomplete/);
 put('arrival.json',JSON.stringify([key]));
 assert.equal(stageSite(input,dest,{mode:'http'}).assets.length,1);
});
test('a stale compressed entrance cannot override a repaired index in the Node archive',t=>{
 const {input,dest,put,key}=bundle(t);
 put('index.html.br',brotliCompressSync('broken'));
 assert.throws(()=>stageSite(input,dest,{compressed:true}),/Stale compressed asset index.html.br/);
 put('index.html.br',brotliCompressSync('museum'));
 put(key+'.gz',gzipSync('stale'));
 assert.throws(()=>stageSite(input,dest,{compressed:true}),/Stale compressed asset assets/);
 put(key+'.gz',gzipSync('hello'));
 stageSite(input,dest,{compressed:true});
 assert.ok(readFileSync(join(dest,'index.html.br')).equals(brotliCompressSync('museum')));
});
