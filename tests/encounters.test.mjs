import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DAY_MS,museumHour,sharedClock,TIME_RATE,countdown} from '../src/hours.js';
import {SITES,LAUGH,WAVE,SIGN,REPLY_MS,hallCount} from '../src/protocol.js';
import {album,atFountain,closeBy,encounterRules,encounters,hallKey,poolside,stamps} from '../src/encounters.js';
import {neighbours,stagePhoto} from '../src/group-shot.js';
import {zones,clear,route} from '../src/layout.js';

const day=1800000000000;
const viewer={x:-.94,z:6.5,yaw:0,pitch:.12};
const onHour=h=>museumHour(day+h*DAY_MS/24);

test('one twelve-minute exhibition day has gradual sunrise, sunset and four distinct bells',()=>{
 assert.equal(DAY_MS,720000);
 assert.equal(day%DAY_MS,0);
 assert.deepEqual([0,6,12,18].map(h=>onHour(h).bell),['子夜钟','晨钟','正午钟','晚钟']);
 assert.deepEqual([0,6,12,18].map(h=>onHour(h).next),['晨钟','正午钟','晚钟','子夜钟']);
 assert.equal(museumHour(day-1).label,'23:59');
 assert.equal(museumHour(day-1).remaining,1);
 assert.equal(onHour(0).label,'00:00');
 assert.equal(onHour(0).remaining,180);
 assert.equal(onHour(24).cycle,onHour(0).cycle+1);
 assert.equal(onHour(19.999).nocturne,false);assert.equal(onHour(20).nocturne,true);
 assert.equal(onHour(4.999).nocturne,true);assert.equal(onHour(5).nocturne,false);
 assert.equal(onHour(6).night,.5);assert.equal(onHour(18.5).night,.5);
 let prev=1;
 for(let i=0;i<=DAY_MS;i+=250){
   const {night,hour}=museumHour(day+i);
   assert.ok(night>=0&&night<=1&&Math.abs(prev-night)<.005);
   assert.ok(hour<=12?night<=prev:night>=prev);
   prev=night;
 }
});

test('the watch separates gallery hours from real seconds to sunrise, nightfall and bells',()=>{
 assert.equal(TIME_RATE,120);
 assert.equal(museumHour(day+1000).label,'00:02');
 for(const [h,changeAt,changeIn,chimeAt,remaining] of [
   [0,'05:00',150,'06:00',180],[5,'20:00',450,'06:00',30],
   [9.5,'20:00',315,'12:00',75],[18,'20:00',60,'00:00',180],
   [20,'05:00',270,'00:00',120],[23.5,'05:00',165,'00:00',15],
   [24,'05:00',150,'06:00',180]
 ]){
   const info=onHour(h);
   assert.deepEqual([info.changeAt,info.changeIn,info.chimeAt,info.remaining],[changeAt,changeIn,chimeAt,remaining]);
 }
 for(const h of [5,20,29]){
   const before=museumHour(day+h*DAY_MS/24-1);
   assert.equal(before.changeIn,1);
   assert.equal(before.changeAt,onHour(h).label);
   assert.notEqual(before.nocturne,onHour(h).nocturne);
 }
 assert.equal(countdown(450),'7 分 30 秒');
 assert.equal(countdown(1),'0 分 01 秒');
 const clock=sharedClock(()=>day+321000,()=>0);
 assert.ok(clock.sync(day+20*30000-2000));
 assert.equal(clock.sample().changeIn,2);
 assert.ok(clock.sync(day+20*30000));
 assert.equal(clock.sample().changeIn,270);
});

test('a long absence or a clock correction never replays missed bells',()=>{
 let local=day-450,t=0;
 const clock=sharedClock(()=>local,()=>t);
 assert.equal(clock.sample().ring,false);
 local+=500;assert.equal(clock.sample().ring,true);
 assert.equal(clock.sample().ring,false);
 local+=180000;assert.equal(clock.sample().ring,false);
 for(const bad of [Infinity,0,2e14,NaN,'bad',null])assert.equal(clock.sync(bad),false);
 assert.equal(clock.sync(day+359000),true);
 local+=3642188;
 assert.equal(clock.sample().label,'11:58');
 t+=500;assert.equal(clock.sync(day+359522),false);
 t+=500;assert.equal(clock.sample().ring,true);
 assert.equal(clock.sample().ring,false);
 t+=500;assert.equal(clock.sync(day+570000),true);
 assert.equal(clock.sample().ring,false);
 assert.equal(clock.sample().label,'19:00');
});

