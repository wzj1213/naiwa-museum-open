import {readFileSync,writeFileSync,existsSync,statSync,mkdtempSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {stageFile,stageSite,publishZip,releaseDir} from './archive.mjs';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const source=JSON.parse(readFileSync('package.json'));
const staging=mkdtempSync(join(tmpdir(),'naiwa-bundle-')),folder='naiwa-live';
const target=join(staging,folder);
const out=releaseDir();
function take(path,name=path){
 stageFile(path,join(target,name));
}
try{
 for(const key of ['serve.mjs','src/protocol.js','src/rooms.js','src/upper.js','server/ensemble.mjs','server/pose.mjs','tools/opening.mjs','tools/attendance.mjs','tools/live.test.mjs'])take(key);
 const ws='node_modules/ws/';
 for(const key of ['index.js','wrapper.mjs','browser.js','package.json','LICENSE'])take(ws+key);
 for(const file of ['buffer-util','constants','event-target','extension','limiter','permessage-deflate','receiver',
    'sender','stream','subprotocol','validation','websocket-server','websocket'])take(ws+'lib/'+file+'.js');
 const {assets:manifest,arrival}=stageSite('web',join(target,'web'),{compressed:true,mode:'ws'});
 const meta={name:folder,private:true,license:source.license,type:'module',version:source.version,engines:source.engines,
  scripts:{start:'node --max-old-space-size=192 serve.mjs',test:source.scripts['test:live'],
  'bench:opening':source.scripts['bench:opening'],'bench:live':source.scripts['bench:live'],
  'bench:halls':source.scripts['bench:halls']},
  dependencies:{ws:source.dependencies.ws}};
 writeFileSync(join(target,'package.json'),JSON.stringify(meta,null,2)+'\n');
 for(const file of ['Caddyfile.example','Dockerfile','README.md','compose.yaml','nginx.locations.conf','warmup.mjs'])
   take('tools/deploy/'+file,file);
 const previews=manifest.filter(key=>/-entry-[a-f0-9]{16}\.webp$/.test(key)).length;
 const boot=readFileSync('web/index.html.br').length+arrival.reduce((n,k)=>n+statSync('web/'+k+(existsSync('web/'+k+'.br')?'.br':'')).size,0);
 if(existsSync(join(target,'README.md'))){
  const doc=readFileSync(join(target,'README.md'),'utf8').replaceAll('{{ENTRY_BYTES}}',boot.toLocaleString('en-US')).replaceAll('{{REQUESTS}}',arrival.length+1)
    .replaceAll('{{PREVIEWS}}',String(previews)).replaceAll('{{RUSH_GB}}',(boot*100/1e9).toFixed(2)).replaceAll('{{RUSH_SEC}}',String(Math.round(boot*100*8/1e8)));
  writeFileSync(join(target,'README.md'),doc);
 }
 console.log('Bundled '+manifest.length+' assets. First visit '+boot+' bytes over '+(arrival.length+1)+' requests.');
 publishZip(staging,folder);
 if(existsSync(join(target,'README.md')))stageFile(join(target,'README.md'),join(out,'开馆指南.md'));
}finally{rmSync(staging,{recursive:true,force:true})}
