// Stage only manifest entries, never an entire build directory. Stream the
// final ZIP to its destination volume and validate it before publication.
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {noticeFiles} from './notices.mjs';
import {checkSite,digest} from './check-site.mjs';
import {constants,copyFileSync,existsSync,mkdirSync,readFileSync,renameSync,statSync,unlinkSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {brotliDecompressSync,gunzipSync} from 'node:zlib';

export const releaseDir=()=>resolve(process.env.NAIWA_RELEASE_DIR||'release');
export function stageFile(from,to){
 mkdirSync(dirname(to),{recursive:true});
 copyFileSync(from,to,constants.COPYFILE_FICLONE);
}

export function stageSite(root,dest,{compressed=false,mode}={}){
 const {assets,arrival}=checkSite(root,mode);
 for(const name of ['manifest.json','arrival.json','index.html',...assets]){
   const from=join(root,name),to=join(dest,name);
   stageFile(from,to);
   if(!compressed)continue;
   // A server can send a stale compressed homepage even when the normal
   // index.html is correct. Check exactly the files served to browsers.
   for(const [ext,decode] of [['.br',brotliDecompressSync],['.gz',gunzipSync]]){
     if(!existsSync(from+ext))continue;
     const plain=readFileSync(from);
     if(!decode(readFileSync(from+ext),{maxOutputLength:plain.length+1}).equals(plain))
       throw Error('Stale compressed asset '+name+ext);
     stageFile(from+ext,to+ext);
   }
 }
 if(!compressed)stageFile(join(root,'_headers'),join(dest,'_headers'));
 return {assets,arrival};
}

export function publishZip(staging,folder){
 for(const name of Object.values(noticeFiles))stageFile(name,join(staging,folder,name));
 const out=releaseDir();
 mkdirSync(out,{recursive:true});
 const file=join(out,folder+'.zip');
 const temp=join(out,'.'+folder+'-'+randomUUID()+'.zip');
 try{
   execFileSync('zip',['-q','-X','-r',temp,folder],{cwd:staging,env:{...process.env,COPYFILE_DISABLE:'1'}});
   execFileSync('unzip',['-tq',temp]);
   const hash=digest(temp),size=statSync(temp).size;
   renameSync(temp,file);
   console.log(file,(size/1048576).toFixed(2)+' MiB','SHA-256',hash);
   return file;
 }finally{if(existsSync(temp))unlinkSync(temp)}
}