for(const [kind,action,seconds] of [['laugh',LAUGH,5],['wave',WAVE,8]]){
 test(kind+' requires three distinct visitors, rejects replay and discards stale or cross-hall gestures',()=>{
   const r=encounters(viewer);
   const add=(id,at,when=at,p=viewer)=>r.observe(id,action,p,at,when);
   assert.equal(add(1,0).needed,2);
   assert.equal(add(1,0),undefined);
   assert.equal(add(1,1).needed,2);
   assert.equal(add(2,2).needed,1);
   assert.equal(add(3,2,2,{x:-11.01,z:6.5}),undefined);
   assert.equal(add(3,2,2,{x:9.07,z:6.5}),undefined);
   assert.equal(add(3,2,2,{x:-.94,z:14.01}),undefined);
   assert.equal(add(3,2,3+seconds),undefined);
   assert.equal(add(3,4,3),undefined);assert.equal(add(3,NaN,3),undefined);
   assert.equal(r.observe(3,SIGN,viewer,3,3),undefined);
   assert.equal(r.observe(3,1,viewer,3,3),undefined);
   r.forget(2);
   assert.equal(add(3,3).needed,1);
   assert.equal(add(4,1+seconds+.1).needed,1);
   const result=add(5,1+seconds+.05,1+seconds+.2);
   assert.equal(result.ready,true);
   assert.deepEqual(result.actors.map(p=>p.id),[3,5,4]);
   assert.equal(add(6,seconds+2),undefined);
   assert.equal(add(6,seconds+2+encounterRules[kind].cool).needed,2);
   r.reset();
   assert.equal(add(1,0).needed,2);
   assert.equal(add(2,seconds/2).needed,1);
   assert.equal(add(3,seconds).ready,true);
 });
}
test('prayer uses the existing four-second count at that particular work and only near its hall',()=>{
 assert.equal(encounterRules.miracle.window*1000,REPLY_MS);
 const r=encounters(viewer);
 for(const n of [undefined,4,5.5,NaN,-1,'5'])assert.equal(r.miracle(1,n,1),undefined);
 assert.equal(r.miracle(25,10,1),undefined);
 assert.equal(r.miracle(31,5,1),undefined);
 assert.equal(r.miracle(1,5,2),SITES[0]);
 assert.equal(r.miracle(1,6,3),undefined);
 assert.equal(r.miracle(1,5,16),SITES[0]);
 assert.equal(r.miracle(5,5,16),SITES[4]);
 for(const site of SITES)assert.equal(encounters(site).miracle(site.code,5,1),site);
});

test('the poolside clue has a reachable arrival in the night interaction cone from every hall',()=>{
 assert.equal(atFountain(poolside,true),true);
 assert.equal(atFountain(poolside,false),false);
 assert.equal(atFountain({...poolside,yaw:Math.PI},true),false);
 assert.equal(atFountain({...poolside,z:-13.9},true),false);
 assert.equal(atFountain({...poolside,x:12},true),false);
 assert.ok(clear(poolside.x,poolside.z));
 for(const z of zones)assert.deepEqual(route(z,poolside).at(-1),poolside);
});

test('stamps merge across windows, reject unknown ids and continue with blocked browser storage',()=>{
 let value='["bell","bell","unknown",false]';
 const storage={getItem(){return value},setItem(key,v){value=v}};
 const a=album(storage),b=album(storage);
 assert.equal(a.persistent,true);
 assert.equal(stamps.length,24);assert.equal(hallCount,18);
 assert.equal(a.count,1);assert.equal(a.earn('bell'),false);assert.equal(a.earn('foo'),false);
 assert.equal(a.earn(hallKey(3)),true);
 assert.equal(b.earn(hallKey(3)),false);assert.equal(b.earn('wave'),true);
 a.refresh();assert.equal(a.count,3);
 for(const id of stamps)a.earn(id);
 assert.equal(album(storage).count,24);
 value='[invalid';assert.equal(album(storage).count,0);
 const blocked=album({getItem(){throw Error()},setItem(){throw Error()}});
 assert.equal(blocked.persistent,false);assert.equal(album().persistent,false);
 assert.equal(blocked.earn('photo'),true);assert.equal(blocked.earn('photo'),false);
 assert.equal(blocked.count,1);
});

test('group portrait prefers friends and keeps one local visitor plus at most seven close companions',()=>{
 const peers=Array.from({length:9},(_,i)=>({id:i+1,friend:i===8,into:{x:viewer.x+.85*i,z:viewer.z}}));
 peers.push({id:10,into:{x:viewer.x,z:14.01},friend:true},{id:11,into:{x:viewer.x,z:-1.51},friend:true});
 const old=structuredClone(peers);
 assert.deepEqual(neighbours(viewer,peers),[9,1,2,3,4,5,6]);
 assert.deepEqual(peers,old);
 assert.equal(closeBy(viewer,peers[9].into,8),false);
 assert.equal(closeBy(viewer,peers[10].into,8),false);
 assert.deepEqual(neighbours(viewer,[]),[]);
});

test('a photo positions two to eight visitors without moving any real participants or crossing a wall',()=>{
 const ids=Array.from({length:9},(_,i)=>i+1);
 const origin=Object.freeze({...viewer});
 assert.equal(stagePhoto(origin,[1]),null);
 assert.equal(stagePhoto(origin,ids,()=>false),null);
 for(let n=2;n<=ids.length;n++){
   const group=stagePhoto(origin,ids.slice(0,n));
   assert.deepEqual(group.lineup.map(p=>p.id),ids.slice(0,Math.min(n,8)));
   assert.ok(clear(group.lens.x,group.lens.z,.22,true));
   for(const p of group.lineup){
     assert.ok(clear(p.x,p.z,.56));
     assert.ok(closeBy(origin,p));
     for(const q of group.lineup)if(q.id!==p.id)assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>=1.45);
   }
   assert.equal(group.lineup.some(p=>p.crouch),n>4);
   const projected=group.lineup.map(p=>{
     const dx=p.x-group.lens.x,dz=p.z-group.lens.z;
     const s=Math.sin(group.spin),c=Math.cos(group.spin);
     return (dx*c-dz*s)/(dx*s+dz*c);
   }).sort((a,b)=>a-b);
   // Even in the two-row layout each face occupies a distinct column.
   for(let i=1;i<projected.length;i++)assert.ok(projected[i]-projected[i-1]>.12);
 }
 for(const z of zones)assert.ok(stagePhoto(z,[1,2]));
});
