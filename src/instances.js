import * as T from 'three';

// Split a fixed instanced mesh into small spatial cells once. Leave the
// mesh's bounds, the full shadow pass and the number of draw calls intact.
// Rebuild the prefix only when a cell enters or leaves the view, from the
// immutable originals in their original order (important for transparency).
export function instanceCells(mesh,step,padding){
 if(!mesh.isInstancedMesh||mesh.count<2)return;
 const g=mesh.geometry,n=mesh.count,grid=new Map(),members=[];
 const mat=new T.Matrix4(),box=new T.Box3(),center=new T.Vector3();
 if(!g.boundingBox)g.computeBoundingBox();
 for(let i=0;i<n;i++){
   mesh.getMatrixAt(i,mat);mat.premultiply(mesh.matrixWorld);
   box.copy(g.boundingBox).applyMatrix4(mat).getCenter(center);
   const key=Math.floor(center.x/step)+','+Math.floor(center.y/step)+','+Math.floor(center.z/step);
   if(!grid.has(key))grid.set(key,{box:new T.Box3(),active:true});
   const cell=grid.get(key);
   cell.box.union(box);members.push(cell);
 }
 if(grid.size<2)return;
 const list=Array.from(grid.values());
 for(const part of list)part.box.expandByScalar(padding);
 const streams=[mesh.instanceMatrix,mesh.instanceColor].filter(Boolean)
   .map(attr=>({attr,source:attr.array.slice()}));
 function compact(){
   for(const {attr,source} of streams){
     const size=attr.itemSize;
     let k=0;
     for(let i=0;i<n;i++){
       if(!members[i].active)continue;
       for(let j=0;j<size;j++)attr.array[k++]=source[size*i+j];
     }
     mesh.count=k/size;
     if(k){
       attr.clearUpdateRanges();attr.addUpdateRange(0,k);attr.needsUpdate=true;
     }
   }
 }
 return {list,compact};
}
