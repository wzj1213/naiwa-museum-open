import {OFFSET,POSE,SEATED,HOMAGE,isEmote,maxPrayer,SITES,radian,canPray} from '../src/protocol.js';
import {inside,seatAt,hallOf} from '../src/rooms.js';

// The eight pose bytes are shared. A WebSocket visitor bow appends a
// uint16, while the other transports carry a wider recipient alongside it.
export function readPose(bytes,recipient=0){
 if(bytes.byteLength===POSE+2&&bytes[6]===HOMAGE&&!recipient){
   recipient=bytes[POSE]+bytes[POSE+1]*256;
 }else if(bytes.byteLength!==POSE)return null;
 const view=new DataView(bytes.buffer,bytes.byteOffset,POSE);
 const cm=view.getInt16(0,true),level=+(cm>=OFFSET/2);
 const x=(cm-level*OFFSET)/100,z=view.getInt16(2,true)/100;
 const yaw=bytes[4],pitch=view.getInt8(5),gesture=bytes[6],altitude=bytes[7];
 if(!inside(x,z,0,level)||Math.abs(pitch)>119)return null;
 if(gesture===HOMAGE){
   if(!Number.isSafeInteger(recipient)||recipient<1)return null;
 }else if(recipient!==0||!isEmote(gesture)&&gesture>SITES.length)return null;
 const seat=altitude===SEATED?seatAt(x,z,level)?.id:0;
 if(seat===undefined)return null;
 const action=gesture===HOMAGE||isEmote(gesture)||gesture&&canPray({x,z,level},gesture,yaw*radian,maxPrayer)?gesture:0;
 return {x,z,level,yaw,pitch,action,recipient,altitude,seat,hall:hallOf(x,z,level)};
}
