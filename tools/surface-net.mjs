// Shared offline scalar-field sculpting tools for the statue and visitors.
import * as T from 'three';
const {abs,min,max,sqrt}=Math;
export const smin=(a,b,k)=>{
 const d=max(0,k-abs(a-b));
 return min(a,b)-.25*d*d/k;
};
const clamp=v=>max(0,min(1,v));
export function ribbon(points,resolution){
 const curve=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)),false,'catmullrom',.48);
 const pieces=[];
 let last=curve.getPoint(0),r=points[0][3];
 for(let i=1;i<=resolution;i++){
   const v=i/resolution,p=curve.getPoint(v);
   const t=v*(points.length-1),k=min(points.length-2,Math.floor(t));
   const radius=T.MathUtils.lerp(points[k][3],points[k+1][3],t-k);
   const dx=p.x-last.x,dy=p.y-last.y,dz=p.z-last.z;
   const d=dx*dx+dy*dy+dz*dz;
   const slope=radius-r;
   pieces.push({x:last.x,y:last.y,z:last.z,dx,dy,dz,inv:1/d,r,slope,stretch:slope/sqrt(max(.00001,d-slope*slope))});
   last=p;r=radius;
 }
 return (x,y,z)=>{
   let value=100;
   for(const p of pieces){
     const u=x-p.x,v=y-p.y,w=z-p.z;
     const proj=(u*p.dx+v*p.dy+w*p.dz)*p.inv;
     const radial=max(0,(u*u+v*v+w*w)*p.inv-proj*proj);
     const a=clamp(proj+sqrt(radial)*p.stretch);
     const i=u-p.dx*a,j=v-p.dy*a,l=w-p.dz*a;
     const d=sqrt(i*i+j*j+l*l)-p.r-a*p.slope;
     if(d<value)value=d;
   }
   return value;
 };
}
export function oval(a,b,c,rx,ry,rz,turn=0) {
 const cos=Math.cos(turn),sin=Math.sin(turn),r=min(rx,ry,rz);
 return (x,y,z)=>{
   const i=((x-a)*cos+(y-b)*sin)/rx;
   const j=((y-b)*cos-(x-a)*sin)/ry;
   const k=(z-c)/rz;
   return (sqrt(i*i+j*j+k*k)-1)*r;
 };
}

export function spacing(from,...parts){
 const a=[from];
 for(const [to,step] of parts){
   const n=Math.ceil((to-from)/step);
   for(let i=1;i<=n;i++)a.push(T.MathUtils.lerp(from,to,i/n));
   from=to;
 }
 return a;
}

export function surfaceNet(field,X,Y,Z){
 const nx=X.length,ny=Y.length,nz=Z.length;
 const sampled=field instanceof Float32Array;
 const a=sampled?field:new Float32Array(nx*ny*nz),b=new Int32Array(a.length);b.fill(-1);
 const vertices=[],indices=[];
 const axis=[1,nx,nx*ny];
 const p=[0,1,nx,1+nx,nx*ny,nx*ny+1,nx*ny+nx,nx*ny+1+nx];
 const edges=[];
 for(let u=0;u<8;u++)for(let j=0;j<3;j++)if(!(u&(1<<j)))edges.push([u,u+(1<<j),j]);
 if(!sampled)for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  a[k*nx*ny+j*nx+i]=field(X[i],Y[j],Z[k]);
 }
 for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
  const m=k*nx*ny+j*nx+i;
  let mask=0;
  for(let u=0;u<8;u++)if(a[m+p[u]]<0)mask|=1<<u;
  if(!mask||mask===255)continue;
  let count=0,tx=0,ty=0,tz=0;
  for(const [u,v,dir] of edges){
    const x=a[m+p[u]],y=a[m+p[v]];
    if((x<0)===(y<0))continue;
    const w=x/(x-y);
    count++;tx+=dir===0?w:u&1;ty+=dir===1?w:(u>>1)&1;tz+=dir===2?w:(u>>2)&1;
  }
  const world=[T.MathUtils.lerp(X[i],X[i+1],tx/count),T.MathUtils.lerp(Y[j],Y[j+1],ty/count),T.MathUtils.lerp(Z[k],Z[k+1],tz/count)];
  b[m]=vertices.length/3;
  vertices.push(...world);
  for(let dir=0;dir<3;dir++){
    if((a[m]<0)===(a[m+axis[dir]]<0))continue;
    const u=axis[(dir+1)%3],v=axis[(dir+2)%3];
    const A=b[m],B=b[m-u],C=b[m-u-v],D=b[m-v];
    if(min(A,B,C,D)<0)throw Error('Non-manifold boundary');
    if(a[m]<0)indices.push(A,B,C,A,C,D);else indices.push(A,C,B,A,D,C);
  }
 }
 // Tangential relaxation smooths the changes in voxel pitch without
 // rounding away the clefts between fingers.
 const g=new T.BufferGeometry();
 const pos=new T.Float32BufferAttribute(vertices,3);
 g.setAttribute('position',pos);g.setIndex(indices);
 for(let pass=0;pass<3;pass++){
  const acc=new Float32Array(pos.array.length),counts=new Uint16Array(pos.count);
  for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
    const a=indices[i+j],b=indices[i+(j+1)%3];
    for(let k=0;k<3;k++)acc[3*a+k]+=pos.array[3*b+k];
    counts[a]++;
  }
  for(let i=0;i<pos.count;i++)for(let j=0;j<3;j++){
     const k=i*3+j;pos.array[k]=T.MathUtils.lerp(pos.array[k],acc[k]/counts[i],.58);
  }
 }
 
 return {pos,indices};
}
