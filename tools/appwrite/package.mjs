// Create a handoff without copying a local endpoint, project configuration,
// .env, unrelated files in the output directory, or developer credentials.
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {publishZip,stageFile,stageSite} from '../archive.mjs';
import {fileURLToPath} from 'node:url';
import {bundleAdapter} from './adapter.mjs';

process.chdir(fileURLToPath(new URL('../../',import.meta.url)));
const out='dist-appwrite',folder='naiwa-appwrite';
const staging=mkdtempSync(join(tmpdir(),'naiwa-appwrite-'));
try{
 const dest=join(staging,folder);
 const copy=(from,to)=>stageFile(from,join(dest,to));
 const {assets}=stageSite(out,join(dest,'site'),{mode:'appwrite'});
 copy(join(out,'appwrite-license.txt'),'site/appwrite-license.txt');
 copy('tools/appwrite/public.example.json','site/appwrite.json');
 copy('tools/appwrite/README.md','README.md');
 copy('node_modules/appwrite/LICENSE','adapter/appwrite-license.txt');
 for(const folder of ['adapter','cleanup'])copy('LICENSE',folder+'/LICENSE');
 for(const file of ['main.mjs','package.json'])copy('tools/appwrite/cleanup/'+file,'cleanup/'+file);
 await bundleAdapter(join(dest,'adapter/visitor.mjs'));
 console.log(assets.length+' verified static assets');
 publishZip(staging,folder);
}finally{rmSync(staging,{recursive:true,force:true})}
