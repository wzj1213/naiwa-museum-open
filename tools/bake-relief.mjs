// Ambient light for the marble is sampled offline. One byte of visibility
// per vertex follows the same mesh order used by the browser and studio.
import {readFileSync,writeFileSync} from 'node:fs';
import {visibility} from './ambient.mjs';
import * as T from 'three';
globalThis.matchMedia=()=>({matches:false});
const {makeAngel}=await import('../src/sculpture.js');
const {materials:M}=await import('../src/fabric.js');
for(const key of ['sun','model','silk','quill','light','shine','gold','brass']){
 M[key]=new T.MeshStandardMaterial();
}
const hand=readFileSync(new URL('../assets/model/prayer.bin',import.meta.url));
const group=new T.Group();makeAngel(group,hand.buffer.slice(hand.byteOffset,hand.byteOffset+hand.byteLength),null);
group.updateMatrixWorld(true);
const blocks=[];
let count=0,total=0;
group.traverse(m=>{
 if(!m.isMesh)return;
 const g=m.geometry;
 const save=g.attributes.color&&[M.model,M.quill,M.silk].includes(m.material);
 // The luminous metal aureole does not darken the sculpture.
 if(!save)return;
 const t=g.clone().applyMatrix4(m.matrixWorld);
 blocks.push({geo:t,offset:count});
 count+=g.attributes.position.count;total+=g.index.count;
});
console.log('Casting relief',count,'points',total/3,'faces');
console.time('visibility');
const vis=visibility(blocks,{samples:+process.argv[2]||104,size:+process.argv[3]||1280,height:2.2,span:9.98});
const out=Uint8Array.from(vis,value=>Math.round(255*Math.min(1,value/1.19)));
writeFileSync(new URL('../assets/model/relief.bin',import.meta.url),out);
console.timeEnd('visibility');
console.log('Mean',Math.round(out.reduce((a,b)=>a+b,0)/count));
