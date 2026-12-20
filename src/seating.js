import {floorAt} from './upper.js';
import {benches,seats} from './rooms.js';
import {clear,roomAt} from './layout.js';

const sq=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
const slotAt=(bench,point)=>bench.slots.reduce((a,b)=>sq(a,point)<=sq(b,point)?a:b);
export function freeSeat(preferred,taken){
 if(!taken?.has(preferred.id))return preferred;
 const open=preferred.bench.slots.filter(s=>!taken.has(s.id));
 return open.length?open.reduce((a,b)=>sq(a,preferred)<sq(b,preferred)?a:b):null;
}
// A bench may be approached from either long edge. Keep the standing
// position on the visitor's own side and off the cushion's collider.
export function beside(seat,from){
 const {c,s}=seat.bench;
 const sign=s*(from.x-seat.x)+c*(from.z-seat.z)>0?1:-1;
 for(const side of [sign,-sign]){
   for(const dx of [0,.36,-.36,.81,-.81]){
     const x=seat.x+s*side*.978+c*dx,z=seat.z+c*side*.978-s*dx;
     if(clear(x,z,.415,false,seat.level))return {x,z,level:seat.level};
   }
 }
 return null;
}
export function nearestSeat(pos){
 let best=null,limit=1.86**2;
 const here=roomAt(pos.x,pos.z,pos.level);
 for(const b of benches){
   if(Math.abs(b.x-pos.x)>3.65||Math.abs(b.z-pos.z)>3.65||here!==roomAt(b.x,b.z,b.level))continue;
   const seat=slotAt(b,pos),d=sq(seat,pos);
   if(d<limit){limit=d;best=seat}
 }
 return best;
}
// Test the entire cushion, including its rounded front lip. No invisible
// target above the bench can intercept a click on a painting behind it.
export function pickSeat(ray,pos,limit){
 const {origin:o,direction:v}=ray;
 let chosen=null,distance=Math.min(18,limit);
 const here=roomAt(pos.x,pos.z,pos.level);
 if(v.y>=0)return null;
 for(const b of benches){
    const {x,z,c,s,length}=b;
    if(roomAt(x,z,b.level)!==here||Math.abs(x-o.x)>distance+2||Math.abs(z-o.z)>distance+2)continue;
    const h=floorAt(b);
    let near=(h+.58-o.y)/v.y,far=Math.min(distance,(h+.302-o.y)/v.y);
    if(near>=far)continue;
    const dx=o.x-x,dz=o.z-z;
    const slab=(u,d,w)=>{
      if(Math.abs(d)<.000001){if(Math.abs(u)>w)near=Infinity;return}
      const start=(-w-u)/d,end=(w-u)/d;
      near=Math.max(near,Math.min(start,end));far=Math.min(far,Math.max(start,end));
    };
    slab(dx*c-dz*s,v.x*c-v.z*s,length*.5);
    slab(dx*s+dz*c,v.x*s+v.z*c,.405);
    if(near>far)continue;
    chosen=slotAt(b,{x:o.x+near*v.x,z:o.z+near*v.z});distance=near;
 }
 return chosen?{seat:chosen,distance}:null;
}

export const seatedEye=1.18;
export function sitView(seat,exhibits){
 const {x,z,yaw,work}=seat;
 const focus=work&&exhibits.find(e=>e.work.id===work)?.pt;
 if(!focus)return {yaw,pitch:-.106};
 const dx=x-focus.x,dz=z-focus.z;
 return {yaw:Math.atan2(dx,dz),pitch:Math.atan2(focus.y-floorAt(seat)-seatedEye,Math.hypot(dx,dz))};
}
export function standPosition(pos,dx,dz){
 const seat=seats[pos.seat-1];
 if(!seat)return null;
 return beside(seat,{x:seat.x+dx,z:seat.z+dz});
}
