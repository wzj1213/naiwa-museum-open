import * as T from 'three';
import {canvas} from './base.js';
import {materials as M,TAU,node,mesh,geo,box,ball,circle,cyl,ring,paintTex,std} from './fabric.js';

// A fired enamel chapter ring. The index marks, bezel and hands stand
// proud of the enamel, so the light changes while climbing past the dial.
function enamel(){
 const face=canvas(1024,1024),g=face.getContext('2d');
 g.translate(512,512);
 const field=g.createRadialGradient(-74,-82,12,0,0,513);
 for(const [k,c] of [[0,'#465364'],[.57,'#253243'],[.626,'#172334'],
   [.631,'#a18854'],[.642,'#e8d6b4'],[.822,'#fcf6e5'],[.89,'#dcc6a2'],
   [.895,'#a7854c'],[.907,'#3b4555'],[1,'#151d27']])field.addColorStop(k,c);
 g.fillStyle=field;g.fillRect(-512,-512,1024,1024);
 const numerals=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
 g.font='550 86px Inscription, Georgia, serif';g.textAlign='center';g.textBaseline='middle';
 for(let i=0;i<12;i++){
   g.save();g.rotate(i*TAU/12);g.translate(0,-393);
   if(i>3&&i<9)g.rotate(Math.PI);
   g.fillStyle='#312720';g.fillText(numerals[i],0,0,169);
   g.restore();
 }
 for(const r of [130,138,278,289,331,450]){
   g.strokeStyle=r>320?'#ab8952':'#a58450';g.lineWidth=r===289?4:1.8;
   g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();
 }
 // An engraved eight-point compass under the pinion.
 for(let j=0;j<8;j++){
   g.rotate(Math.PI/4);
   for(const k of [-1,1]){
      g.beginPath();g.moveTo(0,0);g.lineTo(0,j%2?-254:-184);g.lineTo(k*38,-39);g.closePath();
      g.fillStyle=k===1?'#97805b':'#605846';g.fill();
   }
 }
 return std(0xfffbf5,.437,.083,{map:paintTex(face),emissive:0x766952,emissiveIntensity:.093});
}
function pointer(parent,material,minute){
 const length=minute?2.012:1.384;
 const needle=geo('clock-hand'+minute,()=>{
   const shape=new T.Shape();
   shape.moveTo(0,length);shape.lineTo(.062,length-.278);shape.lineTo(.027,length-.24);
   shape.lineTo(.036,.346);shape.lineTo(.088,.04);shape.lineTo(.041,-.283);
   shape.lineTo(.092,-.398);shape.lineTo(0,-.61);shape.lineTo(-.092,-.398);
   shape.lineTo(-.041,-.283);shape.lineTo(-.088,.04);shape.lineTo(-.036,.346);
   shape.lineTo(-.027,length-.24);shape.lineTo(-.062,length-.278);shape.closePath();
   const g=new T.ExtrudeGeometry(shape,{depth:.037,bevelEnabled:true,bevelThickness:.012,bevelSize:.012,bevelSegments:2});
   if(!minute)g.scale(1.44,1,1);
   // The visibility pass takes a single static box. Include the whole
   // swept disc instead of just the position at midnight.
   const e=length+.05;
   g.boundingBox=new T.Box3(new T.Vector3(-e,-e,-.025),new T.Vector3(e,e,.066));
   return g;
 });
 return mesh(parent,needle,material,0,0,minute?.421:.361);
}
export function mountClocks(root,scene){
 const face=enamel();
 const blued=std(0x17202a,.311,.61);
 const wheels=[];
 for(const s of [-1,1]){
   const x=43.16*s,y=8.865,z=14.32;
   const p=node(root,x,y,z);
   for(const [r,d,h,m] of [[2.539,.049,.332,M.ledge],[2.413,.163,.209,M.stone],
     [2.312,.234,.142,M.brass],[2.246,.27,.108,blued]]){
     cyl(p,m,0,0,d,r,r,h,96).rotation.x=Math.PI*.5;
   }
   circle(p,face,0,0,.329,2.174,96);
   for(const [r,h,d,m] of [[2.456,.077,.221,M.white],[2.312,.046,.297,M.gold],
     [2.184,.037,.345,M.brass],[1.942,.014,.343,M.gold],[1.367,.019,.338,M.brass],[1.186,.009,.339,M.brass]]){
     ring(p,m,0,0,d,r,h,TAU,96);
   }
   for(let j=0;j<60;j++){
     const tick=node(p);tick.rotation.z=j*TAU/60;
     const major=j%5===0;
     box(tick,M.gold,0,2.053,.344,major?.055:.022,major?.156:.066,.027);
     if(major)ball(tick,M.gold,0,1.264,.341,.031,.031,.029,9);
   }
   // Keep the shaft and the crown stationary. Only four small hand
   // meshes are updated, shared time is calculated once per frame.
   const pivot=node(scene,x,y,z);
   const hour=pointer(pivot,M.gold,false),minute=pointer(pivot,M.brass,true);
   wheels.push({hour,minute});
   ball(p,M.brass,0,0,.437,.165,.165,.088,32);
   ball(p,blued,0,0,.5,.112,.112,.071,32);
   ball(p,M.gold,0,0,.55,.057,.057,.047,24);
   for(const side of [-1,1]){
     const pier=node(p,side*3.28,0,0);
     for(const [offset,w,h,d,m] of [[.73,.352,7.14,.15,M.ledge],[.73,.259,7.118,.19,M.white],
       [-2.72,.49,.181,.261,M.stone],[4.344,.527,.144,.276,M.stone],[4.489,.569,.158,.32,M.white]])
       box(pier,m,0,offset,-.027,w,h,d);
   }
 }
 return time=>{
   for(const {hour,minute} of wheels){
     hour.rotation.z=-time*TAU/12;
     minute.rotation.z=-time*TAU;
   }
 };
}
