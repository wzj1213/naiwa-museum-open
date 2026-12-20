// A self-contained preview for curators. No remote fonts, image requests,
// credentials, private review notes or links back to a checkout.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {releaseDir} from '../archive.mjs';
import {printNotices} from '../notices.mjs';
const text=path=>readFileSync(path,'utf8');
const media=path=>{
 const mime={jpg:'image/jpeg',webp:'image/webp',png:'image/png',mp3:'audio/mpeg',woff2:'font/woff2'}[path.split('.').at(-1)];
 if(!mime)throw Error('Unsupported preview '+path);
 return 'data:'+mime+';base64,'+readFileSync(path).toString('base64');
};
export function reviewPage(records){
 const items=records.map(item=>{
   const thumb=item.paths.find(f=>/^assets\/arrival\/[^/]+\.webp$/.test(f));
   const path=item.id==='creation-alt'||!thumb?item.paths[0]:thumb;
   return {...item,preview:media(path)};
 });
 const shell=text('src/shell.html');
 const crest=shell.match(/<path id="feather"[\s\S]*?<\/symbol>/)?.[0];
 if(!crest||!crest.includes('id="sigil"'))throw Error('Missing museum crest');
 const style=text('tools/rights/style.css')
  .replace('FONT_CN',media('assets/fonts/song.woff2')).replace('FONT_ROMAN',media('assets/fonts/cinzel.woff2'));
 const parts={STYLE:style,CREST:crest,NOTICES:printNotices(),
  DATA:JSON.stringify(items).replaceAll('<','\\u003c'),APP:text('tools/rights/review.js')};
 const output=text('tools/rights/index.html').replace(/\{\{([A-Z]+)\}\}/g,(_,name)=>parts[name]);
 const path=join(releaseDir(),'馆藏授权核对.html');
 mkdirSync(releaseDir(),{recursive:true});
 writeFileSync(path,output);
 console.log(path,(Buffer.byteLength(output)/1048576).toFixed(2)+' MiB');
}
