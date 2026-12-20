import * as T from 'three';
import {solids} from './layout.js';
import {instanceCells} from './instances.js';

// Cull only when the entire bounding box projects onto solid masonry.
// Horizontal portal tests work for the reflected camera too: its position
// differs only in height. Leave skylights and objects above the lintel alone.
// Portal masks for the deep transverse walls. A view is rejected only if
// every projection of a batch crosses masonry, including the reflected eye.
// Coordinates: plane normal, tangent, plane, extent, height and openings.
const curtains=[
 ['z','x',-12,-28.96,28.96,8.51,[[-23.1,-16.9,0,8.3],[-10.04,1.24,0,8.3],[16.9,23.1,0,8.3]]],
 ['z','x',14,-28.96,28.96,8.51,[[-23.03,-16.97,0,8.32],[-3.06,3.06,0,7.24],[16.97,23.03,0,8.32]]]
];
// From a stair court or upper sculpture hall, the nave and its polished
// floor are visible only through the bridge or the lower entrance.
const gates=[-29,29].map(x=>[
 new T.Box3(new T.Vector3(x-.29,5.9,8.83),new T.Vector3(x+.29,8.78,12.65)),
 new T.Box3(new T.Vector3(x-.54,-.12,25.36),new T.Vector3(x+.54,5.86,29.53))
]);
export function glimpseOfNave(camera,frustum){
 const p=camera.position;
 if(Math.abs(p.x)<29.27||p.z< -11.49||p.z>29.95)return true;
 // Near a doorway, an AABB behind the camera may straddle multiple
 // frustum planes. Check the most inward of the four view rays as well.
 const m=camera.matrixWorld.elements,k=camera.projectionMatrix.elements;
 if(Math.abs(p.x)>29.55&&camera.isPerspectiveCamera&&!k[8]&&!k[9]&&
   -Math.sign(p.x)*m[8]>Math.abs(m[0]/k[0])+Math.abs(m[4]/k[5])+.0001)return false;
 const [upper,lower]=gates[+(p.x>0)];
 return frustum.intersectsBox(upper)||frustum.intersectsBox(lower);
}
for(const s of [-1,1]){
 curtains.push(['x','z',s*29,-11.98,29.97,14.43,[[8.91,12.611,5.96,8.69],[25.443,29.405,0,5.75]]]);
 curtains.push(['x','z',s*11,-11.98,13.98,8.559,[[-10.94,-6.56,0,8.31],[2.07,6.43,0,8.33],[8.91,12.612,5.96,8.69]]]);
 const x=s*38.5;
 curtains.push(['z','x',-12,x-9.44,x+9.44,14.45,[[x-3.18,x+3.18,5.94,13.91]]]);
 curtains.push(['z','x',14,x-9.47,x+9.47,14.45,[[s*34-2.39,s*34+2.39,5.95,12.56]]]);
 curtains.push(['z','x',30,x-9.44,x+9.44,12.36,[]]);
}
// A batch and the eye are usually in the same room. Reject all walls on
// the same side in a single mask operation before projecting the corners.
function partitions({min,max}){
 let positive=0,negative=0;
 for(let i=0;i<curtains.length;i++){
   const [axis,,value,,,top]=curtains[i];
   if(min.y>=top+7.5)continue;
   if(min[axis]>value+.023)positive|=1<<i;
   if(max[axis]<value-.023)negative|=1<<i;
 }
 return {positive,negative};
}
function masked(p,min,max,curtain,mirrored){
 const [axis,u,value,begin,end,top,holes]=curtain;
 const k=p[axis],d=value-k;
 if(d>0?min[axis]<=value+.023:max[axis]>=value-.023)return false;
 const a=d/(min[axis]-k),b=d/(max[axis]-k);
 const l=min[u]-p[u],r=max[u]-p[u];
 const left=p[u]+Math.min(a*l,b*l)-.057;
 if(left<begin)return false;
 const right=p[u]+Math.max(a*r,b*r)+.057;
 if(right>end)return false;
 const y=mirrored?-p.y:p.y;
 let low=y+Math.min(a*(min.y-y),b*(min.y-y))-.063;
 let high=y+Math.max(a*(max.y-y),b*(max.y-y))+.063;
 // Fold the virtual segment back over the mirror plane. A crossing
 // on the way from eye to floor is still occluded by masonry.
 if(mirrored&&low<0){
   const before=low;
   low=high<=0?-high:0;
   high=Math.max(-before,high);
 }
 if(high>top)return false;
 for(const [x0,x1,y0,y1] of holes)if(left<x1&&right>x0&&high>y0&&low<y1)return false;
 return true;
}
// The virtual eye also sees the garden beyond the actual end of the
// polished floor. Bound the footprint of all rays through this box at
// the mirror. Low shrubs seen from the bridge often miss it entirely.
function reachesFloor(p,{min,max},areas){
 if(!areas||p.y<=.01)return true;
 if(max.y<.01)return false;
 const dy=p.y-.01,a=dy/(dy+max.y-.01),b=dy/(dy+Math.max(0,min.y-.01));
 const x0=p.x+(min.x-p.x)*(min.x<p.x?b:a)-.14;
 const x1=p.x+(max.x-p.x)*(max.x>p.x?b:a)+.14;
 const z0=p.z+(min.z-p.z)*(min.z<p.z?b:a)-.14;
 const z1=p.z+(max.z-p.z)*(max.z>p.z?b:a)+.14;
 for(const [left,right,north,south] of areas){
   if(x1>=left&&x0<=right&&z1>=north&&z0<=south)return true;
 }
 return false;
}
function reflected(bounds){
 const mirror=bounds.clone();
 mirror.min.y=.02-bounds.max.y;
 mirror.max.y=.02-bounds.min.y;
 return mirror;
}
function cells(o,bounds){
 if(!o.userData.cullInstances)return;
 const {min,max}=bounds;
 if(Math.max(max.x-min.x,max.y-min.y,max.z-min.z)<1.55)return;
 const parts=instanceCells(o,o.count>65?2.2:1.25,.025);
 if(parts)for(const part of parts.list)part.mirror=reflected(part.box);
 return parts;
}
export function wallVisibility(scene){
 const cuts=new Map();
 // Every sightline from the terrace to the interior floor crosses one
 // of these doorways below eye height. A single floor-sized bounding
 // box is too conservative for a view along the side of the fountain.
 const doors=[[-23.08,-16.91],[-10.04,1.24],[16.91,23.08]].map(([l,r])=>
   new T.Box3(new T.Vector3(l,-.02,-12.05),new T.Vector3(r,4.,-11.99)));
 for(const block of solids){
   if(block.kind!=='wall'||block.level)continue;
   const vertical=Math.abs(block.s)>.5,axis=vertical?'x':'z',other=vertical?'z':'x';
   const value=block[axis];
   if(value===78||value===-30||Math.abs(value)===48)continue;
   const id=axis+value;
   if(!cuts.has(id))cuts.set(id,{axis,other,value,spans:[]});
   const lo=block[other]-block.w,hi=block[other]+block.w;
   // Leave the two bridge openings visible above their original canvases.
   if(vertical&&[11,29].includes(Math.abs(value))&&lo<10.76&&hi>10.76){
     cuts.get(id).spans.push([lo,8.95],[12.56,hi]);
   }else cuts.get(id).spans.push([lo,hi]);
 }
 const layers=[...cuts.values()];
 for(const cut of layers){
   const continuous=[];
   for(const band of cut.spans.sort((a,b)=>a[0]-b[0])){
     const prev=continuous.at(-1);
     if(prev&&band[0]<=prev[1]+.00001)prev[1]=Math.max(prev[1],band[1]);
     else continuous.push(band);
   }
   cut.spans=continuous;
 }
 const batches=[],mirrors=[];
 scene.traverse(o=>{
   if(o.isReflector){
     const box=new T.Box3().setFromObject(o);
     if(!box.isEmpty())mirrors.push({o,box:box.expandByScalar(.015)});
     return;
   }
   if(!o.isMesh||!o.visible||o.material.isShaderMaterial)return;
   const bounds=new T.Box3().setFromObject(o);
   if(bounds.isEmpty())return;
   bounds.expandByScalar(.018);
   const mirror=reflected(bounds);
   const {min,max}=bounds;
   const tests=[];
   for(const {axis,other,value,spans} of layers){
     if(max.y>8.52||(min[axis]<value+.01&&max[axis]>value-.01))continue;
     tests.push({axis,other,value,spans,near:min[axis],far:max[axis],a:min[other],b:max[other]});
   }
   const {positive,negative}=partitions(bounds);
   const parts=cells(o,bounds),data=o.material.userData;
   const reflect=!(data.fine||data.botanical||o.material.transparent&&o.renderOrder===1);
   batches.push({o,tests,bounds,mirror,positive,negative,parts,reflect});
 });
 function hidden(p,t){
    const d=t.value-p[t.axis];
    if(d>0?t.near<=t.value:t.far>=t.value)return false;
    const a=d/(t.near-p[t.axis]),b=d/(t.far-p[t.axis]),eye=p[t.other];
    const l=t.a-eye,r=t.b-eye;
    const min=eye+Math.min(l*a,l*b)-.045,max=eye+Math.max(r*a,r*b)+.045;
    for(const band of t.spans)if(min>band[0]&&max<band[1])return true;
    return false;
 }
 // Three's default sphere for several tall colonnades encloses much
 // of the neighbouring gallery. Test the tighter boxes against both
 // the actual eye and its mirrored image above the paving.
 const areas=mirrors.length===1?mirrors[0].o.userData.reflectingAreas:null;
 const previous=new T.Matrix4(),matrix=new T.Matrix4(),frustum=new T.Frustum();
 return camera=>{
    const p=camera.position;
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    if(previous.equals(matrix))return;
    previous.copy(matrix);frustum.setFromProjectionMatrix(matrix);
    // The plane's original sphere covers half the building even if the
    // whole floor is behind the eye at the parapet. Skip its second pass.
    let mirrored=!mirrors.length;
    const glimpse=p.z> -12.11?glimpseOfNave(camera,frustum):doors.some(door=>{
      door.max.y=p.y+.09;
      return frustum.intersectsBox(door);
    });
    for(const {o,box} of mirrors){
      o.visible=glimpse&&frustum.intersectsBox(box);
      if(o.visible)mirrored=true;
    }
    let side=0;
    for(let i=0;i<curtains.length;i++)if(p[curtains[i][0]]>=curtains[i][2])side|=1<<i;
    for(const {o,tests,bounds,mirror,positive,negative,parts,reflect} of batches){
      let direct=frustum.intersectsBox(bounds);
      let indirect=mirrored&&reflect&&frustum.intersectsBox(mirror)&&reachesFloor(p,bounds,areas);
      o.visible=direct||indirect;
      if(!o.visible)continue;
      for(let i=0;i<tests.length;i++)if(hidden(p,tests[i])){o.visible=false;break}
      if(!o.visible)continue;
      const masks=(positive&~side)|(negative&side);
      for(let k=masks;k;k&=k-1){
        const wall=curtains[31-Math.clz32(k&-k)];
        if(direct&&masked(p,bounds.min,bounds.max,wall,false))direct=false;
        if(indirect&&masked(p,bounds.min,bounds.max,wall,true))indirect=false;
        if(!direct&&!indirect)break;
      }
      if(parts&&(direct||indirect)){
        let any=false,bounce=false,changed=false;
        for(const part of parts.list){
          const {box}=part;
          let a=direct&&frustum.intersectsBox(box);
          let b=indirect&&frustum.intersectsBox(part.mirror)&&reachesFloor(p,box,areas);
          if(a||b)for(let k=masks;k;k&=k-1){
            const wall=curtains[31-Math.clz32(k&-k)];
            if(a&&masked(p,box.min,box.max,wall,false))a=false;
            if(b&&masked(p,box.min,box.max,wall,true))b=false;
            if(!a&&!b)break;
          }
          if(part.active!==(a||b)){changed=true;part.active=a||b}
          any||=a;bounce||=b;
        }
        if(changed)parts.compact();
        direct=any;indirect=bounce;
      }
      o.visible=direct||indirect;
      // Do not draw reflection-only objects in the main view. Three's
      // looser bounding spheres would otherwise include whole colonnades.
      if(mirrors.length)o.layers.set(direct?(indirect?0:1):2);
    }
 };
}
