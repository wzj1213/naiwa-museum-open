import * as T from 'three';

// The wings, halos and open hands have large holes in silhouette. Cache a
// hierarchy over local triangle runs so a ray can pass through those holes.
// The gallery's meshes are static and can share the same index across copies.
const trees=new WeakMap();
function treeFor(shape){
 if(trees.has(shape))return trees.get(shape);
 const coords=shape.attributes.position,idx=shape.index?.array;
 const v=new T.Vector3();
 function group(lo,hi){
   const bounds=new T.Box3();
   if(hi-lo<=96){
     for(let i=lo;i<hi;i++)bounds.expandByPoint(v.fromBufferAttribute(coords,idx?idx[i]:i));
     return {bounds,lo,hi};
   }
   const middle=lo+3*Math.floor((hi-lo)/6);
   const left=group(lo,middle),right=group(middle,hi);
   bounds.copy(left.bounds).union(right.bounds);
   return {bounds,left,right};
 }
 const root=group(0,idx?.length||coords.count);
 trees.set(shape,root);
 return root;
}
export function figurePicker(root){
 const all=[],whole=new T.Box3(),m=new T.Matrix4(),local=new T.Ray();
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),pt=new T.Vector3();
 root.updateMatrixWorld(true);
 root.traverse(child=>{
   if(!child.isMesh||child.material.transparent)return;
   const geom=child.geometry;
   const tree=treeFor(geom);
   for(let i=0;i<(child.isInstancedMesh?child.count:1);i++){
     if(child.isInstancedMesh)child.getMatrixAt(i,m);
     else m.identity();
     const world=m.clone().premultiply(child.matrixWorld);
     const box=tree.bounds.clone().applyMatrix4(world);
     whole.union(box);
     all.push({world,box,inv:world.clone().invert(),tree,coords:geom.attributes.position,indices:geom.index?.array});
   }
 });
 function test(node,part,eye,max){
   if(!local.intersectsBox(node.bounds))return max;
   if(node.left){
     max=test(node.left,part,eye,max);
     return test(node.right,part,eye,max);
   }
   const {indices,coords,world}=part;
   for(let i=node.lo;i<node.hi;i+=3){
     a.fromBufferAttribute(coords,indices?indices[i]:i);
     b.fromBufferAttribute(coords,indices?indices[i+1]:i+1);
     c.fromBufferAttribute(coords,indices?indices[i+2]:i+2);
     if(local.intersectTriangle(a,b,c,false,pt))max=Math.min(max,eye.distanceTo(pt.applyMatrix4(world)));
   }
   return max;
 }
 function pick(ray){
   if(!ray.intersectsBox(whole))return Infinity;
   let max=Infinity;
   for(const part of all){
      if(!ray.intersectsBox(part.box))continue;
      local.copy(ray).applyMatrix4(part.inv);
      max=test(part.tree,part,ray.origin,max);
   }
   return max;
 }
 pick.bounds=whole;
 return pick;
}

// Hangings and plaques never move. Reject entire branches before running
// exact Three.js mesh tests. Preserve display order for coincident surfaces.
export function galleryPicker(exhibits){
 const leaves=[],candidates=[],hits=[];
 const order=(a,b)=>a.order-b.order;
 function add(ex,mesh,bounds){
   leaves.push({ex,mesh,bounds:bounds.clone().expandByScalar(.0001),order:leaves.length,
      flat:ex.hit.geometry.parameters.depth<.5,s:Math.sin(ex.yaw),c:Math.cos(ex.yaw)});
 }
 for(const ex of exhibits){
   if(ex.plaque)add(ex,ex.plaque,new T.Box3().setFromObject(ex.plaque));
   if(ex.figure){
     ex.onSilhouette=figurePicker(ex.figure);
     add(ex,null,ex.onSilhouette.bounds);
   }else add(ex,ex.hit,new T.Box3().setFromObject(ex.hit));
 }
 function tree(items){
   if(items.length===1)return items[0];
   const bounds=new T.Box3();
   for(const leaf of items)bounds.union(leaf.bounds);
   const axis=bounds.max.x-bounds.min.x>bounds.max.z-bounds.min.z?'x':'z';
   const middle=item=>item.bounds.min[axis]+item.bounds.max[axis];
   items.sort((a,b)=>middle(a)-middle(b));
   const split=items.length>>1;
   return {bounds,left:tree(items.slice(0,split)),right:tree(items.slice(split))};
 }
 const root=tree(leaves);
 function visit(node,ray){
   if(!ray.intersectsBox(node.bounds))return;
   if(node.ex)candidates.push(node);
   else{visit(node.left,ray);visit(node.right,ray)}
 }
 return (caster,pos,clear)=>{
   let best=null,contact=null,closest=Infinity;
   candidates.length=0;
   visit(root,caster.ray);
   if(candidates.length>1)candidates.sort(order);
   for(const {ex,mesh,flat,c,s} of candidates){
     if(flat&&(pos.x-ex.pt.x)*s+(pos.z-ex.pt.z)*c<0)continue;
     if(mesh){
       hits.length=0;
       const hit=caster.intersectObject(mesh,false,hits)[0];
       if(hit&&hit.distance<closest&&clear(pos,hit.point)){
         best=ex;contact=hit.point;closest=hit.distance;
       }
     }else{
       const d=ex.onSilhouette(caster.ray);
       if(d<closest&&clear(pos,ex.pt)){best=ex;contact=null;closest=d}
     }
   }
   return {best,contact,closest};
 };
}
