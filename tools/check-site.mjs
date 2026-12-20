import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export const digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex');

// Run both when staging an archive and when bootstrapping an extracted
// Serverless site. Neither operation needs network or database access.
export function checkSite(root,mode){
 const read=name=>JSON.parse(readFileSync(join(root,name+'.json'),'utf8'));
 const assets=read('manifest'),arrival=read('arrival');
 if(!Array.isArray(assets)||!assets.length)throw Error('Incomplete site manifest');
 const keys=new Set(assets);
 if(keys.size!==assets.length||!Array.isArray(arrival)||!arrival.length||
    new Set(arrival).size!==arrival.length||!arrival.every(name=>keys.has(name)))
   throw Error('Incomplete site manifest');
 const entry=mode?readFileSync(join(root,'index.html'),'utf8'):'';
 if(mode&&!entry.includes('<meta name="museum-transport" content="'+mode+'">'))
   throw Error('Expected a '+mode+' site');
 for(const name of assets){
   if(!/^assets\/[\w.-]+-[a-f0-9]{16}\.(bin|js|webp|jpg|png|woff2|glb|mp3)$/.test(name))throw Error('Invalid asset '+name);
   if(mode&&!entry.includes(name))throw Error('Unreferenced asset '+name);
   const hash=digest(join(root,name)).slice(0,16);
   if(!name.slice(0,name.lastIndexOf('.')).endsWith('-'+hash))throw Error('Modified asset '+name);
 }
 return {assets,arrival};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {assets,arrival}=checkSite('dist',process.argv[2]||'http');
 console.log(assets.length+' verified assets, '+(arrival.length+1)+' entrance requests.');
}
