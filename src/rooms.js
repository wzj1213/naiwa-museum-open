// The floor plan is also used by the headless server. Keep the floor,
// framed art and seat centres in metres, independent of the rendering code.
import {upperRooms,onLanding,upperInside,stairDoor} from './upper.js';
export const wing = [
 // Roman number, name, centre x/z, opening view, vault, north/east/south/west walls.
 // Each wall reads from -X to +X or -Z to +Z, with the principal work last.
 ['VI','圣迹长廊',-12,42,'resurrection','lantern',[
   ['egypt','jerusalem'],['annunciation','stairs'],['resurrection','pilgrimage'],['cecilia','riders']]],
 ['VII','玫瑰诗室',-36,42,'shallot','rose',[
   ['rosebud','crystal','shallot'],['beatrice','release'],['ribbon','seed'],['bower','ophelia','ruins']]],
 ['VIII','田野晚钟',-36,66,'volga','barrel',[
   ['gleaners','haystacks'],['ballgame','gothic'],['quarry','carriage','volga'],['cards','angelus','wain']]],
 ['IX','睡莲花房',-12,66,'lilies','glass',[
   [['parasol','umbrellas'],'paris'],['armchair','opera'],['shade','victoire','lilies'],['dance','island']]],
 ['X','东海画阁',12,66,'greatwave','paper',[
   ['snowbridge','shower'],['kabuki','carp'],['kajika','pavilion','greatwave'],['scroll','spectre']]],
 ['XI','星月回廊',36,66,'starry','stars',[
   ['apple','scream'],['eighth','memory','starry'],['rhone','nighthawks','coast'],['sleeper','sunflowers']]],
 ['XII','加冕大厅',36,42,'coronation','crown',[
   ['cadet','campaign','coronation'],['caesar','marat','alps'],['liberty','delaware'],['wanderer','raft']]],
 ['XIII','珍珠画室',12,42,'pearl','studio',[
   ['allegory','studio'],['cupid','staircase'],['pearl','adele'],['drapers','watch']]]
].map(([roman,name,x,z,focus,vault,walls],i)=>({
  roman,name,x,z,focus,vault,walls,hall:i+5,area:[x-12,z-12,24,24]
}));
export const hallCount=5+wing.length+upperRooms.length;
const grid=[[6,5,12,11],[7,8,9,10]];
export function hallOf(x,z,level=0){
 if(Math.abs(x)>=29&&z>=14&&z<30)return x<0?16:17;
 if(level)return Math.abs(x)<29?13:x<0?14:15;
 if(z<=30)return z< -12?4:z>14?3:x< -11?1:x>11?2:0;
 return grid[z>54?1:0][Math.max(0,Math.min(3,Math.floor((x+48)/24)))];
}
export const bounds={left:-48,right:48,top:-30,bottom:78};
export function inside(x,z,pad=0,level=0){
 const a=Math.abs(x);
 if(!(z>=bounds.top+pad&&z<=bounds.bottom-pad&&a<=bounds.right-pad))return false;
 if(a>=29-pad&&z>=14&&z<30&&onLanding(a,z,pad,level)){
   if(a>=29+pad)return true;
   return !level&&Math.abs(z-stairDoor.z)<=stairDoor.width/2-pad;
 }
 if(level)return upperInside(a,z,pad);
 return a<=29-pad||z>=30+pad;
}
export const additions=[];
function hang(key,x,z,quarter,hall,feature=false,pair=false){
 additions.push({key,x,z,quarter,hall,feature,pair});
}
// Leave the column returns on both sides of the three original passages bare.
hang('hunt',-25.72,-11.457,0,1);
hang('envoys',-14.30,-11.457,0,1);
hang('george',25.78,-11.457,0,2);
hang('breda',25.78,13.457,2,2);
for(const [key,x] of [['socrates',-25.73],['emmaus',-14.35],['cliff',14.35],['dante',25.73]])
 hang(key,x,14.543,0,3);
for(const room of wing){
 room.walls.forEach((wall,side)=>{
   const vertical=side%2===1;
   const spacing=wall.length===3?7.753:7.18;
   const across=(side<2?-1:1)*(wall.length===3?11.741:11.456);
   const x=room.x-(vertical?across:0),z=room.z+(vertical?0:across);
   const put=(key,d,main,pair)=>hang(key,vertical?x:x+d,vertical?z+d:z,(4-side)%4,room.hall,main,pair);
   wall.forEach((slot,i)=>{
     if(Array.isArray(slot)){put(slot[0],-8.97,false,true);put(slot[1],-4.985,false,true)}
     else put(slot,[-spacing,spacing,0][i],i===2||slot===room.focus,false);
   });
 });
}
// Yaw follows the visitor camera, with zero looking north. The tilt is
// resolved against the actual painting centre after the frames are built.
export const benches=[],seats=[];
function place(x,z,length,face,work=null,level=0){
 const yaw=face*Math.PI/2,c=Math.cos(yaw),s=Math.sin(yaw);
 const bench={x,z,length,yaw,c,s,work,level,slots:[]};
 benches.push(bench);
 for(const i of [-1,0,1]){
   const offset=i*Math.min(1.03,(length-.86)/2);
   const cm=v=>Math.round(v*100)/100;
   const seat={id:seats.length+1,x:cm(x+c*offset-.086*s),z:cm(z-s*offset-.086*c),bench,yaw,work,level};
   seats.push(seat);bench.slots.push(seat);
 }
}
place(-8.488,-2.35,3.12,-1,'angel');
// The Apparition has one close viewing bench. Even its outer seats are
// within arm's reach of the prayer area. Leave the distant benches quiet.
place(6.545,-8.755,3.314,0,'apparition');
place(-17.62,3.46,3.22,1,'creation');
place(-21.22,-4.56,2.60,1,'madonna');
place(14.19,-5.85,2.6,-1,'nike');
place(14.19,8.38,2.6,-1,'sentinel');
for(const sign of [-1,1]){
 place(4.47*sign,21.97,2.75,2,'supper');
 place(11.28*sign,21.97,2.75,2,sign<0?'flame':'return');
 place(23.79*sign,21.97,2.75,2,sign<0?'altar':'exodus');
 place(5.17*sign,-22.06,3.1,sign,'ascension');
 place(16.69*sign,-26.84,3.16,0);
}
// A pair of facing benches in each southern room, off the enfilade.
for(const {x,z,focus,hall} of wing){
 const along=hall===10||hall===6||hall===11;
 const wall=hall===6||hall===11?0:hall===10?-1:2;
 if(along&&wall===-1){
   place(x+2.83,z-3.68,3.38,-1,focus);
   place(x-2.83,z+3.68,3.38,1,'sunflowers');
 }else{
   const side=wall===2?1:-1;
   const opposite=['jerusalem','seed','haystacks','paris','shower','apple','delaware','studio'][hall-5];
   place(x-3.72,z+side*2.85,3.38,wall,focus);
   place(x+3.72,z-side*2.85,3.38,wall===2?0:2,opposite);
 }
}
for(const s of [-1,1]){
 place(s*35.05,.46,2.92,0,s<0?'pensier':'discobolus',1);
 place(s*42.14,.46,2.92,0,s<0?'sleeping':'laurel',1);
 place(s*33.37,-14.97,2.74,0,null,1);
 place(s*43.63,-14.97,2.74,0,null,1);
}
const cmKey=(x,z,level)=>(Math.round(x*100)+5000+10000*level)*12000+Math.round(z*100);
const byPosition=new Map(seats.map(o=>[cmKey(o.x,o.z,o.level),o]));
export function seatAt(x,z,level=0){return byPosition.get(cmKey(x,z,level))}
