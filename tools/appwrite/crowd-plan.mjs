// Fixed 50 pairs of partners, mirrored across two floors when requested.
// Both load generators move the same visitors along the same paths.
import assert from 'node:assert/strict';
import {hallAt} from '../../src/appwrite/nearby.js';

export function crowdPlan(twoFloors){
 const sizes=twoFloors?[30,20,30,20]:[30,30,20,20];
 const centres=[[-.94,-2.49],[-20,1],[20,1],[0,22]];
 const rooms=sizes.flatMap((size,h)=>Array(size).fill(h));
 const hall=i=>twoFloors&&rooms[i]>=2?rooms[i]+12:rooms[i];
 const party=i=>'FGHJ'+'ABCDE'[Math.floor(i%50/10)]+'K'+'A'+'ABCDEFGHJK'[i%10];
 function move(i,p,elapsed){
   const [x,z]=centres[rooms[i]],r=Math.min(rooms[i]===3?7.6:8.3,4.7+(i%11)*.36);
   const a=i*2.399963+elapsed*.00396/r;
   p.x=x+r*Math.cos(a);p.z=z+r*Math.sin(a);p.yaw=-a+Math.PI;
   if(hall(i)>=14){
     p.x=(hall(i)===14?-38.5:38.5)+1.22*Math.cos(a);
     p.z=1+8.56*Math.sin(a);p.level=1;
   }
   assert.equal(hallAt(p),hall(i));
 }
 return {n:rooms.length,hall,party,move,headcount:i=>sizes[rooms[i]]};
}
