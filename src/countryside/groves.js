import * as T from 'three';
import {tau,rand,ground,waterLevel,noise,reach,byRiver,riverHalf,riverDistance,sunX,sunV,sin,cos,abs,min,max} from './land.js';
import {gravel} from './terrace.js';
import {orchard} from './botany.js';

export function vegetation(root,env,soil,land,low){
 const {plant,flush}=orchard(root,env,low);
 let random=rand(2746309812);
 const direction=()=>random()*tau;
 function set(kind,x,v,h,w,light,season=0){
   const y=ground(x,v);
   if(y<waterLevel+.13||reach(x,v)<7)return;
   plant(kind,x,y-.16,v,w,h,direction(),light,season);
   soil.stamp(x,v,1.18*w,1.13*w,0,.605);
   const shadow=h*.67;
   const a=kind==='column'||kind==='cypress'?1.41:1;
   soil.stamp(x-shadow*sunX,v-shadow*sunV,w*.987+.12*shadow*a,w,-.47,.91,0,.746);
   soil.stamp(x,v,w*1.563,w*1.561,0,.68,2);
 }
 // Keep the cathedral in the clearing between the two closest canopies.
 for(const [x,v,h,w] of [
  [-13.84,19.1,9.65,5.68],[14.66,18.38,8.35,5.22],[-9.93,36.7,10.21,5.24],
  [-23.7,28.55,13.41,6.59],[27.8,29.61,12.3,6.26],[36.24,19.1,10.94,5.08],
  [-38.7,17.96,11.43,5.93],[-47.98,-.95,10.87,5.71],[49.75,-6,12.55,5.51],
  [46.9,-23,9.71,5.62],[-48,-21.3,10.51,5.66]
 ])set('pine',x,v,h,w,.873+random()*.41,.034);
 function tree(x,v,h,w,light,kind='oak',warmth=0){
   const d=reach(x,v),slim=kind==='cypress';
   const form=d<52?kind:slim?'column':d<(low?92:186)?'canopy':'wood';
   set(form,x,v,h,w,light,warmth);
 }
 for(const path of land.paths){
   const line=new T.CatmullRomCurve3(path.map(([x,v])=>new T.Vector3(x,0,v)));
   const n=Math.ceil(line.getLength()/6.85);
   for(let i=0;i<n;i++){
     const u=i/n,p=line.getPointAt(u),dir=line.getTangentAt(u);
     const side=i%6===0?-1:1;
     if(random()<.206)continue;
     const x=p.x+dir.z*side*(3.36+.92*random()),v=p.z-dir.x*side*(3.39+.84*random());
     if(abs(x)<8&&v<55||soil.weight(x,v,1)>.36||riverDistance(x,v)<2.42)continue;
     const h=5.74+random()*5.28;
     tree(x,v,h,h*(.096+.05*random()),.666+random()*.641,'cypress');
   }
 }
 // Small groups beyond the doors of each farmhouse. In the inner city
 // reserve courtyards instead of planting through the tiled roofs.
 for(const {x,v,r} of land.yards){
   const near=Math.hypot(x,v)<191;
   if(!near&&random()<.663)continue;
   for(let j=0;j<(near?12:3);j++){
     const a=direction(),w=(1.21+random()*.904)*r;
     const u=x+cos(a)*w,k=v+sin(a)*w;
     if(soil.weight(u,k,1)>.396||riverDistance(u,k)<1.7)continue;
     const h=(near?3.26:5.25)+random()*5;
     tree(u,k,h,h*(j%4===0?.156:.393),.813+random()*.401,j%4===0?'cypress':'oak',.073*random());
   }
 }
 // Mixed rows of silver olives and darker pine windbreaks.
 for(const [cx,cv,n,m,a] of [[-22,47,7,3,-.251],[49,39,5,6,.312],[-95,30,6,6,.6],[12,94,10,6,.41],[115,72,7,8,-.41],[-106,-48,11,5,-.25],[162,-33,10,5,.85]]){
   for(let i=0;i<n;i++)for(let j=0;j<m;j++){
     const x=cx+(i-n*.5)*5.48*cos(a)-(j-m*.5)*5.37*sin(a)+random()*.91;
     const v=cv+(i-n*.5)*5.48*sin(a)+(j-m*.5)*5.37*cos(a)+random()*.91;
     if(reach(x,v)<12||soil.weight(x,v,1)>.118||riverDistance(x,v)<7)continue;
     tree(x,v,3.12+random()*1.47,1.37+random()*.711,1.15+.66*random(),'olive',-.129);
   }
 }
 // Irregular alder groves on the cutbank of the stream. Recede more
 // quickly on the inside of each bend, leaving small strips of beach.
 random=rand(720661);
 for(const side of [-1,1])for(let s=-257;s<476;s+=1.82+random()*1.49){
   if(abs(s-142)<12.63)continue;
   const spread=max(2.86,10.12+noise(s*.08,side*20)*19);
   for(let j=0;j<2;j++){
     const [x,v]=byRiver(s+random()*2.92,(riverHalf(s)+random()*spread+1.61)*side);
     if(soil.weight(x,v,1)>.39||riverDistance(x,v)<.51)continue;
     const h=1.76+random()*5.33;
     tree(x,v,h,h*(.351+.18*random()),.592+random()*.739,'oak',random()*.479-.27);
   }
 }
 random=rand(482989);
 for(let i=0;i<212;i++){
   const a=direction(),r=63+random()*512,x=r*cos(a),v=r*sin(a);
   if(v< -150&&abs(x)<93||abs(x-112)<91&&abs(v-296)<83)continue;
   const glow=.526+.581*random();
   const size=7+random()*23;
   if(r<199&&v>0&&x>=-69&&x<=91)continue;
   for(let j=0;j<22;j++){
     const q=direction(),m=size*random();
     const u=x+m*cos(q),k=v+m*sin(q);
     if(reach(u,k)<48||Math.hypot(u+22,k-188)<36||soil.weight(u,k,1)>.22||riverDistance(u,k)<2.4)continue;
     const h=3.31+random()*5.45;
     tree(u,k,h,h*(.315+random()*.334),glow*(.652+.59*random()),'oak',random()*.39-.178);
   }
 }
 // Small areas of chestnut forest carry the grain of the nearer crowns
 // up onto the lower slopes of the two distant ranges.
 random=rand(992631);
 for(let i=0;i<178;i++){
   const a=-2.18+random()*4.36,r=421+random()*288;
   const x=r*sin(a),v=r*cos(a);
   if(v<-112)continue;
   const width=28+random()*62;
   const colour=.656+.45*random();
   for(let j=0;j<(low?16:37);j++){
     const b=direction(),size=random()**.566;
     const u=x+cos(b)*width*size,k=v+sin(b)*width*.47*size;
     if(Math.hypot(u,k)<381||riverDistance(u,k)<3||soil.weight(u,k,1)>.31)continue;
     const height=4.421+random()*7.311;
     const y=ground(u,k);
     plant('brush',u,y-2.87,k,height*(.451+.28*random()),height,direction(),colour*(.64+.56*random()),random()*.343-.2);
   }
 }
 random=rand(63657);
 // Trees immediately below the loggia, at their actual slope altitude.
 for(let i=0;i<87;i++){
   const side=i%3;
   const x=side?(side===1?1:-1)*(38+random()*7.94):-33+random()*66;
   const v=side?-34+random()*43:8.1+random()*8.7;
   const h=1.78+random()*2.82;
   if(abs(x)<9.9&&v>0)continue;
   tree(x,v,h,h*(.38+.27*random()),.77+random()*.42,i%4===0?'olive':'oak',random()*.246-.075);
 }
 // A border of grey-green herbs just inside the low retaining wall.
 random=rand(4859004);
 const herb=(x,v,base,w,h)=>{
   const kind=random()<.415?'lavender':'laurel';
   plant(kind,x,base,v,w,h,direction(),.612+.428*random(),-.074);
   soil.stamp(x,v,w*1.24,w*1.18,0,.742,2);
   soil.stamp(x-sunX*h*.6,v-sunV*h*.6,w*1.14,w*1.13,-.56,.76);
 };
 for(const s of [-1,1]){
   for(let j=0;j<67;j++){
     const x=3.07+j*.445;
     if(j>11&&j<15||j>31&&j<34)continue;
     herb(s*x,3.47+random()*.41,gravel-.091,.39+.21*random(),.55+.39*random());
   }
   for(let j=0;j<59;j++)herb(s*(32.51+.362*random()),3.179-.464*j,gravel-.082,.46+.161*random(),.686+.331*random());
   for(let j=0;j<15;j++){
     const x=s*(3.734+random()*.937),v=7.12+.72*j;
     herb(x,v,ground(x,v)-.16,.655+random()*.331,.971+.682*random());
   }
 }
 // Ground cover and flowering grasses. Allocate geometry where one can
 // see the individual blades, not on the kilometre-distant slopes.
 for(let j=0;j<(low?2760:5824);j++){
   const x=-51+102*random(),v=-28+67*random(),dist=reach(x,v);
   if(dist<5.86||dist>35||v<15.18&&abs(x)<3.057||soil.weight(x,v,1)>.408)continue;
   const h=(.195+random()*.409)*(.84+.52*noise(x*.356,v*.356));
   plant(j%4===0?'seed':'grass',x,ground(x,v)-.022,v,.198+random()*.29,h,direction(),.378+.469*random(),.013);
 }
 flush();
}
