// Pack just the sky hemisphere from Poly Haven's CC0 Waterkloof Farm
// 4K Radiance file. The walking shader decodes this exposure in linear space.
// Keep the solar disc analytic, so an HDR panorama need not ship with the game.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {FloatType} from 'three';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
const src=readFileSync(process.argv[2]);
const {width:w,height:h,data}=new HDRLoader().setDataType(FloatType)
 .parse(src.buffer.slice(src.byteOffset,src.byteOffset+src.byteLength));
if(w!==4096||h!==2048)throw Error('Expected waterkloof_farm_4k.hdr');
const half=h/2;
const rgb=Buffer.alloc(3*w*half);
const encode=v=>v<.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055;
let peak=0,at=0;
for(let i=0;i<w*half;i++){
 if(peak<data[4*i+1]){peak=data[4*i+1];at=i}
 for(let k=0;k<3;k++){
   // Reproject the 38° sun onto the museum's 43° shadow direction.
   // The ends stay at the horizon and pole. The lowest 4° are masked
   // by the atmospheric horizon and the actual landscape meshes.
   const u=i%w;
   const r=Math.floor(i/w);
   const v=Math.min(half-1,r+Math.sin(Math.PI*(r+.5)/half)*.05967*half);
   const a=Math.floor(v),b=Math.min(half-1,a+1);
   const x=Math.max(0,(1.-(v-a))*data[4*(a*w+u)+k]+(v-a)*data[4*(b*w+u)+k]);
   rgb[3*i+k]=Math.round(255*encode(x/(x+1.34)));
 }
}
const px=((at%w)+.5)/w,alt=(.5-(Math.floor(at/w)+.5)/h)*180;
console.log('Solar longitude, elevation',px,alt);
const ppm=Buffer.concat([Buffer.from('P6\n'+w+' '+half+'\n255\n'),rgb]);
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
for(const [size,dir] of [[4096,'stone'],[1536,'arrival']]){
 execFileSync('cwebp',['-quiet','-q','92','-m','5','-sharp_yuv','-resize',''+size,''+(size/4),
 '-o','assets/'+dir+'/zenith.webp','--','-'],{input:ppm});
}
