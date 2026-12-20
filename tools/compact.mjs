import {MeshoptEncoder as encoder} from 'meshoptimizer/encoder';
await encoder.ready;
// Preserve vertex order (the angel carries per-vertex baked illumination)
// and every triangle. One reversible transport block per model. Only the
// imported GLB floats are quantised, at < 0.1 mm on a 5 m figure.
export function compact(src,hand){
 const offset=hand?8:28+src.readUInt32LE(12);
 let count,indices,scale=1;
 if(hand){
   count=src.readUInt32LE(0);indices=src.readUInt32LE(4);
 }else{
   const info=JSON.parse(src.subarray(20,offset-8));
   count=info.accessors[0].count;indices=info.accessors[3].count;
   if(info.bufferViews[3].byteOffset!==count*32||info.accessors[3].componentType!==5123)
     throw Error('Unexpected mesh layout');
   scale=32000/Math.max(...info.accessors[0].min.map(Math.abs),...info.accessors[0].max.map(Math.abs));
 }
 const stride=hand?8:16,raw=Buffer.alloc(count*stride);
 const start=offset+count*(hand?6:32);
 if(hand){
    for(let i=0;i<count;i++)src.copy(raw,8*i,offset+6*i,offset+6*i+6);
 }else{
    for(let i=0;i<count;i++){
      for(let k=0;k<3;k++){
        raw.writeInt16LE(Math.round(src.readFloatLE(offset+12*i+4*k)*scale),16*i+k*2);
        raw.writeInt16LE(Math.round(src.readFloatLE(offset+12*count+12*i+k*4)*8192),16*i+6+k*2);
      }
      for(let k=0;k<2;k++){
        const u=src.readFloatLE(offset+24*count+i*8+k*4);
        raw.writeInt16LE(Math.round((u-.5)*32000),16*i+12+2*k);
      }
    }
 }
 const vertices=encoder.encodeVertexBufferLevel(raw,count,stride,3);
 const faces=encoder.encodeIndexBuffer(src.subarray(start,start+indices*2),indices,2);
 const header=Buffer.alloc(32);
 [src.length,offset,count,indices,vertices.length,faces.length].forEach((v,i)=>header.writeUInt32LE(v,4*i));
 header.writeDoubleLE(scale,24);
 return Buffer.concat([header,src.subarray(0,offset),vertices,faces,src.subarray(start+indices*2)]);
}
