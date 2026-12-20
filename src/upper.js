// Geometry in metres shared by the renderer, route planner and all transports.
// A level identifies overlapping floor plates. The staircase itself is continuous.
export const deck=6, stair={x:37.5,z:22,inner:3,outer:6.55,steps:36};
export const ring={west:7.44,north:-8.54,south:8.86,edge:10.82,head:-11.64,tail:13.63};
export const bridge={near:8.96,far:12.55,centre:10.755,inner:16.26,outer:23.74,balcony:5.1};
export const stairDoor={z:27.42,width:3.84};
export const upperRooms=[
 ['XIV','天使回廊','ambulatory',-.91,9.458,.003,-.211,[-29,-12,58,26]],
 ['XV','曙光雕塑馆','aurora',-38.531,11.976,-.012,.154,[-48,-18,19,32]],
 ['XVI','月桂雕塑馆','laurel',38.531,11.976,.012,.154,[29,-18,19,32]],
 ['XVII','圣乐阶厅','cantata',-30.05,27.97,.904,.326,[-48,14,19,16]],
 ['XVIII','天球阶厅','cosmos',30.05,27.97,-.904,.366,[29,14,19,16]]
].map(([roman,name,vault,x,z,yaw,pitch,area],i)=>({roman,name,vault,x,z,yaw,pitch,area,hall:13+i,level:+(i<3)}));
export const onStair=(x,z)=>Math.abs(x)>=29&&z>=14&&z<30;
export function floorAt(p){
 if(!onStair(p.x,p.z))return p.level?deck:0;
 const u=Math.abs(p.x)-stair.x;
 if(u<=0)return p.z<stair.z?deck:0;
 return deck*Math.atan2(u,p.z-stair.z)/Math.PI;
}
export const hallLevel=(hall,z)=>+(hall>=13&&(hall<16||z<stair.z));
export function stairLevel(x,z,level=0){
 return Math.abs(x)>stair.x&&z>=14&&z<30?+(z<stair.z):level;
}
export function onLanding(x,z,pad,level){
 if(x<29-pad||z<14-pad||z>30)return false;
 if(x<=stair.x){
   return level?z<=19-pad&&z>=14-pad:z>=25+pad&&z<=30-pad;
 }
 if(level!==+(z<stair.z))return false;
 const r2=(x-stair.x)**2+(z-stair.z)**2;
 return r2>=(stair.inner+pad)**2&&r2<=(stair.outer-pad)**2;
}
export function upperInside(x,z,d){
 const b=bridge,r=ring;
 // Two passages and the sculpture alcoves above the side galleries.
 if(x>=r.west+d&&x<=29+d&&z>=b.near+d&&z<=b.far-d)return true;
 if(x>=b.inner+d&&x<=b.outer-d&&z>=b.balcony+d&&z<=b.far-d)return true;
 if(x>=29+d&&x<=48-d&&z>=-18+d&&z<=14-d)return true;
 // Cross the north wall of a stair court only through its arch.
 if(x>=31.7+d&&x<=36.3-d&&z>=14-d&&z<=19-d)return true;
 if(x>r.edge-d||z<r.head+d||z>r.tail-d)return false;
 return x>=r.west+d||z<=r.north-d||z>=r.south+d;
}

// The order is stable. Its index is used in the prayer and journal records.
export const newSites=[];
function model(key,hall,x,z,yaw,radius,level=1){
 newSites.push({key,hall,x,z,yaw,radius,level,figure:true});
}
model('nuncio',13,-20,6.71,.095,1.29);
model('lanternbearer',13,20,6.71,-.095,1.29);
for(const s of [-1,1]){
 const west=s<0,hall=west?14:15;
 const art=west?['swing','embrace','reader','spindle','pierrot','lute','ewer','bubble','camargo','fifer']
               :['breeze','jaffa','bertin','oath','recamier','belisarius','captives','raleigh','cavalry','ruin'];
 const hang=(i,x,z,quarter)=>newSites.push({key:art[i],hall,x:x*s,z,quarter,level:1});
 [-7.94,-1.94,4.24].forEach((z,i)=>hang(i,29.32,z,s));
 [-7.67,.26,8.1].forEach((z,i)=>hang(i+3,47.64,z,-s));
 hang(6,32.72,-11.6,0);hang(7,44.28,-11.6,0);
 hang(8,39.38,13.63,2);hang(9,44.81,13.63,2);
 model(west?'pensier':'discobolus',hall,35.05*s,-3.88,.68*s,1.48);
 model(west?'sleeping':'laurel',hall,42.14*s,-3.88,-.58*s,1.59);
 model(west?'harpist':'aegis',hall,35.05*s,5.04,.54*s,1.57);
 model(west?'dancer':'judgement',hall,42.14*s,5.04,-.55*s,1.46);
}
for(const s of [-1,1]){
 const west=s<0,hall=west?16:17;
 model(west?'seraph':'atlas',hall,stair.x*s,stair.z,-.63*s,2.46,0);
 newSites.push({key:west?'assumption':'solstice',hall,x:s*29.42,z:16.57,quarter:s,level:1});
 newSites.push({key:west?'trinity':'mirrorsea',hall,x:s*33.55,z:29.56,quarter:2,level:0});
}
export const statuary=new Map(newSites.filter(o=>o.figure).map(o=>[o.key,o]));
