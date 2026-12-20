import {MeshoptDecoder as decoder} from 'meshoptimizer/decoder';

export async function unpack(buffer,hand){
 await decoder.ready;
 const header=new DataView(buffer);
 const [size,offset,count,indices,vlen,ilen]=Array.from({length:6},(_,i)=>header.getUint32(4*i,true));
 const scale=header.getFloat64(24,true),stride=hand?8:16;
 const start=offset+count*(hand?6:32);
 if(size>8*1024*1024||start+2*indices>size||offset+(vlen+ilen)+32>buffer.byteLength)throw Error('Unexpected sculpture block');
 const dst=new Uint8Array(size),temp=new Uint8Array(count*stride);
 dst.set(new Uint8Array(buffer,32,offset));
 const base=32+offset;
 decoder.decodeVertexBuffer(temp,count,stride,new Uint8Array(buffer,base,vlen));
 decoder.decodeIndexBuffer(dst.subarray(start,start+indices*2),indices,2,new Uint8Array(buffer,base+vlen,ilen));
 dst.set(new Uint8Array(buffer,base+vlen+ilen),start+indices*2);
 if(hand){
    for(let i=0;i<count;i++)dst.set(temp.subarray(8*i,8*i+6),offset+6*i);
 }else{
    const a=new Int16Array(temp.buffer),b=new Float32Array(dst.buffer,offset,count*8);
    for(let i=0;i<count;i++){
      for(let k=0;k<3;k++){
        b[3*i+k]=a[8*i+k]/scale;
        b[3*count+3*i+k]=a[8*i+3+k]/8192;
      }
      for(let k=0;k<2;k++)b[6*count+2*i+k]=a[8*i+6+k]/32000+.5;
    }
 }
 return dst.buffer;
}
