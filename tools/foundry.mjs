// Join the nineteen separate shells of the original study into a single
// casting. This is an offline job. The viewer needs only a single draw
// with positions, normals and the baked fraction of unoccluded sky.
import {readFileSync,writeFileSync} from 'node:fs';
import * as T from 'three';
import {MeshoptSimplifier as simplify} from 'meshoptimizer/simplifier';
import {surfaceNet,ribbon,smin,oval} from './surface-net.mjs';
import {visibility} from './ambient.mjs';
globalThis.matchMedia=()=>({matches:false});
const {soften}=await import('../src/casting.js');
const {ceil,floor,abs,max,min}=Math;
const src=readFileSync(new URL('../assets/model/god.glb',import.meta.url));
const size=src.readUInt32LE(12);
const doc=JSON.parse(src.subarray(20,20+size));
const ib=src.byteOffset+28+size;
const read=(k,n,Type=Float32Array)=>{
 const {count,bufferView}=doc.accessors[k];
 return new T.BufferAttribute(new Type(src.buffer,ib+(doc.bufferViews[bufferView].byteOffset||0),n*count),n);
};
const g=new T.BufferGeometry();
g.setAttribute('position',read(0,3));
g.setAttribute('normal',read(1,3));
g.setAttribute('uv',read(2,2));
g.setIndex(read(3,1,Uint16Array));
// Keep the silhouette and posture of the study. Remove the five
// intersecting fingertips and palm on each side before sculpting the
// extended hands. Connect vertices across the source's texture cuts.
function forearms(g){
 const {position:p}=g.attributes;
 const indices=g.index.array,groups=new Map(),tags=[],neighbours=[];
 for(let i=0;i<p.count;i++){
   const point=[p.getX(i),p.getY(i),p.getZ(i)];
   const key=point.map(x=>Math.round(x*100000)).join('/');
   if(!groups.has(key)){
     groups.set(key,groups.size);neighbours.push({x:Math.abs(point[0]),links:[]});
   }
   tags.push(groups.get(key));
 }
 for(let k=0;k<indices.length;k++){
   const a=tags[indices[k]],b=tags[indices[k-k%3+(k+1)%3]];
   neighbours[a].links.push(b);
 }
 const visited=new Set(),removed=new Set();
 for(let i=0;i<neighbours.length;i++){
   if(visited.has(i))continue;
   const queue=[i];visited.add(i);
   for(const a of queue)for(const b of neighbours[a].links){
     if(!visited.has(b)){queue.push(b);visited.add(b)}
   }
   if(queue.every(a=>neighbours[a].x>.77))for(const a of queue)removed.add(a);
 }
 g.setIndex(Array.from(indices).filter(i=>!removed.has(tags[i])));
 for(let i=0;i<p.count;i++){
   const x=p.getX(i);
   if(abs(x)<.633)continue;
   const arm=x<0?left:right;
   const u=arm.u(abs(x),p.getY(i)),v=arm.v(abs(x),p.getY(i));
   const t=T.MathUtils.smoothstep(u,-.106,.054);
   const length=u-.019*t;
   const span=v*(1.-.37*t);
   p.setXYZ(i,Math.sign(x)*(arm.x+length*arm.c+span*arm.s),
     arm.y-length*arm.s+span*arm.c,.031+(p.getZ(i)-.031)*(1.-.326*t));
 }
}
function hand(x,y,angle){
 const c=Math.cos(angle),s=Math.sin(angle);
 return {x,y,c,s,u:(a,b)=>(a-x)*c-(b-y)*s,v:(a,b)=>(a-x)*s+(b-y)*c};
}
const left=hand(.82,1.079,.599),right=hand(.811,1.185,.489);
forearms(g);
const study=soften(g,true);

