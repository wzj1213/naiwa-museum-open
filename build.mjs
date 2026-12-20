// The public build only downloads the files it needs. index.html remains
// self-contained and playable without a server or an internet connection.
import {readFileSync as read,readdirSync,writeFileSync,mkdirSync,existsSync,unlinkSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gzipSync,brotliCompressSync,constants} from 'node:zlib';
import {build} from 'esbuild';
import {gameNotices} from './tools/notices.mjs';
import {hosting} from './tools/hosting.mjs';
import {compact} from './tools/compact.mjs';
import {newSites,statuary} from './src/upper.js';
import {additions} from './src/rooms.js';
import editions from './src/editions.json' with {type:'json'};
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const {dist,mode,socket}=hosting(process.argv,process.env);
const checking=process.argv.includes('--check'),onlyWeb=dist||process.argv.includes('--web');
if(checking&&dist)throw Error('Diagnostics are disabled in deploy builds');
const str=f=>read(f,'utf8');
const mime={mp3:'audio/mpeg',png:'image/png',jpg:'image/jpeg',webp:'image/webp',woff2:'font/woff2',glb:'model/gltf-binary',bin:'application/octet-stream'};
const url=f=>'data:'+mime[f.split('.').pop()]+';base64,'+read(f).toString('base64');
const files={laughter:'assets/audio/laughter.mp3',wheel:'assets/ui/gestures.webp'};
for(const dir of ['assets/model','assets/stone','assets/finishes','art']){
  for(const file of readdirSync(dir).sort()){
    // Ship the joined bronze casting, keeping the source study in the workspace.
    if(file==='tuscany.webp'||file==='god.glb')continue;
    if(!/\.(jpg|png|webp|glb|bin)$/.test(file))continue;
    const id=/\.(glb|bin)$/.test(file)?file:file.replace(/\.[a-z]+$/,'');
    if(id in files)throw Error('Duplicate asset '+id);
    files[id]=dir+'/'+file;
  }
}
// One frame, one entry preview. Preserve the collected source as a separate
// on-demand asset for the loupe, without adding it to the arrival packs.
for(const id of Object.keys(editions)){
  const source=id+'-source';
  if(!files[id]?.startsWith('art/')||source in files)throw Error('Invalid edition '+id);
  files[source]=files[id];
  files[id]='art/editions/'+id+'-imagegen.webp';
}
const tilePath=id=>'assets/arrival/'+id+(Object.hasOwn(editions,id)?'-imagegen':'')+(id.endsWith('.glb')?'':'.webp');
const licenses=gameNotices(mode);
const css=['museum','viewer','adapt','fellowship','galleries','journal','wheel','gallery-clock'].filter(f=>existsSync('src/'+f+'.css')).map(f=>str('src/'+f+'.css')).join('\n');
const inline=str=>str.replace(/<\/script/gi,'<\\/script');
const out=mode==='appwrite'?'dist-appwrite':dist?'dist':checking?'review':'web';
mkdirSync(out+'/assets',{recursive:true});
const manifest=new Set();
function publish(name,data){
  const digest=createHash('sha256').update(data).digest('hex').slice(0,16);
  const key='assets/'+name.replace(/(\.[^.]+)$/,'-'+digest+'$1');
  const path=out+'/'+key;
  const emit=(file,buf)=>{if(!existsSync(file))writeFileSync(file,buf)};
  manifest.add(key);emit(path,data);
  if(!dist&&/\.(?:bin|js|glb)$/.test(name)){
    if(!existsSync(path+'.br'))emit(path+'.br',brotliCompressSync(data,{params:{[constants.BROTLI_PARAM_QUALITY]:6}}));
    if(!existsSync(path+'.gz'))emit(path+'.gz',gzipSync(data,{level:6}));
  }
  return key;
}
async function bundle(online){
 const transport=online?mode:'file';
 const {outputFiles}=await build({
   entryPoints:['src/main.js'],target:['es2022'],write:false,bundle:true,format:'iife',minify:true,
   legalComments:'inline', define:{__CHECK__:String(checking),__ONLINE__:String(online),
     __VISIT_MODE__:JSON.stringify(transport),__SOCKET_URL__:JSON.stringify(online?socket:'')}
 });
 const source=outputFiles[0].text,uris={},arrival={};
 // esbuild may retain empty module wrappers around dynamic imports. Check
 // the actual connection targets in the shipped script, not wrapper sizes.
 for(const [host,endpoint] of [['http','./api/sync'],['appwrite','./appwrite.json'],['ws',socket||'./live']]){
   if(source.includes(JSON.stringify(endpoint))!==(transport===host))
     throw Error('Unexpected connection target for '+transport+': '+host);
 }
 const deferred=new Set([...statuary.keys(),'laughter','wheel','angel','angel-source','sentinel','herald','ascension','creation-alt','supper-alt','touch']);
 // Group the small WebPs by use. CDN failures on a pack fall back
 // to its individual files without expanding the normal entry list.
 const packs={'surfaces.bin':[],'nave.bin':[],'prints.bin':[]};
 const prints=new Set([...additions,...newSites.filter(o=>!o.figure)].map(o=>o.key));
 const fonts=[];
 for(const [id,path] of Object.entries(files)){
   const name=path.split('/').at(-1),tile=tilePath(id);
   if(id.endsWith('-alt')||id.endsWith('-source'))deferred.add(id);
   if(Object.hasOwn(editions,id)&&!existsSync(tile))throw Error('Missing preview '+tile);
   if(!deferred.has(id)&&tile.endsWith('.webp')&&existsSync(tile)){
      const pack=prints.has(id)?'prints.bin':path.startsWith('art/')?'nave.bin':'surfaces.bin';
      packs[pack].push(id);deferred.add(id);
      if(online)arrival[id]=publish(id+'-entry.webp',read(tile));
   }
   if(!online){uris[id]=url(path);continue}
   if(id.endsWith('.glb')||id==='prayer.bin'){
      const bytes=compact(read(existsSync(tile)?tile:path),id==='prayer.bin');
      uris[id]=publish(id.split('.')[0]+'.bin',bytes);
      continue;
   }
   uris[id]=publish(name,read(path));
 }
 if(packs['prints.bin'].length!==prints.size)throw Error('Missing gallery thumbnails');
 for(const [key,ids] of Object.entries(packs)){
   const data=Buffer.concat(ids.flatMap(id=>{
     const img=read(tilePath(id)),word=Buffer.alloc(4);
     word.writeUInt32LE(img.length);return [word,img];
   }));
   uris[key]=online?publish(key,data):'data:application/octet-stream;base64,'+data.toString('base64');
 }
 const font=file=>{
   if(!online)return url('assets/fonts/'+file);
   const href=publish(file,read('assets/fonts/'+file));fonts.push(href);return href;
 };
 const styling=css.replace('FONT_CN',font('song.woff2')).replace('FONT_ROMAN',font('cinzel.woff2'));
 const payload=inline('window.files='+JSON.stringify(uris)+';window.tiles='+JSON.stringify(arrival)+';window.packs='+JSON.stringify(packs)+';window.notices='+JSON.stringify(licenses)+';');
 let page=str('src/shell.html').replace('/*THEME*/',()=>styling).replace('/*PAYLOAD*/',()=>payload);
 if(online){
    const app=publish('museum.js',Buffer.from(source));
    // Start the critical requests in parallel with the HTML. Match the
    // request modes used by fetch() so preloads never duplicate a bundle.
    const preload=['<link rel="preload" as="script" fetchpriority="high" href="'+app+'">',
      ...['surfaces.bin','nave.bin','prayer.bin','angel.glb','frog.glb'].map(id=>
        '<link rel="preload" as="fetch" crossorigin href="'+uris[id]+'">')];
    page=page.replace('</title>','</title>\n<meta name="museum-transport" content="'+mode+'">\n'+preload.join('\n'));
    page=page.replace('<script>/*MUSEUM*/</script>','<script src="'+app+'"></script>');
    const home=out+'/index.html';
    writeFileSync(home,page);
    if(dist){
      // Remove only files created by a previous museum build.
      const previous=out+'/manifest.json';
      for(const key of existsSync(previous)?JSON.parse(str(previous)):[]){
        if(/^assets\/[\w.-]+-[a-f0-9]{16}\.(bin|js|webp|jpg|png|woff2|glb|mp3)$/.test(key)&&
           !manifest.has(key)&&existsSync(out+'/'+key))unlinkSync(out+'/'+key);
      }
      writeFileSync(out+'/_headers','/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n');
      if(mode==='appwrite'){
        // Public IDs can be filled in on the static host, without a rebuild.
        const path=out+'/appwrite.json';
        if(!existsSync(path))writeFileSync(path,read('tools/appwrite/public.example.json'));
        writeFileSync(out+'/appwrite-license.txt',read('node_modules/appwrite/LICENSE'));
      }
    }else{
      writeFileSync(home+'.br',brotliCompressSync(page,{params:{[constants.BROTLI_PARAM_QUALITY]:6}}));
      writeFileSync(home+'.gz',gzipSync(page));
    }
    const required=[app,...fonts,...Object.entries(uris).filter(([id])=>!deferred.has(id)).map(([,key])=>key)];
    writeFileSync(out+'/arrival.json',JSON.stringify(required,null,1));
    writeFileSync(out+'/manifest.json',JSON.stringify([...manifest],null,1));
    console.log(out+'/  '+mode+'  '+manifest.size+' immutable files, '+Math.ceil(Buffer.byteLength(page)/1024)+' KiB shell');
 }else{
    page=page.replace('/*MUSEUM*/',()=>inline(source));
    writeFileSync(checking?'check.html':'index.html',page);
    console.log('Offline museum '+(Buffer.byteLength(page)/1048576).toFixed(2)+' MiB');
 }
}
if(!onlyWeb)await bundle(false);
await bundle(true);
