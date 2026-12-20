// Optional offline encoder for the first visit. Run only if the original
// artwork changes. Source files and close-up textures are never overwritten.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,readdirSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtempSync} from 'node:fs';
import {additions} from '../src/rooms.js';
import editions from '../src/editions.json' with {type:'json'};
const wing=new Set(additions.map(o=>o.key));
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const dir='assets/arrival';
const only=process.argv.slice(2);
const selected=file=>!only.length||only.some(id=>file===id+'.webp'||file===id+'Surface.webp');
mkdirSync(dir,{recursive:true});
const scratch=mkdtempSync(join(tmpdir(),'naiwa-tiles-'));
const exec=(file,args,extra={})=>execFileSync(file,args,{maxBuffer:80<<20,...extra});
function tile(input,dest,size,quality){
 const dimensions=exec('ffprobe',['-v','quiet','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',input]).toString().trim().split(',').map(Number);
 const ratio=Math.min(1,size/Math.max(...dimensions)),[w,h]=dimensions.map(k=>Math.round(k*ratio));
 exec('cwebp',['-quiet','-m','4','-q',String(quality),'-sharp_yuv','-resize',String(w),String(h),input,'-o',dest]);
}
for(const name of readdirSync('art')){
 if(!selected(name))continue;
 if(!/\.(webp|jpg|png)$/.test(name))continue;
 const key=name.split('.')[0];
 if(key.endsWith('-alt'))continue;
 tile('art/'+name,dir+'/'+key+'.webp',key==='apparition'?928:wing.has(key)?248:432,key==='apparition'?84:wing.has(key)?70:73);
}
for(const id of Object.keys(editions)){
 const name=id+'-imagegen.webp';
 // The painting straight ahead at entry has to hold up before the
 // high-resolution stream starts. Smaller side rooms share the print pack.
 const [size,quality]=id==='apparition'?[928,84]:wing.has(id)?[288,74]:[432,77];
 if(selected(name))tile('art/editions/'+name,dir+'/'+name,size,quality);
}
for(const name of readdirSync('assets/stone')){
 if(!selected(name))continue;
 if(!name.endsWith('.webp')||name==='tuscany.webp')continue;
 const n={'rose.webp':480,'court.webp':512,'zenith.webp':1536,'canticle.webp':1536}[name]||720;
 tile('assets/stone/'+name,dir+'/'+name,n,name==='zenith.webp'?92:84);
}
// Do not chroma-subsample normal maps. The two channels are independent.
for(const name of readdirSync('assets/finishes')){
 if(!selected(name))continue;
 if(!name.endsWith('.webp'))continue;
 if(!name.endsWith('Surface.webp')){
   tile('assets/finishes/'+name,dir+'/'+name,name==='walnut.webp'?704:560,84);
   continue;
 }
 const n=name==='walnutSurface.webp'?448:name==='statuarioSurface.webp'?320:240;
 const bytes=exec('ffmpeg',['-loglevel','error','-i','assets/finishes/'+name,'-vf','scale='+n+':'+n+':flags=lanczos','-pix_fmt','rgb24','-f','rawvideo','-']);
 for(let i=0;i<bytes.length;i+=3)bytes[i+2]=Math.min(255,4*Math.round(bytes[i+2]/4));
 const ppm=Buffer.concat([Buffer.from('P6\n'+n+' '+n+'\n255\n'),bytes]);
 exec('cwebp',['-quiet','-lossless','-m','5','-o',dir+'/'+name,'--','-'],{input:ppm});
}
// Preserve every vertex, skin UV and transform. Transcode only the embedded
// texture atlas on the two gilded figures. WebP is available in WebGL2 targets.
for(const id of ['angel','frog']){
 if(only.length&&!only.includes(id))continue;
 const src=readFileSync('assets/model/'+id+'.glb');
 const length=src.readUInt32LE(12),model=JSON.parse(src.subarray(20,20+length));
 const bytes=src.subarray(28+length);
 const image=model.images[0],view=model.bufferViews[image.bufferView],start=view.byteOffset||0;
 const file=join(scratch,id+(image.mimeType==='image/png'?'.png':'.jpg'));
 writeFileSync(file,bytes.subarray(start,start+view.byteLength));
 tile(file,file+'.webp',id==='frog'?1280:1024,91);
 const picture=readFileSync(file+'.webp');
 const originalLength=view.byteLength;
 const pad=b=>Buffer.alloc((4-b.length%4)%4);
 const pixels=Buffer.concat([picture,pad(picture)]);
 const end=(start+originalLength+3)&~3;
 const body=Buffer.concat([bytes.subarray(0,start),pixels,bytes.subarray(end)]);
 view.byteLength=picture.length;image.mimeType='image/webp';
 for(const other of model.bufferViews)if(other.byteOffset>=end)other.byteOffset+=pixels.length-(end-start);
 model.buffers[0].byteLength=body.length;
 for(const texture of model.textures){
   texture.extensions={...texture.extensions,EXT_texture_webp:{source:texture.source}};
   delete texture.source;
 }
 for(const prop of ['extensionsUsed','extensionsRequired'])model[prop]=[...new Set([...(model[prop]||[]),'EXT_texture_webp'])];
 const meta=Buffer.from(JSON.stringify(model)),info=Buffer.concat([meta,pad(meta).fill(32)]);
 const header=Buffer.from(src.subarray(0,20));header.writeUInt32LE(28+info.length+body.length,8);header.writeUInt32LE(info.length,12);
 const bin=Buffer.alloc(8);bin.writeUInt32LE(body.length);bin.write('BIN\0',4);
 writeFileSync(dir+'/'+id+'.glb',Buffer.concat([header,info,bin,body]));
}
const sum=readdirSync(dir).reduce((v,x)=>v+statSync(join(dir,x)).size,0);
console.log('Encoded gallery resources',sum,'bytes');
