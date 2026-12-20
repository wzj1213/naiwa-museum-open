import {min,max,cos,sin,abs,PI,tau,ground,byRiver,riverDistance,rand,waterLevel} from './land.js';

const marble=0xf3e2c4,shade=0xb79f7c,amber=0xecb841;
function loggia(m,p,angle,w,h,k,arches,rise){
 const {box,frame,arch}=m;
 const span=(w-1.16)/arches;
 for(let i=0;i<4;i++){
   const a=i*PI/2;
   const q=(x,y,z)=>p(x*cos(a)-z*sin(a),y,x*sin(a)+z*cos(a));
   for(let j=0;j<arches;j++){
     const x=(j-(arches-1)*.5)*span;
     const ap=frame(...q(x,h+k-rise,-w*.5),angle+a);
     arch(ap,0,rise,span*.369,.49,marble,9);
     for(const s of [-1,1]){
       const sx=x+.45*span*s;
       box(...q(sx,h,-w*.517),.156*span,k-rise+.13,.381,marble,4,angle+a);
       box(...q(sx,h+k-rise-.172,-w*.517),.221*span,.282,.498,shade,4,angle+a);
     }
   }
   box(...q(0,h+k-.189,-w*.52),w+.1,.47,.631,marble,0,angle+a);
 }
}
function basilica(m,x,y,v){
 const {box,rod,quad,arch,frame,taper,roof,shadow}=m;
 const stone=0xe6d8bb,green=0x55574a,terracotta=0xbe552d;
 const yaw=-.29;
 const P=frame(x,y,v,yaw);
 function rect(a,b,c,w,h,d,t,f=4){
   box(...P(a,b,c),w,h,d,t,f,yaw);
 }
 shadow(x,v,37,48,38,yaw);
 // Nave and the two aisles, with a stepped western front.
 rect(0,-1.45,-12,25.6,12.2,33,stone,1);
 rect(0,10,-12,25.84,.71,33.7,shade);
 roof(...P(0,10.66,-12),34.6,26.55,3.32,yaw+PI/2,terracotta);
 rect(0,10.42,-13.07,13.1,4.81,31.31,stone,1);
 roof(...P(0,15.14,-13.07),32.47,13.65,3.71,yaw+PI/2,terracotta);
 for(const side of [-1,1]){
   rect(side*15.06,-1.35,0,7.24,12.5,16,stone,1);
   roof(...P(side*15.06,11.1,0),16.7,8,3.46,yaw+PI/2,terracotta);
   rect(side*6.18,10.74,-28.72,.76,5.04,.68,stone);
 }
 for(const a of [-12.48,-6.26,0,6.26,12.48])rect(a,0,-28.55,.719,11.29,.796,marble);
 for(const h of [3.42,6.53,9.6,10.9])rect(0,h,-28.63,25.86,.386,.57,green);
 // The polygonal crossing drum has a real octagonal cupola, with stone
 // ribs dividing its eight ceramic panels and a pierced lantern at the top.
 const n=8,bearing=yaw+PI/8;
 const lathe=(a,r,s,h,t,f=0)=>taper(x,y+a,v,r,s,h,n,t,f,bearing);
 lathe(-2,14.2,14.2,19,stone,1);
 lathe(16.7,14.67,14.67,1.5,marble);
 lathe(18.2,14,14,6.32,stone,4);
 lathe(17.89,14.87,14.87,.452,green);
 lathe(18.33,14.51,14.51,.349,marble);
 lathe(22.83,14.372,14.372,.244,green);
 lathe(25.18,14.99,14.99,.515,shade);
 lathe(23.76,14.48,14.48,.783,green);
 lathe(24.32,14.9,14.9,1.25,marble);
 for(let i=0;i<n;i++){
   const t=bearing+tau*i/n;
   const u=t+PI/8;
   const frameFace=frame(x+13.06*cos(u),y+21.08,v+13.06*sin(u),u+PI/2);
   const q=(r,j,z)=>frameFace(r*sin(j*PI/8),r*cos(j*PI/8),z);
   for(let j=0;j<16;j++){
      quad(q(0,j,-.3),q(1.87,j,-.3),q(1.87,j+1,-.3),q(0,j+1,-.3),0x29312b,3);
      quad(q(2.15,j,-.29),q(2.372,j,-.29),q(2.372,j+1,-.29),q(2.15,j+1,-.29),green);
      quad(q(1.637,j,-.394),q(1.852,j,-.394),q(1.852,j+1,-.394),q(1.637,j+1,-.394),amber,6);
      if(j%2===0)rod(q(.333,j,-.424),q(1.716,j,-.424),.068,.11,marble,4);
      quad(q(1.89,j,-.37),q(2.17,j,-.37),q(2.17,j+1,-.37),q(1.89,j+1,-.37),marble);
   }
   const p=(r,h)=>[x+r*cos(t),y+h,v+r*sin(t)];
   rod(p(14.09,16),p(14.09,25.51),.64,.61,marble,6);
   rod(p(14.141,19.09),p(14.141,22.746),.683,.683,green,6);
 }
 const arc=[[25.58,14.44],[29.08,13.95],[32.7,13.14],[36.1,11.75],[39.46,9.88],[42.53,7.58],[45.17,4.87],[47.25,2.36]];
 for(let i=1;i<arc.length;i++){
   const [h,r]=arc[i-1],[H,R]=arc[i];
   lathe(h,r,R,H-h,terracotta,5);
   for(let j=0;j<n;j++){
     const t=bearing+tau*j/n;
     const a=(d,e)=>[x+d*cos(t),y+e,v+d*sin(t)];
     rod(a(r+.12,h-.11),a(R+.12,H+.11),.359,.362,marble,5);
   }
 }
 lathe(47.12,2.9,2.9,.74,marble);
 lathe(47.81,2.22,2.22,4.9,0x69513c,3);
 lathe(52.31,2.779,2.754,.61,marble);
 for(let j=0;j<8;j++){
   const a=j*PI/4+bearing;
   const point=(r,h)=>[x+r*cos(a),y+h,v+r*sin(a)];
   rod(point(2.316,47.7),point(2.221,52.55),.303,.223,marble,5);
   rod(point(3.794,46.53),point(2.341,50.33),.252,.179,marble,4);
 }
 lathe(52.69,2.526,.4,3.596,marble);
 lathe(56.24,.56,.43,.869,amber,6);
 box(x,y+56.96,v,.204,2.01,.204,amber,6);box(x,y+57.85,v,1.24,.204,.204,amber,6);
 // Campanile, far enough from the crossing to leave sky around its spire.
 const bell=P(-26.6,-1.15,-13.96);
 const bellframe=frame(...bell,yaw);
 const tower=(h,a,height,tone,f=4)=>box(...bellframe(0,h,0),a,height,a,tone,f,yaw);
 tower(-2,8.34,10.11,stone,4);
 tower(8,7.74,29.78,stone,4);
 for(let j=0;j<4;j++){
   const h=6.83+7.44*j;
   tower(h,8.783,.694,marble);
   tower(h+.924,8.532,.251,green);
   tower(h+6.77,8.846,.253,shade);
   tower(h+1.23,8.43,1.28,stone,4);
   tower(h+2.09,8.219,3.813,0x483529,3);
   loggia(m,bellframe,yaw,8.49,h+1.95,4.32,j===3?2:3,j===3?1.79:1.24);
 }
 for(const x of [-1,1])for(const z of [-1,1]){
   box(...bellframe(x*4.103,.22,z*4.103),.832,37.31,.832,marble,4,yaw);
   box(...bellframe(x*4.121,35.76,z*4.121),1.279,1.682,1.279,green,0,yaw);
 }
 tower(36.51,9.24,.541,green);
 tower(37.02,9.76,.749,marble);tower(37.66,8.748,5.53,0x473624,3);
 loggia(m,bellframe,yaw,8.793,37.77,5.502,2,1.889);
 for(const x of [-1,1])for(const z of [-1,1]){
   box(...bellframe(x*4.23,37.67,z*4.23),1.023,6.32,1.023,marble,4,yaw);
   taper(...bellframe(x*4.21,44.27,z*4.21),1.046,.117,2.92,4,marble,0,yaw+PI/4);
 }
 tower(43.12,9.89,.676,shade);tower(43.78,10.128,.713,marble);
 taper(...bellframe(0,44.439,0),6.157,.41,8.16,4,0x8f4e33,2,yaw+PI/4);
 tower(52.483,.356,1.912,amber,6);
 box(...bellframe(0,53.71,0),1.061,.187,.176,amber,6,yaw);
}
function crossing(m,soil,at){
 const {box,frame,quad,arch,shadow}=m;
 const [x,v]=byRiver(at),[x2,v2]=byRiver(at+.1);
 const dir=Math.atan2(v2-v,x2-x)-PI/2;
 const p=frame(x,waterLevel-.76,v,dir);
 const length=63,span=length/5;
 for(let i=0;i<6;i++){
   const offset=(i-2.5)*span;
   box(...p(offset,-2,0),2.44,9.72,5.39,0xb19a7e,0,dir);
   for(const s of [-1,1])box(...p(offset,-1,3.22*s),1.91,5.79,1.91,0x95795a,0,dir+PI/4);
   if(i===5)continue;
   const arc=frame(...p(offset+span*.5,0,0),dir);
   arch(arc,1.844,6.311,5.15,5.39,0xe3c69d,14);
   for(let j=0;j<14;j++){
     const pt=(k,h,z)=>arc(6.311*cos(PI*k/14),h??1.844+6.311*sin(PI*k/14),z);
     for(const z of [-2.584,2.584])quad(pt(j,null,z),pt(j+1,null,z),pt(j+1,8.26,z),pt(j,8.26,z),0xc7ad86);
   }
 }
 box(...p(0,8.02,0),length+8,.88,5.816,marble,0,dir);
 const ends=[];
 for(const side of [-1,1]){
   box(...p(0,8.73,side*2.63),length+8,.84,.42,0xc8ac8d,0,dir);
   box(...p(0,9.54,side*2.63),length+8,.219,.503,marble,0,dir);
   for(let i=0;i<=5;i++){
     const t=(i-2.5)*span;
     box(...p(t,8.49,side*2.63),.923,1.539,.832,0xa89983,0,dir);
     box(...p(t,9.93,side*2.63),1.11,.32,1.114,marble,0,dir);
     m.taper(...p(t,10.25,side*2.63),.135,.12,1.07,6,0x81684d);
     m.taper(...p(t,11.31,side*2.63),.347,.227,.615,6,0xfbc970,7);
   }
   // Ramp and the flared stone abutments meet a surveyed road grade.
   box(...p(33.43*side,-1.27,0),4.17,9.396,5.73,0xc1a889,0,dir);
   const lengthRoad=side<0?38:26;
   const edge=35.49+lengthRoad;
   const [x,,v]=p(edge*side,0,0),endHeight=ground(x,v)-waterLevel+.575;
   ends.push([x,v]);
   const abut=(a,b,w)=>p((35.49+lengthRoad*a)*side,8.91+(endHeight-8.91)*a+b,w);
   quad(abut(0,0,-2.886),abut(0,0,2.886),abut(1,0,2.22),abut(1,0,-2.22),0xcbb394);
   for(const s of [-1,1]){
     const A=(a,h,k=0)=>abut(a,h,s*(2.881-.66*a+k));
     quad(A(0,-9),A(1,-9),A(1,0),A(0,0),0xbc9e75,0,1,.54);
     quad(A(0,0),A(1,0),A(1,.51),A(0,.735),0xb19773);
     quad(A(0,.74,.061),A(1,.536,.061),A(1,.536,-.414),A(0,.74,-.423),marble);
     quad(A(0,.74,-.42),A(1,.536,-.42),A(1,0,-.42),A(0,0,-.42),0xb49771);
     for(let j=0;j<5;j++)box(...A(j*.221,-5.11),1.22,5.831,1,shade,0,dir);
   }
   soil.stamp(x,v,6.4,3.45,dir,.91,1);
   const [ax,,av]=p((36+lengthRoad*.5)*side,0,0);
   soil.stamp(ax,av,lengthRoad*.69,4.184,dir,.84);
 }
 shadow(x,v,length,5,10,dir);
 return ends;
}
export function settlement(m,soil){
 const rng=rand(56194),detailsRnd=rand(330019);
 const {frame,box,roof,quad,shadow,flush}=m;
 const walls=[0xeec692,0xcf914f,0xe4bc6f,0xedb298,0xc4b69f,0xe6d3b1,0xf4dec0,0xc97749,0xa37554,0xe4a05d,0xbecaad,0xa58876,0xd7856b,0xdcb47e,0xe8ccb7];
 const tiles=[0x894628,0xbc693e,0x944a28,0x6f3e2c,0x9a5d3c,0x925337,0xc67d47,0x85503d,0xb65b34];
 const pick=arr=>arr[Math.floor(rng()*arr.length)];
 const yards=[];
 function villa(x,v,w,d,angle,floors=2,details=false){
   const y=ground(x,v)-.2;
   if(y<waterLevel+1||riverDistance(x,v)<Math.max(w,d)*.652+2)return;
   const h=floors*(details?3.14:2.98)+rng()*.77,mat=pick(walls),tile=pick(tiles);
   const p=frame(x,y,v,angle);
   box(x,y-5.1,v,w-.16,5.24,d-.16,0xab9377,4,angle,.92,.57);
   box(x,y,v,w,h,d,mat,1,angle,.982,.656);
   const slope=min(2.93,d*(.158+rng()*.155))+.046;
   if(floors>1&&rng()<.51)box(x,y+3.03,v,w+.196,.18,d+.198,marble,4,angle);
   if(!details&&rng()<.386){
     const r=.15+rng()*.23;
     const mat2=pick(walls);
     box(...p(-w*r,-2.14,-d*.421),3.11,h+2.14,2.55,mat2,1,angle);
     roof(...p(-w*r,h*1.01,-d*.421),3.37,2.76,1.13,angle,tile);
   }
   box(x,y+h-.194,v,w+.21,.281,d+.22,0x79543f,4,angle);
   roof(x,y+h+.053,v,w+.774,d+.694,slope,angle,tile,.791+rng()*.414);
   if(details||rng()>.676){
     box(...p(w*.287,h+.2,d*.23),.818,slope+.72,.852,mat,4,angle);
     box(...p(w*.287,h+slope+.76,d*.23),1.03,.33,1.1,tile,4,angle);
   }
   if(!details&&floors>1&&detailsRnd()<.736){
     const bays=max(1,Math.floor(w/2.61+.492));
     const bands=max(1,Math.floor(h/3.14+.492));
     const b=Math.floor(detailsRnd()*bays),l=w/bays;
     const a=-w*.5+l*(b+.5),f=1+Math.floor((bands-1)*detailsRnd());
     const height=h/bands*(f+.328),z=-d*.5-.388;
     const stone=detailsRnd()<.541?marble:0xb89e78;
     box(...p(a,height,z),l*.926,.177,1.018,stone,4,angle);
     if(detailsRnd()<.67){
       for(const side of [-1,1]){
         box(...p(a+l*.384*side,height-.379,z+.113),.199,.39,.596,stone,4,angle);
         box(...p(a+l*.392*side,height+.145,z-.439),.103,.847,.137,0x533e2b,4,angle);
       }
       box(...p(a,height+.966,z-.437),l*.88,.103,.114,0x423022,4,angle);
       if(detailsRnd()<.49)box(...p(a,height+.106,z-.361),l*.713,.476,.212,0x4e652b,4,angle);
     }else{
       const red=detailsRnd()>.419?0x89351f:0xc9a66c;
       quad(p(a-.435*l,height+1.451,z-.684),p(a+.435*l,height+1.451,z-.684),
         p(a+.435*l,height+2.043,z+.405),p(a-.435*l,height+2.043,z+.405),red,4);
     }
     if(detailsRnd()>.47)box(...p(0,h-1.03,-d*.51),w,.151,.361,stone,4,angle);
   }
   if(details){
     // A shaded loggia with a projecting tile canopy and stone piers.
     const porch=-d*.5-1.22,span=w*.219;
     const u=w*.193;
     box(...p(u,-1.37,porch),span*2.21,1.63,2.343,shade,0,angle);
     box(...p(u,3.016,porch),span*2.39,.188,3.176,0x583c28,4,angle);
     roof(...p(u,3.19,porch),span*2.49,3.271,.916,angle,tile);
     for(let j=-1;j<=1;j++){
       box(...p(u+span*j,0,porch-.882),.362,3.14,.362,marble,4,angle);
       box(...p(u+span*j,2.567,porch-.882),.543,.288,.544,shade,4,angle);
     }
     const nn=Math.max(2,Math.round(w/2.5));
     for(let j=0;j<nn;j++){
       for(let f=0;f<floors;f++){
         const a=((j+.5)/nn-.5)*w;
         const b=1.12+3.15*f;
         box(...p(a,b,-.5*d-.07),1.326,.116,.321,marble,4,angle);
       }
     }
     const t=p(-3.22,0,-d*.502-.19);
     box(...t,2.02,2.6,.37,0x593522,3,angle);
     box(...p(-3.22,2.47,-d*.502-.44),2.88,.22,1.36,tile,2,angle);
     for(const k of [-1,1]){
       const place=p(k*(w*.5-.246),0,-d*.5-.024);
       box(...place,.475,h,.14,marble,4,angle);
     }
   }
   shadow(x,v,w,d,h+slope,angle);
   soil.stamp(x,v,w*.921+3,d*.78+3,angle,.716,1);
   yards.push({x,v,r:Math.hypot(w,d)*.5});
 }
 const church=[112,296];
 basilica(m,112,ground(...church),296);
 const near=crossing(m,soil,142);
 flush('Cupola and the river crossing');
 function campanile(x,v,h,angle,style){
   const y=ground(x,v)-.42,p=frame(x,y,v,angle);
   if(y<waterLevel+.39||riverDistance(x,v)<4.6)return;
   const colour=pick(walls),tile=pick(tiles),s=style===1?6.12:5.19;
   function rect(bottom,w,r,t,f=0){
     box(...p(0,bottom,0),w,r,w,t,f,angle);
   }
   rect(-4.11,s+1.31,5.63,shade);
   rect(1.43,s,h-1.43,colour,1);
   for(let j=1;j<=2;j++)rect(h*j/2-.79,s+.47,.59,marble);
   rect(h-.38,s+.722,.334,0x71513c);
   if(style===1){
     rect(h,s+.41,1.89,colour);
     for(const side of [-1,1])for(let j=-1;j<=1;j++){
       const offset=(s-.43)*.5;
       box(...p(side*offset,h+1.82,j*offset),.93,1.45,.93,colour,0,angle);
       if(j===0)box(...p(0,h+1.82,side*offset),.93,1.45,.93,colour,0,angle);
     }
   }else{
     rect(h,s-.61,3.36,0x46352a,3);
     loggia(m,p,angle,s-.596,h+.03,3.32,2,1.041);
     for(const j of [-1,1])for(const k of [-1,1]){
       box(...p(j*(s-.41)*.5,h-.18,k*(s-.41)*.5),.76,3.81,.76,marble,0,angle);
     }
     rect(h+3.28,s+.68,.42,marble);
     m.taper(...p(0,h+3.67,0),(s+.693)*.713,.135,style===2?7.14:3.14,4,tile,2,angle+PI/4);
     if(style===2)rect(h+10.74,.198,1.81,amber,6);
   }
   shadow(x,v,s,s,h+4,angle);
 }
 // Streets bend along the shoulder of the hill. Adjacent houses share
 // party walls. Short terraced blocks leave room for squares and courts.
 const grid=frame(112,0,296,-.235);
 for(let row=-7;row<=6;row++){
   const length=99*Math.sqrt(max(0,1-(row/7.52)**2));
   const blockW=7.17+1.51*rng();
   let u=-length+5*rng();
   while(u<length){
     const w=4.811+rng()*5.01;
     const a=u+w*.5;
     const bend=row*10.61+5.58*sin(.031*a+.096*row)+.00055*row*a*a;
     const slope=.173*cos(.031*a+.096*row)+.0011*row*a;
     const [x,,v]=grid(a,0,bend);
     u+=w+(rng()<.79?.098:2.69+2.62*rng());
     if(a> -36.62&&a<25.12&&bend>-43.1&&bend<22.2)continue;
     if(abs(a-.104*bend)<5.34||row===-5&&abs(a)<35)continue;
     if(riverDistance(x,v)<8||rng()<.065)continue;
     const floors=Math.max(1,Math.floor(1.89+1.06*(1-abs(a)/length)+rng()*1.918-Math.max(0,abs(row)-4)*.291));
     villa(x,v,w,blockW-rng()*.579,-.235+slope+(rng()-.5)*.068,floors);
   }
 }
 // A broken, crenellated enceinte with a double gate on the valley side.
 const wallsAt=[[-96,-12],[-89,-36],[-61,-58],[-31,-70],[-7,-73],[4,-73],[42,-68],[76,-49],[97,-25],[99,0]].map(([u,t])=>{
   const [x,,v]=grid(u,0,t);
   return [x,ground(x,v),v];
 });
 for(let j=0;j<wallsAt.length;j++){
   const [x,y,v]=wallsAt[j];
   const gate=j===4||j===5;
   const h=gate?10.13:6.5+1.87*rng(),n=8;
   m.taper(x,y-5,v,3.74,2.473,h+5,n,0xbaa27c);
   m.taper(x,y+h-.45,v,2.53,2.999,.59,n,shade);
   m.taper(x,y+h,v,2.97,2.97,1.18,n,marble);
   m.taper(x,y+h+1.16,v,3.1,.12,gate?4.589:2.782,n,0xa04d2c,2);
   if(j===0)continue;
   const [a,b,c]=wallsAt[j-1];
   const yaw=Math.atan2(v-c,x-a),dist=Math.hypot(a-x,c-v);
   if(j===5){
     const p=frame((x+a)*.5,min(y,b),(v+c)*.5,yaw);
     m.arch(p,1.26,4.024,2.65,2.82,marble,14);
     box(...p(0,4.809,0),8.61,1.365,2.751,0xb69263,0,yaw);
     soil.path([[p(0,0,-7)[0],p(0,0,-7)[2]],[p(0,0,27)[0],p(0,0,27)[2]]],2.411);
   }else{
     const A=(t,r,k)=>[a+t*(x-a)-k*sin(yaw),b+t*(y-b)+r,c+t*(v-c)+k*cos(yaw)];
     for(const s of [-1,1]){
       m.quad(A(0,-4,s),A(1,-4,s),A(1,4.31,s),A(0,4.31,s),0xc3a880,0,.971,.246);
       m.quad(A(0,4.18,s*1.092),A(1,4.18,s*1.092),A(1,4.76,s*1.092),A(0,4.76,s*1.092),marble);
     }
     m.quad(A(0,4.76,1.09),A(1,4.76,1.09),A(1,4.76,-1.09),A(0,4.76,-1.09),marble);
     for(let t=2.6/dist;t<1-2.294/dist;t+=2.28/dist)box(...A(t,4.748,-.62),1.251,.671,.877,0xc6b899,0,yaw);
   }
   shadow((x+a)*.5,(v+c)*.5,dist,3.2,5,yaw);
 }
 for(const [x,v,h,style] of [[171,288,23,1],[43,273,21,2],[74,327,18,1],[135,248,19,0],[192,269,18,2],[61,255,15,1]]){
   campanile(x,v,h,-.257,style);
 }
 flush('The walled hill town');
 for(const [x,v,angle,r] of [[-185,294,.36,41],[278,144,-.796,32],[340,-57,1.07,42],[-352,-20,1.437,39],[-136,57,1.23,21],[41,415,.98,34],[-166,426,-.614,22],[201,411,-.28,24]]){
   const p=frame(x,0,v,angle);
   const yaw=angle+.429*rng();
   campanile(x,v,11.54+7.71*rng(),yaw,Math.floor(rng()*3));
   for(let j=0;j<3;j++){
     const w=r*(.39+.35*j);
     const n=Math.floor(w*tau/9.6);
     for(let i=0;i<n;i++){
       if(rng()<.119+.164*j)continue;
       const a=tau*i/n+(j%2)*.316;
       const [u,,b]=p(w*cos(a)*1.073,0,w*sin(a)*.768);
       villa(u,b,6.08+3.32*rng(),4.1+3.29*rng(),angle+a+PI/2+rng()*.138,1+Math.floor(2.39*rng()));
     }
   }
 }
 flush('Hamlets');
 for(const [x,v,angle,size] of [[-47,78,.35,.78],[76,116,-.51,.99],[-86,-11,1.20,1],[108,-32,-1.15,.88],[-147,114,-.49,1],[145,55,-.65,.832],[27,141,-.023,.78],[206,198,.38,.96],[-134,-114,.73,1.14],[224,-123,.313,.97]]){
   villa(x,v,16*size,9*size,angle,2,true);
   const q=frame(x,0,v,angle);
   const [u,,w]=q(11*size,0,4*size);
   villa(u,w,11.1*size,6.66*size,angle+PI*.5,1,true);
 }
 flush('Farmhouses');
 const paths=[
  [[-36,-31],[-52,-12],[-56,2],[-45,21],[-14,25],[24,34],[36,50],[30,61],[-14,64],[-49,73],[-61,92],[-48,119],[-21,128],[12,138],[27,141],near[1]],
  [near[1],[50,158],[47,183],[82,212],[97,230],[109,248],[117,278]],
  [[36,-25],[54,-19],[80,-21],[104,-24],[153,-47],[194,-40],[249,-17],[285,8]],
  [[-61,94],[-82,110],[-124,108],[-139,81],[-131,54],[-115,31],[-89,-20],[-70,-33],[-65,-53]],
  [near[0],[-108,235],[-133,240],[-157,270],[-179,292],[-231,328]],
  [[-108,235],[-156,194],[-215,163],[-231,42],[-243,-40],[-325,-23]],
  [[76,116],[90,130],[98,155],[86,196],[80,209]],
  [[100,-22],[82,6],[74,62],[88,91],[82,110],[59,124],[47,147],near[1]]
 ];
 paths.forEach((path,i)=>soil.path(path,i<2?1.79:1.45));
 return {yards,paths};
}
