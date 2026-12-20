// Bake visibility once for the cast bronze and the marble group.
// Treat the two-sided feathers separately from a closed surface.
export function visibility(blocks,{samples,size,height,span,solid=false}){
const count=blocks.reduce((n,b)=>n+b.geo.attributes.position.count,0);
const total=blocks.reduce((n,b)=>n+b.geo.index.count,0);
const arr=()=>new Float32Array(count);
const x=arr(),y=arr(),z=arr(),nx=arr(),ny=arr(),nz=arr(),weights=arr(),sky=arr();
const faces=new Uint32Array(total);
let m=0;
for(const {geo,offset} of blocks){
 const p=geo.attributes.position.array,n=geo.attributes.normal.array;
 for(let i=0;i<geo.attributes.position.count;i++){
   const j=i+offset;
   x[j]=p[3*i];y[j]=p[3*i+1]-height;z[j]=p[3*i+2];
   nx[j]=n[3*i];ny[j]=n[3*i+1];nz[j]=n[3*i+2];
 }
 for(const index of geo.index.array)faces[m++]=index+offset;
}
const scale=(size-4)/span;
const depth=new Float32Array(size*size);
const s=arr(),t=arr(),a=arr();
const {sqrt,sin,cos,abs,min,max,ceil,floor}=Math;
function expose(k){
 const angle=k*2.39996322973;
 const h=1-2*(k+.5)/samples;
 const r=sqrt(max(0,1-h*h));
 const u=cos(angle),v=sin(angle),Lx=r*u,Ly=h,Lz=r*v;
 depth.fill(-100);
 for(let i=0;i<count;i++){
   s[i]=size*.5+scale*(v*x[i]-u*z[i]);
   t[i]=size*.5+scale*(-h*u*x[i]+r*y[i]-h*v*z[i]);
   a[i]=x[i]*Lx+y[i]*Ly+z[i]*Lz;
 }
 // Orthographic depth raster, both sides. The surface occludes itself,
 // including the underside of an overhanging feather and the palm creases.
 for(let k=0;k<total;k+=3){
    const i=faces[k],j=faces[k+1],l=faces[k+2];
    const x0=s[i],y0=t[i];
    const dx=s[j]-x0,dy=t[j]-y0,ux=s[l]-x0,uy=t[l]-y0;
    const det=dx*uy-dy*ux;
    if(abs(det)<.00001)continue;
    const lo=ceil(min(x0,s[j],s[l])),hi=floor(max(x0,s[j],s[l]));
    const bottom=ceil(min(y0,t[j],t[l])),top=floor(max(y0,t[j],t[l]));
    if(bottom>top||lo>hi)continue;
    const inv=1/det,da=a[j]-a[i],db=a[l]-a[i];
    for(let py=bottom;py<=top;py++){
      const p=py*size;
      for(let px=lo;px<=hi;px++){
        const f=((px-x0)*uy-(py-y0)*ux)*inv;
        if(f<-.00002||f>1.00002)continue;
        const g=((py-y0)*dx-(px-x0)*dy)*inv;
        if(g<-.00002||g+f>1.00002)continue;
        const z=a[i]+f*da+g*db;
        if(z>depth[px+p])depth[px+p]=z;
      }
    }
 }
 const energy=1.+.452*h;
 for(let i=0;i<count;i++){
   const tilt=nx[i]*Lx+ny[i]*Ly+nz[i]*Lz;
   // Both signs support decorative two-sided components. An unoccluded
   // convex surface receives half of the angular integral.
   const cos=solid?max(0,tilt):abs(tilt);
   const w=cos*energy;
   const bias=(solid?.00061:.0028)+.53/scale/max(.092,cos);
   const p=((t[i]+.5)|0)*size+((s[i]+.5)|0);
   const gap=depth[p]-a[i]-bias;
   const light=gap<0?1:gap<.018?1-.97*gap/.018:0;
   sky[i]+=light*w;weights[i]+=(solid?energy:.50)*cos;
 }
}

for(let k=0;k<samples;k++)expose(k);
const vis=arr(),smooth=arr(),degree=arr();
for(let j=0;j<count;j++)vis[j]=max(.018,min(1.19,sky[j]/(weights[j]||1)));
// Smooth within, never across, individual feathers.
for(let pass=0;pass<3;pass++){
 smooth.fill(0);degree.fill(0);
 for(let i=0;i<total;i+=3){
   const p=faces[i],q=faces[i+1],r=faces[i+2];
   smooth[p]+=vis[q]+vis[r];degree[p]+=2;
   smooth[q]+=vis[p]+vis[r];degree[q]+=2;
   smooth[r]+=vis[p]+vis[q];degree[r]+=2;
 }
 for(let i=0;i<count;i++)if(degree[i])vis[i]=.452*vis[i]+.548*smooth[i]/degree[i];
}
return vis;
}
