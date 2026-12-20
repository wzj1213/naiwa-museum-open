import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {halls,works} from '../src/collection.js';
import {wing,additions,hallCount,hallOf,benches,seats,seatAt,inside} from '../src/rooms.js';
import {BY_KEY,SITES,STRIDE,SEATED,SEAT_BITS,STATUS_TOTAL,POSE,WAVE,VERSION,BUSY,canPray,withinReach,reachRadius,readingRanges,defaultReading,prayerRanges,defaultPrayer,maxPrayer,packPose,peerState} from '../src/protocol.js';
import {beside,nearestSeat,freeSeat,pickSeat,sitView,seatedEye} from '../src/seating.js';
import {Ensemble} from '../server/ensemble.mjs';

import {floorAt} from '../src/upper.js';
import {OFFSET} from '../src/protocol.js';

test('the 124 paintings each have their own original, title, attribution and exhibit',()=>{
 const art=new URL('../art/',import.meta.url),files=readdirSync(art);
 const credits=JSON.parse(readFileSync(new URL('../src/credits.json',import.meta.url)));
 const paintings=works.filter(w=>w.kind==='绘画');
 assert.equal(paintings.length,124);
 assert.equal(works.length,144);
 assert.equal(new Set(works.map(w=>w.title)).size,works.length);
 assert.equal(SITES.length,works.length);
 assert.equal(BY_KEY.size,SITES.length);
 assert.ok(BY_KEY.size<WAVE);
 const originals=new Set();
 for(const {id,hall,note,parallel=[],addition} of paintings){
   assert.ok(note.length>12,id);
   assert.equal(BY_KEY.get(id).hall,hall);
   for(const key of [id,...parallel]){
      const file=files.find(name=>name.split('.')[0]===key);
      assert.ok(file,key);
      assert.match(credits[key].url,/^https:\/\//);
      const hash=createHash('sha256').update(readFileSync(new URL(file,art))).digest('hex');
      assert.ok(!originals.has(hash),key);originals.add(hash);
   }
   if(addition){
     const thumb=readFileSync(new URL('../assets/arrival/'+id+'.webp',import.meta.url));
     assert.equal(thumb.toString('ascii',8,12),'WEBP');
   }
 }
});
test('the upper galleries, eight salons and all physical hangings agree with the map and prayer codes',()=>{
 assert.equal(hallCount,18);assert.equal(halls.length,hallCount);
 assert.equal(wing.length,8);assert.equal(additions.length,83);
 assert.equal(additions.filter(w=>w.hall>=5).length,75);
 assert.equal(BY_KEY.get('ascension').code,25);
 for(const {x,z,hall,focus,roman} of wing){
   assert.equal(hallOf(x,z),hall);assert.equal(halls[hall].roman,roman);
   const site=BY_KEY.get(focus);
   assert.equal(site.hall,hall);assert.equal(canPray({x,z,yaw:Math.atan2(x-site.x,z-site.z)},site.code),false);
   assert.ok(halls[hall].works.length>=8);
 }
 for(const site of SITES){
   assert.equal(hallOf(site.x,site.z,site.level),site.hall,site.key);
   // Plinths at the centre of each spiral stand outside the walkable annulus.
   if(!['seraph','atlas'].includes(site.key))assert.ok(inside(site.x,site.z,0,site.level),site.key);
   // Every work has at least one valid approach without entering the base.
   assert.ok([0,1,2,3].some(k=>{
     const yaw=k*Math.PI/2,d=['angel','ascension','seraph','atlas'].includes(site.key)?4.32:2.55;
     return canPray({x:site.x+Math.sin(yaw)*d,z:site.z+Math.cos(yaw)*d,yaw,level:site.level},site.code);
   }),site.key);
 }
 assert.ok(!inside(-36,14));assert.ok(!inside(48.1,48));
 assert.ok(inside(36,77.6));assert.ok(!inside(48,78,.31));
});
test('distant gallery clicks cannot read a painting or a statue across the room',()=>{
 const art=BY_KEY.get('creation'),stars=BY_KEY.get('starry'),angel=BY_KEY.get('angel');
 assert.equal(withinReach(art,art.x+8.5,art.z,art),false);
 assert.equal(withinReach(stars,stars.x-11.5,stars.z,stars),false);
 assert.equal(withinReach(angel,angel.x,angel.z+12.8),false);
 for(const site of SITES){
   const limit=reachRadius(site);
   const normal=[0,Math.PI/2,Math.PI,-Math.PI/2].find(a=>
     hallOf(site.x+Math.sin(a)*(limit+.05),site.z+Math.cos(a)*(limit+.05),site.level)===site.hall);
   assert.ok(Number.isFinite(normal),site.key);
   for(const delta of [-.02,.02]){
     const x=site.x+Math.sin(normal)*(limit+delta),z=site.z+Math.cos(normal)*(limit+delta);
     assert.equal(withinReach(site,x,z,site,undefined,site.level),delta<0,site.key);
   }
 }
});
test('a nearby plaque is readable at the side of a wide canvas without extending prayer range',()=>{
 const site=BY_KEY.get('creation');
 const plaque={x:site.x+.11,y:1.04,z:site.z-3};
 for(const range of readingRanges){
   const x=plaque.x+range.picture-.28,z=plaque.z;
   assert.equal(withinReach(site,x,z,plaque,range),true);
   assert.equal(withinReach(site,x,z,null,range),false);
   assert.equal(withinReach(site,x+1,z,plaque,range),false);
   const pose={x,z,yaw:Math.atan2(x-site.x,z-site.z)};
   assert.equal(canPray(pose,site.code,pose.yaw,0),false);
   assert.equal(canPray(pose,site.code),Math.hypot(x-site.x,z-site.z)<=4.8);
 }
 // Opposite faces of the same partition are separate halls.
 const back=BY_KEY.get('apparition');
 assert.equal(withinReach(back,back.x,-12.4,back),false);
 const angel=BY_KEY.get('angel');
 const wing={x:angel.x+3.8,z:angel.z};
 assert.equal(withinReach(angel,angel.x+7.5,angel.z,wing),false);
});
test('label settings leave the selected prayer distance unchanged',()=>{
 const creation=BY_KEY.get('creation'),angel=BY_KEY.get('angel');
 assert.equal(readingRanges[defaultReading].picture,5.5);
 assert.equal(readingRanges[defaultReading].sculpture,3.5);
 assert.equal(withinReach(creation,creation.x+5.15,creation.z),true);
 assert.equal(withinReach(angel,angel.x,angel.z+6.7),true);
 assert.equal(canPray({x:creation.x+5.15,z:creation.z,yaw:Math.PI/2},creation.code),false);
 assert.equal(canPray({x:angel.x,z:angel.z+6.7,yaw:0},angel.code),false);
 for(const [i,range] of readingRanges.entries()){
    const previous=readingRanges[i-1];
    if(previous)assert.ok(range.picture>previous.picture&&range.sculpture>previous.sculpture);
    for(const [s,base] of [[creation,0],[angel,3.674]]){
       const at=d=>s===angel?{x:s.x,z:s.z+base+d,yaw:0}:{x:s.x+d,z:s.z,yaw:Math.PI/2};
       const read=d=>{const{x,z}=at(d);return withinReach(s,x,z,s,range)};
       const reach=base?range.sculpture:range.picture;
       assert.equal(read(reach-.01),true);
       assert.equal(read(reach+.01),false);
       assert.equal(read(8.5),false);
       const prayer=base?2.9:4.8;
       assert.equal(canPray(at(prayer-.02),s.code),true);
       assert.equal(canPray(at(prayer+.02),s.code),false);
    }
 }
});
test('each prayer preset measures from the plinth and leaves the label distance unchanged',()=>{
 const picture=BY_KEY.get('creation'),statue=BY_KEY.get('angel');
 assert.equal(defaultPrayer,2);
 assert.deepEqual(prayerRanges.map(r=>[r.picture,r.sculpture]),[[3.2,1.77],[4,2.4],[4.8,2.9],[5.5,3.5],[6.3,4]]);
 for(const [i,range] of prayerRanges.entries()){
   for(const delta of [-.02,.02]){
     const a={x:picture.x+range.picture+delta,z:picture.z,yaw:Math.PI/2};
     const b={x:statue.x,z:statue.z+3.674+range.sculpture+delta,yaw:0};
     for(const [site,pose] of [[picture,a],[statue,b]]){
       assert.equal(canPray(pose,site.code,pose.yaw,i),delta<0);
       assert.equal(canPray(pose,site.code,pose.yaw+Math.PI,i),false);
       assert.equal(canPray(pose,site.code,pose.yaw,maxPrayer+1),false);
     }
     assert.equal(withinReach(picture,a.x,a.z,picture),range.picture+delta<=5.5);
     assert.equal(withinReach(statue,b.x,b.z,statue),range.sculpture+delta<=3.5);
   }
 }
});
const sit=s=>({x:s.x,z:s.z,level:s.level,seat:s.id,yaw:s.yaw,pitch:.09});
test('all three cushion zones per bench have a unique position, view and pose round trip',()=>{
 assert.equal(benches.length,40);assert.equal(seats.length,120);
 for(const s of seats){
   assert.equal(seatAt(s.x,s.z,s.level),s);
   const {x,z,work,bench:{c,s:sin}}=s;
   assert.equal(s.bench.slots.length,3);
   const start={level:s.level,x:x+sin*1.27,z:z+c*1.27};
   assert.equal(nearestSeat(start),s);
   assert.ok(beside(s,start));
   const ray={origin:{...start,y:floorAt(s)+1.67},direction:{x:-sin*1.27,z:-c*1.27,y:-1.11}};
   assert.equal(pickSeat(ray,start,3)?.seat,s);
   const art=BY_KEY.get(work);
   const view=sitView(s,art?[{work:{id:work},pt:{...art,y:floorAt(art)+3}}]:[]);
   if(art){
     const near=work==='apparition'||work==='ascension';
     const prayer=s.level?Math.hypot(s.x-art.x,s.z-art.z)<=reachRadius(art,prayerRanges[defaultPrayer]):near;
     const readable=s.level?Math.hypot(s.x-art.x,s.z-art.z)<=reachRadius(art):near;
     assert.equal(canPray({...s,yaw:view.yaw},art.code),prayer);
     assert.equal(withinReach(art,s.x,s.z,art,undefined,s.level),readable,'bench facing '+work);
     assert.ok(Math.abs(view.pitch-Math.atan2(3-seatedEye,Math.hypot(x-art.x,z-art.z)))<1e-6);
   }else assert.ok(view.pitch<0);
   const pose=new Uint8Array(packPose(sit(s),art?.code||WAVE));
   assert.equal(pose.length,POSE);assert.equal(pose[7],SEATED);
   const frame=new Uint8Array(STRIDE);
   frame.set(pose.subarray(0,7),2);new DataView(frame.buffer).setInt16(4,Math.round(s.z*100)+OFFSET,true);frame[10]=pose[7];
   const peer=peerState(new DataView(frame.buffer),0);
   assert.equal(peer.seat,s.id);assert.equal(peer.friend,true);assert.equal(peer.action,art?.code||WAVE);
   assert.equal(peer.lift,0);assert.equal(peer.crouch,0);
   assert.notEqual(new Uint8Array(packPose({...sit(s),seat:0,lift:1.267,crouched:true}))[7],SEATED);
 }
});
test('seat ownership is atomic. Rejected requests do not lose the old seat, and release is idempotent',()=>{
 const world=new Ensemble();
 function add(){
   const socket={frames:[],readyState:1,bufferedAmount:0,send(data){this.frames.push(data)}};
   return world.join(socket,{v:VERSION,party:''});
 }
 const send=(p,o,a)=>world.receive(p,Buffer.from(packPose(o,a)));
 const visitors=seats.map(s=>{const p=add();assert.ok(send(p,sit(s)));return p});
 const guest=add(),last=seats.at(-1);
 assert.equal(world.occupied.size,120);
 const full=world.status();assert.equal(full.length,SEAT_BITS+15);
 assert.equal(full.readUInt32LE(STATUS_TOTAL),0);assert.ok(full.subarray(SEAT_BITS).every(b=>b===255));
 assert.ok(send(guest,sit(last)));assert.equal(guest.seat,0);
 assert.deepEqual([...guest.socket.frames.at(-1)],[BUSY,last.id]);
 assert.ok(send(visitors[0],sit(last)));assert.equal(visitors[0].seat,1);
 assert.equal(freeSeat(last,new Set(world.occupied.keys())),null);
 world.leave(visitors.at(-1));assert.equal(freeSeat(last,new Set(world.occupied.keys())),last);
 assert.ok(send(guest,sit(last),BY_KEY.get('angel').code));
 assert.equal(guest.seat,last.id);assert.equal(world.total,0);
 assert.ok(send(guest,sit(seats[4]),2));assert.equal(guest.seat,last.id);
 assert.equal(world.total,0,'a denied seat cannot initiate a prayer');
 world.leave(visitors.at(-1));assert.equal(world.occupied.get(last.id),guest.id);
 assert.ok(send(guest,{...sit(last),seat:0,z:last.z-1}));
 assert.equal(world.status().at(-1),127);
 assert.equal(send(guest,{...sit(last),x:last.x+.02}),false);
 for(const p of [...visitors,guest])world.leave(p);
 assert.equal(world.occupied.size,0);
});


test('bench neighbours survive a crowded spatial cell even on the reduced client',()=>{
 const world=new Ensemble();
 const join=(point,lite=false,party='')=>{
   const ws={send(){},readyState:1,bufferedAmount:0};
   const visitor=world.join(ws,{party,lite,v:VERSION});
   assert.ok(world.receive(visitor,Buffer.from(packPose(point))));
   return visitor;
 };
 const [left,middle,right]=benches[0].slots;
 const visitor=join(sit(middle),true,'ABCD2345');
 for(let i=0;i<510;i++)join({x:middle.x+1.3,z:middle.z+.007*i,yaw:0,pitch:0});
 const guests=[join(sit(left)),join(sit(right),false,'ABCD2345')];
 for(let i=0;i<6;i++)join({x:6,z:5,yaw:0,pitch:0},false,'ABCD2345');
 world.rank(visitor,Date.now());
 assert.equal(visitor.roster.length,8);
 assert.equal(new Set(visitor.roster).size,8);
 for(const q of guests)assert.ok(visitor.roster.includes(q));
});
