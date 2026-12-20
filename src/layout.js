// East is +X, south is +Z. Both the floor plan and the collision system use these dimensions.
import {bounds,wing,inside,hallOf} from './rooms.js';
import {upperRooms,stair,stairLevel,floorAt} from './upper.js';
import editions from './editions.json' with {type:'json'};
export {bounds};
export const zones = [
  {name:'天使圣殿',roman:'I',x:6.56,z:7.69,yaw:.307,pitch:.245,area:[-11,-12,22,26]},
  {name:'创世画廊',roman:'II',x:-19.4,z:4.25,yaw:Math.PI/2,pitch:.164,area:[-29,-12,18,26]},
  {name:'胜利之庭',roman:'III',x:14.97,z:11.16,yaw:-.529,pitch:.116,area:[11,-12,18,26]},
  {name:'圣餐礼堂',roman:'IV',x:0,z:17.65,yaw:Math.PI,pitch:.207,area:[-29,14,58,16]},
  {name:'天泉花园',roman:'V',x:0,z:-13.52,yaw:0,pitch:.13,area:[-29,-30,58,18]},
  ...wing.map(r=>({...r,yaw:Math.PI,pitch:.135})),...upperRooms
];
// The entrance keeps the wings in frame on tall and narrow displays, too.
export function homeView(aspect=innerWidth/innerHeight){
 const {x,z,yaw,pitch}=zones[0];
 const narrow=Math.min(1,Math.max(0,(1.36-aspect)/.84));
 return {x:x-.998*narrow,z:z+.05*narrow,yaw:yaw+(.515-yaw)*narrow,pitch:pitch+.004*narrow};
}
// Curated arrivals use the normal walk camera. Never interpret a link
// as an arbitrary coordinate, seat or movement command.
export function arrivalView(view,aspect=innerWidth/innerHeight){
 if(view==='fountain'){
   // Keep the entire arm span in frame. Turn back toward the centre
   // first, then step under the rear arcade on tall portrait screens.
   const blend=(from,to)=>Math.min(1,Math.max(0,(from-aspect)/(from-to)));
   const narrow=blend(1.63,.52),tablet=blend(1.58,1.24);
   const phone=blend(.77,.46),tall=blend(.46,.375);
   return {
     x:2.561-1.27*narrow, z:-27.162-.23*narrow-.565*phone-1.14*tall,
     yaw:3.151-.081*narrow-.045*tablet-.056*phone, pitch:.598-.018*narrow-.053*phone-.073*tall
   };
 }
 const room=upperRooms.find(r=>view===r.vault);
 if(room){
   const {x,z,yaw,pitch,level}=room;
   // On a phone the paired statues would both fall outside the frame.
   // Turn towards the harp or shield and keep the terrace at the edge.
   const portrait=(room.hall===14||room.hall===15)?Math.min(1,Math.max(0,(1.03-aspect)/.43)):0;
   return {x,z,yaw:yaw+Math.sign(x)*.401*portrait,pitch:pitch-.041*portrait,level};
 }
 if(view==='cupola')return {x:-.94,z:4,yaw:0,pitch:.845};
 return null;
}
// Room links and normal arrivals have no requested painting. Return a
// nullable exhibit here, never the boolean result of the allowlist check.
export function arrivalPainting(view,exhibits){
 if(!Object.hasOwn(editions,view))return null;
 return exhibits.find(ex=>ex.work.id===view)??null;
}
export function visitFov(aspect){
 return Math.min(78,60+Math.max(0,1.32-aspect)*23);
}
export {hallOf as roomAt};