// Rasterise signed intersections along each axis. Integrate fractional
// coverage between crossings, using winding to union overlapping volumes.
const pitch=.00525;
function span(from,to){
 return Array.from({length:ceil((to-from)/pitch)},(_,i)=>from+pitch*i);
}
const X=span(-1.09843,1.099),Y=span(-.06153,2.067),Z=span(-.42627,.426);
const axes=[X,Y,Z],stride=[1,X.length,X.length*Y.length];
const grid=new Float32Array(X.length*Y.length*Z.length);
const vertex=study.attributes.position.array,index=study.index.array;
function integrate(axis){
 const U=(axis+1)%3,V=(axis+2)%3;
 const nu=axes[U].length,nv=axes[V].length;
 const rows=new Array(nu*nv);
 const coordinate=(i,a)=>(vertex[3*i+a]-axes[a][0])/pitch;
 for(let k=0;k<index.length;k+=3){
   const a=index[k],b=index[k+1],c=index[k+2];
   const x=coordinate(a,U),y=coordinate(a,V),z=coordinate(a,axis);
   const dx=coordinate(b,U)-x,dy=coordinate(b,V)-y,dz=coordinate(b,axis)-z;
   const ex=coordinate(c,U)-x,ey=coordinate(c,V)-y,ez=coordinate(c,axis)-z;
   const det=dx*ey-ex*dy;
   if(abs(det)<1e-10)continue;
   const x0=ceil(x+min(0,dx,ex)),x1=floor(x+max(0,dx,ex));
   const y0=ceil(y+min(0,dy,ey)),y1=floor(y+max(0,dy,ey));
   for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
     const u=((i-x)*ey-(j-y)*ex)/det,v=((j-y)*dx-(i-x)*dy)/det;
     if(u<0||v<0||u+v>1)continue;
     (rows[i+j*nu]??=[]).push((det<0?-1:1)*(z+u*dz+v*ez));
   }
 }
 for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
   const cuts=rows[j*nu+i];
   if(!cuts)continue;
   cuts.sort((a,b)=>abs(a)-abs(b));
   const offset=i*stride[U]+j*stride[V];
   let winding=0,start=0;
   for(const t of cuts){
     if(!winding)start=abs(t);
     winding+=t<0?-1:1;
     if(!winding){
       const end=abs(t);
       for(let z=ceil(start-.5);z<=end+.5;z++){
         grid[offset+z*stride[axis]]+=min(z+.5,end)-max(z-.5,start);
       }
     }
   }
 }
}
for(let i=0;i<3;i++)integrate(i);
for(let i=0;i<grid.length;i++)grid[i]=1.42-grid[i];
// The thumbs open away from the other digits. Each finger arches
// gently back, with a broad knuckle and a round pad at the tip.
const palm=oval(.086,.001,.006,.087,.081,.042);
const heel=oval(.024,.0,.001,.077,.054,.043);
const thenar=oval(.075,-.046,.019,.047,.039,.031,-.59);
const thumb=ribbon([[.048,-.041,.004,.026],[.083,-.072,.02,.024],[.113,-.101,.035,.018],[.136,-.116,.05,.017]],8);
const fingers=[
 [.059,.2,.114,.006,.017],[.020,.243,.04,.014,.0185],
 [-.021,.229,-.038,.023,.0175],[-.058,.192,-.097,.018,.0154]
].map(([start,tip,span,h,r])=>ribbon([
 [.092,start*.781,.001,r*1.39],[.129,start,.006,r*1.254],
 [.129+.43*(tip-.129),start+.42*(span-start),.006+h*.29,r],
 [tip-.019,span*.95,h+.013,r*.889],[tip,span,h+.023,r]
],9));
for(let iz=0;iz<Z.length;iz++)if(abs(Z[iz]-.031)<.128){
 for(let iy=0;iy<Y.length;iy++)if(Y[iy]>.72&&Y[iy]<1.401){
   for(let ix=0;ix<X.length;ix++){
     const x=abs(X[ix]);
     if(x<.699)continue;
     const arm=X[ix]<0?left:right,u=arm.u(x,Y[iy]),v=arm.v(x,Y[iy]),w=Z[iz]-.031;
     if(u<-.084||abs(v)>.166||u>.29)continue;
     let d=smin(heel(u,v,w),palm(u,v,w),.027);
     d=smin(d,thenar(u,v,w),.02);
     d=smin(d,thumb(u,v,w),.016);
     for(const digit of fingers)d=smin(d,digit(u,v,w),.014);
     const k=ix+iy*stride[1]+iz*stride[2];
     grid[k]=min(grid[k],max(-1.58,d*2.26/pitch));
   }
 }
}
// Diffuse sub-voxel contacts between fingers before triangulating. A
// checkerboard of signs on a cell face would create a four-way edge.
const next=new Float32Array(grid.length);
for(const s of stride){
 for(let i=s;i<grid.length-s;i++)next[i]=grid[i]*.55+.225*(grid[i-s]+grid[i+s]);
 grid.set(next);
}
function seal(){
 let changes=0;
 for(let k=0;k<3;k++){
   const a=stride[k],b=stride[(k+1)%3];
   for(let m=0;m<grid.length-a-b;m++){
      const A=grid[m],B=grid[m+a],C=grid[m+b],D=grid[m+a+b];
      if((A<0)===(B<0)||(A<0)===(C<0)||(A<0)!==(D<0))continue;
      const p=Math.min(abs(A),abs(B),abs(C),abs(D));
      const j=abs(A)===p?m:abs(B)===p?m+a:abs(C)===p?m+b:m+a+b;
      grid[j]=grid[j]<0?.132:-.132;
      changes++;
   }
 }
 return changes;
}
for(let i=0;i<4&&seal();i++);
const {pos,indices}=surfaceNet(grid,X,Y,Z);
console.log('Cast surface',pos.count,indices.length/3);
const face=Uint32Array.from(indices);
const points=pos.array;
const accum=new Float32Array(points.length),degree=new Uint16Array(pos.count);
const rate=new Float32Array(pos.count);
for(const id of face)degree[id]++;
for(let i=0;i<pos.count;i++){
 const x=abs(points[i*3]),y=points[i*3+1];
 // Slow relaxation at the tips, increasing through the heel of the hand
 // and the junction of the arm and torso.
 rate[i]=y<.15||x>.926?.218:x>.722?.831:.782;
}
function smooth(data,weight,unit=false){
 accum.fill(0);
 for(let i=0;i<face.length;i+=3){
   for(let j=0;j<3;j++){
     const a=3*face[i+j],b=3*face[i+(j+1)%3];
     accum[a]+=data[b];accum[a+1]+=data[b+1];accum[a+2]+=data[b+2];
   }
 }
 for(let i=0;i<degree.length;i++){
   const amount=rate[i]*weight,j=i*3;
   for(let k=j;k<j+3;k++)data[k]+=amount*(accum[k]/degree[i]-data[k]);
   if(unit){
     const d=1/Math.hypot(data[j],data[j+1],data[j+2]);
     for(let k=j;k<j+3;k++)data[k]*=d;
   }
 }
}
for(let i=0;i<21;i++)smooth(points,.91);
const surface=new T.BufferGeometry();
surface.setAttribute('position',pos);
surface.setIndex(new T.BufferAttribute(face,1));
surface.computeVertexNormals();
const directions=surface.attributes.normal.array;
for(let i=0;i<9;i++)smooth(directions,.947,true);

