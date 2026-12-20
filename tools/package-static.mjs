import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {publishZip,stageSite} from './archive.mjs';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
if(!readFileSync('dist/index.html','utf8').includes('<meta name="museum-transport" content="static">'))
 throw Error('Build the standalone site with npm run build:static and no MUSEUM_WS_URL');
const folder='naiwa-static',staging=mkdtempSync(join(tmpdir(),'naiwa-static-'));
try{
 const {assets}=stageSite('dist',join(staging,folder),{mode:'static'});
 console.log(assets.length+' verified static assets');
 publishZip(staging,folder);
}finally{rmSync(staging,{recursive:true,force:true})}
