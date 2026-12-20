import {PI,ground} from './land.js';

// The museum sits on two courses of retaining walls. The lower service
// terrace is visible from the parapet, including on the way up from a jump.
export const gravel=-4.087;
function urnLight(m,[x,y,v]){
 const bronze=0x8b6945,gold=0xb18d51;
 const {taper,box}=m;
 function ring(h,a,b,d,c,finish=4){taper(x,y+h,v,a,b,d,12,c,finish)}
 ring(.903,.235,.226,.084,bronze);
 ring(.981,.181,.093,.189,gold);
 ring(1.157,.113,.214,.071,bronze);
 ring(1.217,.173,.223,.354,0xffdd99,7);
 for(const a of [-.131,.131])for(const b of [-.134,.134]){
   box(x+a,y+1.206,v+b,.024,.377,.024,bronze,4);
 }
 ring(1.568,.261,.235,.046,bronze);
 ring(1.614,.248,.093,.138,bronze);
 ring(1.745,.082,.026,.126,gold);
}
export function terraces(m,soil){
 const {box,quad,frame,taper,flush}=m;
 const lime=0xc4aa84,travertine=0xdcceb3,edge=0xf5e4bf,foot=0x93826c;
 box(0,-7.741,-30,59.02,7.682,60.91,lime);
 for(const [y,height,width,col] of [[-3.432,.43,.56,foot],[-3.012,.114,.376,edge],[-.941,.591,.185,travertine],[-.366,.148,.389,foot],[-.22,.199,.566,travertine]]){
   box(0,y,-30,58.98+width,height,60.93+width,col);
 }
 box(0,-11.88,-30,67.46,7.624,69.46,foot);
 box(0,gravel-.58,-30,67.582,.532,69.582,travertine);
 const surface=frame(0,gravel,-30);
 quad(surface(-33.77,0,34.77),surface(33.77,0,34.77),surface(33.77,0,-34.77),surface(-33.77,0,-34.77),0xbda478,8);
 function coping(x,v,w,a){
   const q=frame(x,gravel,v,a);
   for(const [y,height,width,col] of [[-.22,.379,.68,foot],[.148,.367,.495,lime],[.51,.067,.526,foot],[.57,.109,.71,edge]]){
     box(...q(0,y,0),w,height,width,col,0,a);
   }
   const blocks=Math.max(1,Math.round(w/6.945));
   for(let j=0;j<=blocks;j++){
     const p=(y,z=0)=>q((j/blocks-.5)*w,y,z);
     const [u,,r]=p(0,-.344);
     box(...p(0),.74,.791,.831,travertine,0,a);
     box(...p(.788),.88,.14,.921,edge,0,a);
     soil.stamp(u,r,.827,.682,a,.74);
     if(j>0&&j<blocks&&j%2===0){
       urnLight(m,p(0));
     }
   }
   for(let i=-w/2;i<w/2;i+=.481){
     const [u,,r]=q(i,0,-.147);
     soil.stamp(u,r,.768,.76,a,.834,0,.822);
   }
 }
 const width=31.21;
 for(const dir of [-1,1]){
   coping((33.52-width/2)*dir,4.516,width,0);
   coping(33.52*dir,-30,69.033,dir===1?-PI/2:PI/2);
 }
 flush('Travertine garden terrace');
 // Stone steps down to the lawn and gravel track. Side walls follow
 // the pitch of the flight. Every step clears the true terrain.
 const start=4.461,end=14.88,steps=45,length=end-start;
 const lower=ground(0,end)+.21;
 const stair=(t,x,y)=>[x,gravel+(lower-gravel)*t+y,start+t*length];
 for(let i=0;i<steps;i++){
   const t=i/steps,w=length/steps;
   const [x,y,v]=stair(t,0,0);
   box(x,y-1.937,v+w*.51,4.63,1.942,w+.013,travertine);
   box(x,y-.072,v+w*.964,4.63,.083,.063,edge);
 }
 for(const s of [-1,1]){
   const rail=(t,w,y)=>stair(t,s*(2.533+w),y);
   for(const a of [-.23,.23]){
     quad(rail(0,a,-3.311),rail(1,a,-3.311),rail(1,a,.611),rail(0,a,.611),lime);
     quad(rail(0,a*1.32,.581),rail(1,a*1.32,.581),rail(1,a*1.32,.718),rail(0,a*1.32,.718),edge);
   }
   quad(rail(0,-.304,.717),rail(1,-.304,.717),rail(1,.304,.717),rail(0,.304,.717),travertine);
   for(let j=1;j<=3;j++){
     const [x,y,v]=rail(j/3,0,0);
     box(x,y-2.07,v,.83,2.957,.83,travertine);
     box(x,y+.817,v,.974,.13,.942,edge);
     if(j!==2)urnLight(m,[x,y+.09,v]);
     taper(x,y+1.25,v,.19,.21,.322,8,0xffce6c,7);
     taper(x,y+1.57,v,.242,.011,.192,8,foot);
     soil.stamp(x,v,1.1,1.1,0,.862);
   }
 }
 for(const dir of [-1,1])for(let v=4.5;v<15;v+=.417)soil.stamp(dir*2.688,v,1.35,1.29,0,.87);
 soil.path([[0,14.38],[0,18.17],[.95,21.54],[3.11,24.21],[4.44,28.37]],2.127,.968);
 flush('Stairs to the olive grove');
}