// A bench can block the best straight-on view of a tall painting. If the
// frame would run under the HUD, look just to either side of the bench
// before moving closer. The interaction radius still bounds every candidate.
export function readingPosition(site,pt,angle,size,limit,aspect){
 const level=site.level||0;
 const canvas=size[2]<.6;
 const lens=Math.tan(visitFov(aspect)*Math.PI/360);
 const fit=canvas?Math.min(limit,Math.max(size[0]/aspect,size[1])/(1.62*lens)+.12):0;
 let nearestAxis=null;
 for(const delta of [0,-.17,.17,-.34,.34,-.51,.51,-.72,.72]){
   if(nearestAxis&&Math.abs(delta)>.34)break;
   const a=angle+delta,dx=Math.sin(a),dz=Math.cos(a);
   for(let d=limit;d>1;d-=.2){
     const x=site.x+d*dx,z=site.z+d*dz;
     if(hallOf(x,z,level)!==site.hall||!clear(x,z,.445,false,level))continue;
     const p={x,z,level};
     if(!rayIsClear(p,pt))continue;
     p.yaw=Math.atan2(x-pt.x,z-pt.z);
     p.pitch=Math.atan2(pt.y-1.67-floorAt(p),Math.hypot(x-pt.x,z-pt.z));
     if(d>=fit)return p;
     nearestAxis??=p;
     break;
   }
 }
 return nearestAxis;
}
export const solids=[];
// The route endpoint and the live cursor must agree on occlusion.
export function rayIsClear(p,to,level=p.level||0){
 const dx=to.x-p.x,dz=to.z-p.z,d=Math.hypot(dx,dz);
 if(d<.6)return true;
 const x0=Math.min(p.x,to.x),x1=Math.max(p.x,to.x),z0=Math.min(p.z,to.z),z1=Math.max(p.z,to.z);
 for(const o of solids){
   if(o.level!==-1&&o.level!==level)continue;
   if(o.x+o.pad<x0||o.x-o.pad>x1||o.z+o.pad<z0||o.z-o.pad>z1)continue;
   // Reject displays on the reverse of a panel or the other side of a partition.
   if(o.kind==='column'||o.kind==='statue'){
     const t=Math.max(0,Math.min(1,((o.x-p.x)*dx+(o.z-p.z)*dz)/(d*d)));
     const sep=Math.hypot(to.x-o.x,to.z-o.z);
     if(sep<o.r+.4)continue;
     if(Math.hypot(p.x+t*dx-o.x,p.z+t*dz-o.z)<o.r*.77)return false;
   }
   if(o.kind!=='wall'&&o.kind!=='gallery'&&o.kind!=='panel')continue;
   const lx=(p.x-o.x)*o.c-(p.z-o.z)*o.s,lz=(p.x-o.x)*o.s+(p.z-o.z)*o.c;
   let near=0,far=1-.12/d;
   for(const [v,u,k] of [[lx,dx*o.c-dz*o.s,o.w],[lz,dz*o.c+dx*o.s,o.d-.06]]){
     if(Math.abs(u)<.00001){if(Math.abs(v)>k)near=2;continue}
     const l=(-k-v)/u,h=(k-v)/u;
     near=Math.max(near,Math.min(l,h));far=Math.min(far,Math.max(l,h));
   }
   if(near<=far)return false;
 }
 return true;
}

