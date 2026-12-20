// A complete function project with a prebuilt public directory. Only the
// runtime database driver is installed by the host. No art pipeline, live
// configuration, developer files or secret-bearing dotfiles are copied.
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {publishZip,stageFile,stageSite} from './archive.mjs';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const name='naiwa-serverless';
const {version,dependencies,license}=JSON.parse(readFileSync('package.json'));
const dep='@tursodatabase/serverless',key='node_modules/'+dep;
const driver=JSON.parse(readFileSync('package-lock.json')).packages[key];
const resolved='https://registry.npmjs.org/'+dep+'/-/serverless-'+driver.version+'.tgz';
if(driver.version!==dependencies[dep]||driver.resolved!==resolved||!driver.integrity||
   driver.dependencies||driver.optionalDependencies||driver.peerDependencies)
 throw Error('Review the Serverless driver and its transitive dependencies before packaging.');
const project={name,version,license,private:true,type:'module',engines:{node:'>=24'},dependencies:{[dep]:driver.version}};
const scripts={'build:serverless':'node tools/check-site.mjs http',
 test:'node --test tests/serverless.test.mjs tests/pulse.test.mjs',
 'bench:serverless':'node tools/functions-bench.mjs 100 5',
 'bench:scores':'node tools/score-bench.mjs'};
const staging=mkdtempSync(join(tmpdir(),'naiwa-functions-'));
try{
 const dest=join(staging,name);
 const {assets}=stageSite('dist',join(dest,'dist'),{mode:'http'});
 for(const path of ['vercel.json','netlify.toml','wrangler.d1.jsonc.example',
    'api/sync.js','netlify/functions/sync.mjs','edge/d1.js','server/pose.mjs',
    'server/sync/schema.sql','server/sync/http.mjs','server/sync/store.mjs',
    'server/sync/turso.mjs','server/sync/world.mjs','src/protocol.js',
    'src/rooms.js','src/upper.js','src/pulse.js','tools/check-site.mjs',
    'tools/hosting.mjs','tools/sqlite.mjs','tools/functions-bench.mjs',
    'tools/score-bench.mjs','tests/serverless.test.mjs','tests/pulse.test.mjs'])
   stageFile(path,join(dest,path));
 stageFile('tools/serverless/README.md',join(dest,'README.md'));
 const write=(file,data)=>writeFileSync(join(dest,file),JSON.stringify(data,null,2)+'\n');
 write('package.json',{...project,scripts});
 write('package-lock.json',{name,version,lockfileVersion:3,requires:true,packages:{
   '':project,[key]:{version:driver.version,resolved,integrity:driver.integrity,license:driver.license}
 }});
 console.log(assets.length+' verified static assets, HTTP function and local tests');
 publishZip(staging,name);
}finally{rmSync(staging,{recursive:true,force:true})}