// Keep the smooth normal field sampled before reducing the triangles.
await simplify.ready;
const [lod,error]=simplify.simplifyWithAttributes(face,points,3,directions,3,[.014,.014,.014],
 null,32160*3,.012,['RegularizeLight','PreserveFolds']);
const [remap,count]=simplify.compactMesh(lod);
console.log('Final surface',count,lod.length/3,'error',error);
if(count>65534)throw Error('Casting exceeds 16 bit index capacity');
const geo=new T.BufferGeometry();
const pack=values=>{
 const out=new Float32Array(count*3);
 for(let i=0;i<remap.length;i++){
   const j=remap[i];if(j>=count)continue;
   for(let k=0;k<3;k++)out[3*j+k]=values[3*i+k];
 }
 return new T.BufferAttribute(out,3);
};
geo.setAttribute('position',pack(points));
geo.setAttribute('normal',pack(directions));
geo.setIndex(new T.BufferAttribute(new Uint16Array(lod),1));
geo.computeBoundingBox();
const sky=visibility([{geo,offset:0}],{samples:224,size:984,span:2.609,height:1,solid:true});
const uv=new Float32Array(2*count);
for(let i=0;i<count;i++)uv[2*i]=Math.round(1023*min(1,sky[i]))/1023;
geo.setAttribute('uv',new T.BufferAttribute(uv,2));
console.log('Sky visibility',Math.min(...sky),Math.max(...sky));

// Preserve the coordinate system, source credits and original model.
const parts=[],views=doc.bufferViews;
let cursor=0;
for(const [k,{array,count}] of [geo.attributes.position,geo.attributes.normal,geo.attributes.uv,geo.index].entries()){
 doc.accessors[k].count=count;
 views[k].byteOffset=cursor;
 views[k].byteLength=array.byteLength;
 parts.push(Buffer.from(array.buffer));cursor+=array.byteLength;
}
doc.accessors[0].min=geo.boundingBox.min.toArray();
doc.accessors[0].max=geo.boundingBox.max.toArray();
doc.bufferViews.length=4;
delete doc.meshes[0].primitives[0].material;
for(const key of ['images','materials','samplers','textures'])delete doc[key];
doc.asset.generator='Museum foundry, from '+doc.asset.generator;
doc.buffers[0].byteLength=cursor;
const pad=n=>(4-n%4)%4;
const json=Buffer.from(JSON.stringify(doc));
const js=Buffer.concat([json,Buffer.alloc(pad(json.length),32)]);
const bin=Buffer.concat([...parts,Buffer.alloc(pad(cursor))]);
const word=(...a)=>Buffer.from(Uint32Array.from(a).buffer);
writeFileSync(new URL('../assets/model/bronze.glb',import.meta.url),
 Buffer.concat([word(0x46546c67,2,28+js.length+bin.length,js.length,0x4e4f534a),js,word(bin.length,0x004e4942),bin]));
