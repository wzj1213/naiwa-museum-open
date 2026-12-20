// Pack the individual 1K JPG assets from the two CC0 libraries for WebGL.
// Pass the directory containing the downloaded originals. Poly Haven's
// diff / nor_gl / rough or Diffuse / nor_gl / Rough names are accepted.
// The standard web build reads the packaged maps and needs no native tools.
import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=resolve(process.argv[2]||'.');
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const catalog=JSON.parse(readFileSync('src/finishes.json'));
const out='assets/finishes';
mkdirSync(out,{recursive:true});
for(const [name,[id,credit,title,n]] of Object.entries(catalog)){
 if(process.argv.length>3&&!process.argv.slice(3).includes(name))continue;
 const paths=['Color','NormalGL','Roughness'].map((field,i)=>{
   const f=credit==='ambientCG'?[id+'_1K-JPG_'+field+'.jpg']:[['diff','Diffuse'],['nor_gl'],['rough','Rough']][i].map(k=>id+'_'+k+'_1k.jpg');
   const path=f.map(q=>join(dir,q)).find(q=>existsSync(q));
   if(!path)throw new Error('Missing '+f[0]);
   return path;
 });
 const base=out+'/'+name;
 execFileSync('cwebp',['-quiet','-q','90','-m','5','-sharp_yuv','-resize',''+n,''+n,paths[0],'-o',base+'.webp']);
 function read(k){
   return execFileSync('ffmpeg',['-nostdin','-loglevel','error','-i',paths[k],'-vf','scale='+n+':'+n+':flags=lanczos','-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:8<<20});
 }
 // R/G encode signed tangent slopes, B is linear roughness. Lossless
 // encoding avoids chroma subsampling the normal field.
 const slopes=read(1),rough=read(2);
 for(let i=2;i<slopes.length;i+=3)slopes[i]=Math.round(rough[i]/2)*2-(rough[i]===255?1:0);
 const header=Buffer.from('P6\n'+n+' '+n+'\n255\n');
 execFileSync('cwebp',['-quiet','-lossless','-m','5','-o',base+'Surface.webp','--','-'],{input:Buffer.concat([header,slopes])});
 console.log(title,n,(statSync(base+'.webp').size+statSync(base+'Surface.webp').size)/1048576);
}
