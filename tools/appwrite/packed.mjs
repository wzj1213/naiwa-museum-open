// One copy of the bundled code, independent SDK clients, sockets and
// session caches for each virtual browser. No project configuration.
import {execFileSync} from 'node:child_process';
import {mkdtempDisposableSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {releaseDir} from '../archive.mjs';
import {bundleAdapter} from './adapter.mjs';

export async function packedClients(count){
 const tmp=mkdtempDisposableSync(join(tmpdir(),'naiwa-sdk-'));
 const path=join(tmp.path,'visitor.mjs'),timers=new Set();
 globalThis.window={localStorage:{getItem:()=>null},setTimeout,setInterval(fn,ms){
   const timer=setInterval(fn,ms);timer.unref();timers.add(timer);return timer;
 }};
 function dispose(){
   for(const timer of timers)clearInterval(timer);
   tmp.remove();delete globalThis.window;
 }
 try{
   if(process.argv.includes('--packed')){
     const zip=join(releaseDir(),'naiwa-appwrite.zip');
     writeFileSync(path,execFileSync('unzip',['-p',zip,'naiwa-appwrite/adapter/visitor.mjs']));
   }else await bundleAdapter(path);
   const bundle=await import(pathToFileURL(path).href);
   const kits=Array.from({length:count},()=>{
     const context={};
     return {...bundle,openAppwrite:input=>bundle.openAppwrite(input,context)};
   });
   return {kits,dispose};
 }catch(error){dispose();throw error}
}
