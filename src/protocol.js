// Shared by the browser and the Node process. Positive z points south.
import {additions,hallOf,seatAt,hallCount} from './rooms.js';
import {newSites,statuary,stairLevel} from './upper.js';
export {hallOf,hallCount};
export const SITES=[
 ['angel',-.94,-2.49,0],['apparition',6.532,-11.755,0],['pieta',7.467,13.723,0],
 ['transfiguration',-7.465,13.723,0],['psyche',-10.765,10.75,0],['archangel',10.765,10.71,0],
 ['creation',-28.745,4.25,1],['madonna',-28.74,-3.2,1],['lisa',-28.74,11.382,1],
 ['school',-11.26,-2.23,1],['venus',-11.26,10.70,1],['calling',-28.74,-8.82,1],
 ['nike',28.74,-2.25,2],['charioteer',28.74,-9.049,2],['augustus',28.74,7.899,2],
 ['herald',16.61,-2.6,2],['sentinel',23.45,5.21,2],['supper',0,29.44,3],['return',7.29,29.45,3],
 ['flame',-7.29,29.45,3],['exodus',19.02,29.45,3],['altar',-19.02,29.45,3],
 ['lament',28.72,22,3],['conversion',-28.72,22,3],['ascension',0,-22.08,4],
 ...additions.map(({key,x,z,hall})=>[key,x,z,hall]),
 ...newSites.map(({key,x,z,hall,level})=>[key,x,z,hall,level])
].map(([key,x,z,hall,level=0],i)=>({key,x,z,hall,level,code:i+1}));
export const BY_KEY=new Map(SITES.map(s=>[s.key,s]));
// v7: ordinary movement is still 8 bytes up and 11 per visitor down.
// Only a bow to another visitor carries an explicit addressee.
export const VERSION=7, POSE=8, STRIDE=11, FRAME=1, DELTA=2, PRAYERS=3, STATUS=4;
export const WAVE=255, SIGN=254, LAUGH=253, HOMAGE=252;
// All map coordinates fit in [-8192,8191] cm. Offset X for a balcony
// and downstream Z for a party badge. This keeps the entire action byte.
export const OFFSET=16384;
export function wireX(p){
 const x=Math.round(p.x*100),level=stairLevel(x/100,Math.round(p.z*100)/100,p.level);
 return x+level*OFFSET;
}
export const RETURN_MS=8000;
export const BOW_TIME=3050, REPLY_MS=4000, COOLDOWN=4200, WAVE_TIME=1850;
export const SIGN_TIME=2950, LAUGH_TIME=3980, EMOTE_GAP=420;
export const isEmote=a=>a===WAVE||a===SIGN||a===LAUGH;
export const isPrayer=a=>a>0&&a<=SITES.length;
export const isBow=a=>a===HOMAGE||isPrayer(a);
export const actionTime=a=>a===WAVE?WAVE_TIME:a===SIGN?SIGN_TIME:a===LAUGH?LAUGH_TIME:a?BOW_TIME:0;
export const MAX_FRIENDS=8, CODE=/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
export const SYNC_MS=125;
export const ENTRANCES=19;
export function arrivalPose(slot,aspect){
 if(slot<1||slot>=ENTRANCES)return null;
 const row=Math.floor((slot-1)/6),column=(slot-1)%6;
 const x=[5.89,3.48,7.49,1.398,-.78,-2.65][column]-.25*row;
 const z=[2.69,4.58,2.80,5.93,6.36,5.92][column]+row*1.87;
 const yaw=Math.atan2(x+.94,z+2.49);
 return {x,z,yaw:yaw-(aspect>1.1?.126:.012),pitch:Math.atan2(1.86,Math.hypot(x+.94,z+2.49))};
}
// 56.65 cm cushion + 69.76 cm apex rounds to 126 at the highest
// playable point. The remaining altitude value denotes a seated guest.
export const SEATED=255, BUSY=5;
export const STATUS_TOTAL=3+hallCount*2, SEAT_BITS=STATUS_TOTAL+4;
// Measure from the reachable edge of each sculpture, including its pool.
// Evaluate the same centimetres and angle steps that the server receives.
const plinthRadius={angel:3.674,ascension:3.47,herald:1.88,sentinel:1.22,...Object.fromEntries([...statuary].map(([id,s])=>[id,s.radius]))};
// Reading and praying have independent preferences. The server always
// applies the furthest legal prayer distance to the visitor's actual pose.
export const prayerRanges=[
 {name:'最近',picture:3.2,sculpture:1.77,visitor:2},
 {name:'较近',picture:4,sculpture:2.4,visitor:2.6},
 {name:'适中',picture:4.8,sculpture:2.9,visitor:3.2},
 {name:'较远',picture:5.5,sculpture:3.5,visitor:3.6},
 {name:'最远',picture:6.3,sculpture:4,visitor:4}
];
export const defaultPrayer=2,maxPrayer=prayerRanges.length-1;
export const readingRanges=[
 {name:'最近',picture:3.2,sculpture:1.77},
 {name:'较近',picture:4.4,sculpture:2.6},
 {name:'适中',picture:5.5,sculpture:3.5},
 {name:'较远',picture:6.3,sculpture:4},
 {name:'最远',picture:7,sculpture:4.5}
];
export const defaultReading=2;
export function reachRadius(site,range=readingRanges[defaultReading]){
 const base=plinthRadius[site.key];
 return base?base+range.sculpture:range.picture;
}
// A wide canvas can have a label well away from its centre. Measure
// horizontally to the selected surface as well, but never to a statue's
// outstretched arms. Lens zoom has no bearing on either distance.
export function withinReach(site,x,z,contact,range,level=0){
 if(!site||hallOf(x,z,level)!==site.hall||(site.level||0)!==level&&!['atlas','seraph'].includes(site.key))return false;
 const base=plinthRadius[site.key]||0;
 const d=Math.hypot(x-site.x,z-site.z),limit=reachRadius(site,range);
 if(d<base+.12)return false;
 if(d<=limit)return true;
 return !base&&!!contact&&Math.hypot(x-contact.x,z-contact.z)<=limit;
}
const facing=Math.cos(Math.PI/7);
export function canPray(p,code,yaw=p.yaw,rangeIndex=defaultPrayer){
 const site=SITES[code-1];
 if(!site||!Number.isFinite(yaw))return false;
 const x=Math.round(p.x*100)/100,z=Math.round(p.z*100)/100;
 if(!prayerRanges[rangeIndex]||!withinReach(site,x,z,null,prayerRanges[rangeIndex],p.level))return false;
 const dx=x-site.x,dz=z-site.z,d=Math.hypot(dx,dz);
 const a=Math.round(yaw/radian)*radian;
 return dx*Math.sin(a)+dz*Math.cos(a)>=d*facing;
}
export const radian=Math.PI/128;
export const maxVisitDistance=prayerRanges[maxPrayer].visitor;
export function inBowRange(a,b,range=maxVisitDistance){
 if(!a||!b||hallOf(a.x,a.z,a.level)!==hallOf(b.x,b.z,b.level))return false;
 const d=(a.x-b.x)**2+(a.z-b.z)**2;
 return d>=.65**2&&d<=range**2;
}
export function facingVisitor(p,other,yaw=p.yaw){
 const x=p.x-other.x,z=p.z-other.z;
 return x*Math.sin(yaw)+z*Math.cos(yaw)>=Math.hypot(x,z)*facing;
}
export function packPose(p,action=0,recipient=0){
 // HTTP and Appwrite carry their longer identifiers alongside the pose.
 // Only WebSocket IDs fit in the two-byte suffix.
 const directed=action===HOMAGE&&recipient>0;
 if(directed&&(!Number.isInteger(recipient)||recipient>65535))throw RangeError('Invalid WebSocket visitor');
 const a=new DataView(new ArrayBuffer(POSE+(directed?2:0)));
 a.setInt16(0,wireX(p),true);a.setInt16(2,Math.round(p.z*100),true);
 a.setUint8(4,Math.round(p.yaw/radian));// Keep the network head tilt within its original range at the zenith.
 a.setInt8(5,Math.min(119,Math.round(p.pitch*80)));
 a.setUint8(6,action);
 // Centimetres above the gallery floor and the crouch flag share a byte.
 a.setUint8(7,p.seat?SEATED:Math.min(126,Math.max(0,Math.round((p.lift||0)*100)))|(p.crouched?128:0));
 if(directed)a.setUint16(POSE,recipient,true);
 return a.buffer;
}
export function peerState(view,i){
 const v=view.getUint8(i+8),altitude=view.getUint8(i+10),cm=view.getInt16(i+4,true),friend=cm>=OFFSET/2;
 return peerPose(view.getUint16(i,true),view.getInt16(i+2,true),friend?cm-OFFSET:cm,
   view.getUint8(i+6),view.getInt8(i+7),altitude,friend,v,view.getUint8(i+9)*20,
   v===HOMAGE?view.getUint16(i+STRIDE,true):0);
}
export function peerPose(id,cmX,cmZ,yaw,pitch,altitude,friend,action,age,recipient=0){
 const level=+(cmX>=OFFSET/2),x=(cmX-level*OFFSET)/100,z=cmZ/100;
 const seat=altitude===SEATED?seatAt(x,z,level)?.id||0:0;
 return {id,x,z,level,seat,yaw:yaw*radian,pitch:pitch/80,
   lift:seat?0:(altitude&127)*.01,crouch:seat?0:altitude>>7,friend:!!friend,action,age,
   recipient:action===HOMAGE?(recipient?.recipient??recipient):0};
}
// Walk a WebSocket frame before applying it. Drop a truncated frame
// whole, especially a roster replacement, so peers don't vanish.
export function peerCount(view){
 let i=1,count=0;
 while(i+STRIDE<=view.byteLength){
   i+=STRIDE+(view.getUint8(i+8)===HOMAGE?2:0);
   count++;
 }
 return i===view.byteLength?count:-1;
}
export function avatarName(id){
 const a=['星','云','月','花','金','风','白','小','银','雨','海','雪','松','麦','桃','橘'];
 const b=['铃','团','豆','朵','糖','饼','角','盏','酪','丸','茶','芽','糕','泡','露','梨'];
 return a[(id*7)%16]+b[(Math.floor(id/16)+id*3)%16]+'蛙';
}
export function memberNo(id){return id>0xffffffff?id.toString(16).slice(-5).toUpperCase():String(id).padStart(3,'0')}