export function block(x,z,w,d,rot=0,kind='wall',level=0){
 solids.push({x,z,w:w/2,d:d/2,rot,level,c:Math.cos(rot),s:Math.sin(rot),kind,pad:Math.hypot(w,d)/2+1});
}
export function post(x,z,r,kind='column',level=0){solids.push({x,z,r,level,kind,pad:r+1})}
// Bucket the static floor plan once. Both foot collision and the
// many short clearance tests during route previews use the same lists.
const pitch=4,key=(i,j)=>i+64*j,cell=x=>Math.floor(x/pitch);
let local=null,tail,count=-1;
function indexSolids(){
 local=new Map();valid=null;source=-1;
 count=solids.length;tail=solids.at(-1);
 for(const o of solids){
   const w=(o.r||Math.abs(o.c)*o.w+Math.abs(o.s)*o.d)+1;
   const d=(o.r||Math.abs(o.c)*o.d+Math.abs(o.s)*o.w)+1;
   for(let x=cell(o.x-w);x<=cell(o.x+w);x++)for(let z=cell(o.z-d);z<=cell(o.z+d);z++){
     const k=key(x,z);let os=local.get(k);
     if(!os)local.set(k,os=[]);os.push(o);
   }
 }
}
const empty=[];
function around(x,z){
 if(count!==solids.length||tail!==solids[solids.length-1])indexSolids();
 return local.get(key(cell(x),cell(z)))||empty;
}
export const radius=.315,seatHeight=.5665;
function push(p,o,dr,dry){
 if(o.level!==-1&&(p.level||0)!==(o.level||0))return false;
 const X=p.x-o.x,Z=p.z-o.z;
 if(Math.abs(X)>o.pad||Math.abs(Z)>o.pad)return false;
 if(o.r){
   const d=Math.hypot(X,Z);
   if(d>=o.r+dr)return false;
   if(!dry){
     const f=(o.r+dr-d)/(d||1);p.x+=d?X*f:o.r+dr;p.z+=Z*f;
   }
   return true;
 }
 const x=o.c*X-o.s*Z,z=o.s*X+o.c*Z;
 const dx=x-Math.max(-o.w,Math.min(o.w,x)),dz=z-Math.max(-o.d,Math.min(o.d,z));
 const l2=dx*dx+dz*dz;
 if(l2>=dr*dr)return false;
 if(!dry){
   let ax,az;
   if(l2===0){
     if(o.w-Math.abs(x)<o.d-Math.abs(z)){ax=(x<0?-1:1)*(o.w+dr)-x;az=0;}
     else {ax=0;az=(z<0?-1:1)*(o.d+dr)-z;}
   }else{
     const k=dr/Math.sqrt(l2)-1;ax=dx*k;az=dz*k;
   }
   p.x+=o.c*ax+o.s*az;p.z+=-o.s*ax+o.c*az;
 }
 return true;
}
export function clear(x,z,dr=radius+.04,aboveBench=false,level=0){
 if(!inside(x,z,dr,level))return false;
 const p={x,z,level},set=dr<=1?around(x,z):solids;
 for(let i=0;i<set.length;i++){
   if(aboveBench){
     const o=set[i];
     if(o.kind==='bench')continue;
     // A lens can extend above the low outer coping of the pool, while
     // still staying outside the rising water and central pedestal.
     if(o.kind==='pool'&&Math.hypot(x-o.x,z-o.z)>2.22+dr)continue;
     if(o.kind==='statue'&&o.r>3.6&&Math.hypot(x-o.x,z-o.z)>2.59+dr)continue;
   }
   if(push(p,set[i],dr,true))return false;
 }
 return true;
}
// The cushion top is load-bearing. Perimeter rails, pedestals, shrubs and
// the pool remain solid at every jump height.
export function support(p,feet){
 if(feet<seatHeight-.0001)return 0;
 for(const o of around(p.x,p.z))if(o.kind==='bench'&&push(p,o,radius-.0001,true))return seatHeight;
 return 0;
}
export function walk(p,dx,dz,feet=0){
 const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.12));
 for(let step=0;step<n;step++){
   const oldX=p.x,oldZ=p.z,level=p.level||0;
   p.x+=dx/n;p.z+=dz/n;
   const next=stairLevel(p.x,p.z,level);
   if(next!==level)p.level=next;
   for(let i=0;i<3;i++){
     let contact=false;
     for(const o of around(p.x,p.z)){
       if(o.kind==='bench'&&feet>=seatHeight-.0001)continue;
       if(push(p,o,radius,false))contact=true;
     }
     if(!contact)break;
   }
   // Constrain movement to the curved balustrade. Preserve tangent
   // motion when the visitor runs against the outside of the stair.
   if(Math.abs(p.x)>stair.x&&p.z>=14&&p.z<30&&oldZ<30){
     const x=Math.abs(p.x)-stair.x,z=p.z-stair.z,d=Math.hypot(x,z);
     const r=Math.max(stair.inner+radius,Math.min(stair.outer-radius,d));
     if(d>0&&r!==d){
       p.x=Math.sign(p.x)*(stair.x+x*r/d);p.z=stair.z+z*r/d;
     }
   }
   if(!next){
     const edge=p.z<30+radius&&(p.z<25||p.z>30-radius)?29:bounds.right;
     // Approach the old outer walls exactly, without frame-dependent gaps.
     if(oldZ>=30+radius&&Math.abs(p.x)>29-radius){
       p.z=Math.max(30+radius,p.z);
       p.x=Math.max(bounds.left+radius,Math.min(bounds.right-radius,p.x));
     }
     else if(Math.abs(oldX)<=29-radius||p.z<14)p.x=Math.max(-edge+radius,Math.min(edge-radius,p.x));
     p.z=Math.max(bounds.top+radius,Math.min(bounds.bottom-radius,p.z));
   }
   if(!inside(p.x,p.z,radius-1e-6,next)){
     if(next!==level)p.level=level;
     if(inside(p.x,oldZ,radius-1e-6,level))p.z=oldZ;
     else if(inside(oldX,p.z,radius-1e-6,level))p.x=oldX;
     else {p.x=oldX;p.z=oldZ}
   }
 }
}
function ray(a,b){
 const level=a.level||0;
 if(level!==(b.level||0))return false;
 const d=Math.hypot(b.x-a.x,b.z-a.z),n=Math.ceil(d/.13);
 for(let i=1;i<n;i++)if(!clear(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,radius+.025,false,level))return false;
 return true;
}
const tile=.4,W=Math.round((bounds.right-bounds.left)/tile)+1,H=Math.round((bounds.bottom-bounds.top)/tile)+1;
const plane=W*H,rows=2*plane;
const point=i=>({x:(i%W)*tile+bounds.left,z:Math.floor(i%plane/W)*tile+bounds.top,level:+(i>=plane)});
const index=p=>Math.round((p.x-bounds.left)/tile)+W*Math.round((p.z-bounds.top)/tile)+(p.level?plane:0);
let valid,source=-1;
const parents=new Int32Array(rows),list=new Int32Array(rows);
const steps=[1,-1,W,-W,-W-1,-W+1,W-1,W+1];
function grid(){
 valid=Uint8Array.from({length:rows},(_,i)=>{const p=point(i);return clear(p.x,p.z,radius+.08,false,p.level)?1:0});
}
function nearest(p){
 const base=index(p);
 if(valid[base])return base;
 for(let k=1;k<=9;k++){
   let best,dist=Infinity;
   for(let v=-k;v<=k;v++)for(let u=-k;u<=k;u++){
    const j=base+v*W+u;if(!valid[j])continue;
    const q=point(j),d=Math.hypot(q.x-p.x,q.z-p.z);if(d<dist){best=j;dist=d}
   }
   if(best!==undefined)return best;
 }
 return -1;
}
// A shortest path grazes the inside railing. Use the middle tread for
// through journeys, keeping partial journeys and manual movement intact.
function staircaseWalk(out){
 for(let i=1;i<out.length;i++){
   if((out[i-1].level||0)===(out[i].level||0))continue;
   const side=Math.sign(out[i].x);
   const onBend=p=>p.x*side>stair.x&&p.z>=14&&p.z<30;
   let l=i-1,r=i;
   while(l>=0&&onBend(out[l]))l--;
   while(r<out.length&&onBend(out[r]))r++;
   if(l<0||r>=out.length)continue;
   const radius=(stair.outer+stair.inner)*.5,count=stair.steps/2;
   const arc=Array.from({length:count+1},(_,k)=>{
     const a=(out[l].level?count-k:k)*Math.PI/count;
     const x=side*(stair.x+Math.sin(a)*radius),z=stair.z+Math.cos(a)*radius;
     return {x,z,level:+(z<stair.z)};
   });
   if(!ray(out[l],arc[0])||!ray(arc.at(-1),out[r]))continue;
   out.splice(l+1,r-l-1,...arc);
   i=l+arc.length;
 }
 return out.slice(1);
}
// A breadth-first pass on the walkable grid, followed by visibility shortcuts.
// No corner cutting or straight-line teleportation through partitions.
export function route(start,end){
 if(!inside(end.x,end.z,0,end.level))return [];
 if(clear(end.x,end.z,radius+.04,false,end.level)&&ray(start,end))return [end];
 if(!valid)grid();
 const a=nearest(start),b=nearest(end);if(a<0||b<0)return [];
 if(source!==a){
   source=a;parents.fill(-1);
   let first=0,last=1;list[0]=a;parents[a]=a;
   while(first<last){
     const k=list[first++];
     // Only connect the two grids at the middle tread, never through a floor.
     const row=Math.floor((k%plane)/W),col=k%W;
     const seam=Math.abs(col*tile+bounds.left)>stair.x+stair.inner&&
       row===Math.round((stair.z-bounds.top)/tile)-(k>=plane?1:0);
     for(const d of steps){
       const offset=seam&&(k<plane?d<=-W+1:d>=W-1)?(k<plane?plane:-plane):0;
       const j=k+d+offset;
       if(!valid[j]||parents[j]!==-1)continue;
       if(Math.abs(d)>1&&Math.abs(d)!==W){
         const dz=d<0?-W:W;if(!valid[k+dz+offset]||!valid[j-dz-offset])continue;
       }
       parents[j]=k;list[last++]=j;
     }
   }
 }
 if(parents[b]===-1)return [];
 const reverse=[];for(let j=b;j!==a;j=parents[j])reverse.push(point(j));
 const trail=[start,point(a),...reverse.reverse()];
 if(clear(end.x,end.z,radius+.04,false,end.level)&&ray(trail.at(-1),end))trail.push(end);
 const out=[];
 for(let i=0;i<trail.length-1;){
  let next=trail.length-1;
  while(next>i+1&&!ray(trail[i],trail[next]))next--;
  out.push(trail[next]);i=next;
 }
 return (start.level||0)===(end.level||0)?out:staircaseWalk([start,...out]);
}
