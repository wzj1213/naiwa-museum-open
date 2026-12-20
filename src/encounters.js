import {LAUGH,WAVE,hallOf,SITES,hallCount,REPLY_MS,BY_KEY} from './protocol.js';

export const encounterRules={
 laugh:{action:LAUGH,size:3,window:5,cool:12},
 wave:{action:WAVE,size:3,window:8,cool:9},
 miracle:{size:5,window:REPLY_MS/1000,cool:14}
};
export const discoveries=[
 ['laugh','笑声传染','frog-smile','附近 3 人在 5 秒内一起大笑。'],
 ['wave','招手接力','hand-wave','附近 3 人在 8 秒内依次招手。'],
 ['miracle','圣光降临','prayer','5 人在 4 秒内膜拜同一件作品。'],
 ['photo','群蛙小像','camera-symbol','与同厅 8 米内的访客拍集体合照。'],
 ['stars','天泉星语','moon','20:00 至次日 05:00，在升天之泉向金像招手。'],
 ['bell','钟楼来信','bell-sign','在馆中等候零时、六时、正午或十八时的钟声。']
];
export const hallKey=index=>'hall-'+index;
export const stamps=[...Array.from({length:hallCount},(_,i)=>hallKey(i)),...discoveries.map(d=>d[0])];
const slot='naiwa.museum.stamps.v1';
export function album(storage){
 const owned=new Set();
 let persistent=!!storage;
 function merge(data){
   try{
     const rows=JSON.parse(data);
     if(Array.isArray(rows))for(const id of rows)if(stamps.includes(id))owned.add(id);
   }catch{}
 }
 const refresh=()=>{try{merge(storage?.getItem(slot))}catch{persistent=false}};
 refresh();
 function earn(id){
   if(!stamps.includes(id)||owned.has(id))return false;
   refresh();
   if(owned.has(id))return false;
   owned.add(id);
   try{storage?.setItem(slot,JSON.stringify([...owned]))}catch{persistent=false}
   return true;
 }
 return {earn,refresh,has:id=>owned.has(id),get count(){return owned.size},get persistent(){return persistent}};
}
export function closeBy(a,b,range=10){
 return hallOf(a.x,a.z,a.level)===hallOf(b.x,b.z,b.level)&&(a.x-b.x)**2+(a.z-b.z)**2<=range**2;
}
const fountain=BY_KEY.get('ascension');
export const poolside={x:fountain.x,z:fountain.z+6.16,yaw:0,pitch:.52};
export function atFountain(pos,night){
 if(!night||hallOf(pos.x,pos.z,pos.level)!==fountain.hall)return false;
 const x=pos.x-fountain.x,z=pos.z-fountain.z,d=Math.hypot(x,z);
 return d>1&&d<=8&&(x*Math.sin(pos.yaw)+z*Math.cos(pos.yaw))>d*.61;
}

// Only genuine gesture starts enter this detector. Reactions are rendered
// locally and never re-enter the action feed, including in a packed hall.
export function encounters(pos){
 const rounds=new Map(),last=new Map();
 const reset=()=>{rounds.clear();last.clear()};
 function forget(id){for(const group of rounds.values())group.delete(id)}
 function observe(id,action,point,at,t){
   const kind=action===LAUGH?'laugh':action===WAVE?'wave':null;
   if(!kind||!Number.isFinite(at)||!Number.isFinite(t)||!closeBy(pos,point)||at>t+.1||t-at>encounterRules[kind].window)return;
   const rule=encounterRules[kind],hall=hallOf(pos.x,pos.z,pos.level);
   const key=kind+hall;
   if(t<(last.get(key)??-Infinity)+rule.cool||at<=(last.get(key)??-Infinity))return;
   if(!rounds.has(key))rounds.set(key,new Map());
   const group=rounds.get(key);
   for(const [k,p] of group)if(t-p.at>rule.window||!closeBy(pos,p))group.delete(k);
   if(group.has(id)&&group.get(id).at>=at-.3)return;
   group.set(id,{id,x:point.x,z:point.z,level:point.level,at});
   const actors=[...group.values()].filter(p=>closeBy(p,point)).sort((a,b)=>a.at-b.at||a.id-b.id);
   const ready=actors.length>=rule.size;
   if(ready){group.clear();last.set(key,t)}
   return {kind,actors,ready,needed:rule.size-actors.length};
 }
 function miracle(code,voices,t){
   const site=SITES[code-1];
   if(!site||!Number.isInteger(voices)||voices<encounterRules.miracle.size||!Number.isFinite(t)||!closeBy(pos,site,19))return;
   const key='site'+code;
   if(t<(last.get(key)??-Infinity)+encounterRules.miracle.cool)return;
   last.set(key,t);
   return site;
 }
 return {observe,miracle,forget,reset};
}
