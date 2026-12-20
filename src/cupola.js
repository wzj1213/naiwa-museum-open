import * as T from 'three';
import {canvas} from './base.js';
import {outerOrder,outerWindow} from './dome-exterior.js';
import {node,mesh,patch,box,cyl,ring,geo,paintTex,std,materials as M,maps,PI,TAU} from './fabric.js';

const {sin,cos,tan,abs,min,max,exp}=Math;
const drum=8.84, spring=14.32, span=8.69, rise=12.04;
const crown=1.84, finish=Math.acos(crown/span);
const bays=16, angle=TAU/bays;

// Profiles are read from the nave, working up from the underside of
// the cornice. The third coordinate is the shadow in each cut.
function band(root,mat,profile,segments=160,turns=11){
 const n=profile.length-1;
 const g=patch(segments,n,(u,v)=>{
   const a=u*TAU,[r,y,c=1]=profile[Math.round(v*n)];
   return [sin(a)*r,y,cos(a)*r,c,u*turns,v];
 },true);
 const o=mesh(root,g,mat);o.castShadow=false;
 return o;
}

function foundation(root,cx,cz){
 // Move continuously from the rectangular entablature to the round
 // crossing. The four distant corners turn into small concave vaults.
 const deck=patch(224,14,(u,v)=>{
   const t=TAU*u,x=sin(t),z=cos(t);
   const end=min((x>0?11.04-cx:11.04+cx)/abs(x),(z>0?14.04-cz:12.04+cz)/abs(z));
   const r=9.05+(end-9.05)*v;
   const h=9.265+.815*sin(PI*v)*min(1,(end-9.05)*.235);
   return [r*x,h,r*z,.688+.32*sin(PI*v),r*x*.2,r*z*.2];
 },true);
 mesh(root,deck,M.stucco);
 band(root,M.shell,[[9.2,9.28,.63],[8.99,9.218,.79],[8.94,9.146,.84],[8.77,9.128,.93],[8.73,9.102,.61],
  [8.72,9.049,.86],[8.633,9.026,.99],[8.59,9.068,.71],[8.545,9.127,.77],[8.548,9.616,.65],
  [8.49,9.684,.74],[8.435,9.692,.97],[8.38,9.762,.98],[8.306,9.794,.63],[8.267,9.815,.89],
  [8.224,9.91,.74],[8.144,9.93,.96],[8.128,10.02],[8.185,10.069,.95],[9.19,10.074,.66]]);
 band(root,M.gold,[[8.612,9.038],[8.595,9.07],[8.61,9.114]]);
 band(root,M.gold,[[8.308,9.79],[8.277,9.794],[8.269,9.838]]);
 band(root,M.brass,[[8.133,9.972],[8.123,9.973],[8.121,10.012]]);
 // Gold leaf on ultramarine. One full turn reads correctly from below.
 const paint=canvas(4096,96),ctx=paint.getContext('2d');
 ctx.fillStyle='#283f54';ctx.fillRect(0,0,paint.width,96);
 ctx.fillStyle='#f7cf87';ctx.font='560 57px Inscription,serif';
 ctx.textBaseline='middle';ctx.textAlign='center';
 const words=['MVSEVM SACRVM NAIWA','PAX INTRANTIBVS','LVMEN DE LVMINE','SALVS EXEVNTIBVS'];
 for(let i=0;i<4;i++){
   const a=1024*i;
   const main=words[i].split(''),dx=839/main.length;
   for(const [j,letter] of main.entries())ctx.fillText(letter,a+512+(j-(main.length-1)/2)*dx,50,dx*.93);
   for(const pen of [-1,1])for(const k of [0,1]){
     ctx.save();ctx.translate(a+512+pen*(457+18*k),48);ctx.rotate(.25*PI);
     ctx.fillRect(-3-k,-3-k,6+2*k,6+2*k);ctx.restore();
   }
 }
 const ink=paintTex(paint,true);
 const wordsMat=std(0xfff6de,.47,.17,{map:ink,emissiveMap:ink,emissive:0xffd889,emissiveIntensity:.63});
 const text=band(root,wordsMat,[[8.535,9.111],[8.535,9.64]],192,1);
 const uv=text.geometry.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setX(i,.625-uv.getX(i));
 for(const y of [9.12,9.623])band(root,M.gold,[[8.55,y-.025],[8.517,y-.012],[8.515,y+.007],[8.546,y+.022]]);
}

// Recessed leaded glazing. The glass sits behind a stone reveal with a
// real barrel intrados and cast radial mullions at the spring line.
function glazing(){
 const m=std(0xe1edf8,.31,.17,{side:T.DoubleSide});
 m.onBeforeCompile=s=>{
   s.vertexShader='varying vec2 pane;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n pane=uv;');
   s.fragmentShader='varying vec2 pane;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
     #include <emissivemap_fragment>
     vec2 leaf=(pane-.5)*vec2(5.2,8.5);
     vec2 hit=vec2(leaf.x+leaf.y,leaf.x-leaf.y);
     vec2 lead=abs(fract(hit+.5)-.5);
     vec2 thin=smoothstep(vec2(.008),.008+fwidth(hit),lead);
     float diamond=thin.x*thin.y;
     float rim=smoothstep(.0,.3,min(pane.x,1.-pane.x));
     vec3 glass=mix(vec3(2.12,2.01,1.68),vec3(3.52,4.01,4.95),rim);
     glass*=.78+.41*pane.y;
     if(!gl_FrontFacing){
       diffuseColor.rgb*=vec3(.169,.224,.415);
       glass=vec3(.081,.163,.23)+.14*rim;
     }
     totalEmissiveRadiance+=mix(glass,gl_FrontFacing?vec3(.194,.318,.724):vec3(.68,.412,.196),moonlight)*(.387+.613*diamond);
   `).replace('#include <opaque_fragment>',`
     #include <opaque_fragment>
     if(!gl_FrontFacing){
       // Variation in each piece of leaded glass breaks up the reflection
       // of the clouds. Reflections on the exterior never emit window light.
       vec2 paneId=floor(pane*vec2(3.,3.22));
       float bead=fract(dot(paneId,vec2(.348167,.76313))+.3171);
       float wobble=.0043*sin(dot(pane,vec2(42.1,76.11)));
       vec3 outward=normalize(N+vec3((bead-.5)*.033+wobble,.013*cos(52.*bead),-.007));
       vec3 view=reflect(-V,outward);
       vec3 cloud=skyRadiance(view,1.68,skyTime);
       vec3 mirror=mix(vec3(.008,.018,.025),vec3(.031,.049,.074),bead);
       mirror+=min(vec3(2.21),cloud)*vec3(.097,.137,.16)*(.472+F*1.933);
       mirror+=vec3(1.64,1.76,1.89)*pow(max(0.,dot(view,sunlight)),388.);
       vec3 nightPane=vec3(.724,.337,.094)*(.53+.69*bead)*(.717+.28*rim);
       vec3 tint=mix(mirror,nightPane,moonlight);
       gl_FragColor.rgb=tint*mix(.91+.09*diamond,.292+.708*diamond,moonlight)*(.372+.628*smoothstep(.0,.39,rim));
     }
   `);
 };
 return m;
}

function clerestory(p,glass){
 const w=drum*tan(angle*.5),r=.887,y=12.443,bottom=10.13,top=13.71;
 const section=(u,R)=>{
   const i=Math.round(u*30);
   if(!i||i===30)return [i?-R:R,bottom];
   const t=PI*(i-1)/28;
   return [R*cos(t),y+R*sin(t)];
 };
 // The spandrels have genuine voids. Seen obliquely, the outer
 // sill and the bevel stay fixed to the masonry.
 mesh(p,geo('highSpandrel',()=>patch(28,4,(u,v)=>{
   const a=PI*u;
   const h=y+r*sin(a);
   return [r*cos(a),h+(top-h)*v,0,.703+.293*sin(PI*v),u,v];
 },true)),M.shell);
 for(const s of [-1,1]){
   box(p,M.stone,(w+r)*s/2,(bottom+top)/2,-.206,w-r+.013,top-bottom,.412);
 }
 mesh(p,geo('highWindowReveal',()=>patch(30,2,(u,v)=>{
   const [x,h]=section(u,r+.154*v);
   return [x,h,.027-.446*v,.79+.303*v,u*2.91,v*.18];
 })),M.shell);
 const rim=[[0,.015,.81],[.026,.104,.96],[.059,.112,.79],[.08,.058,.55],[.115,.052,.91],
  [.161,.069,.94],[.174,.061,.62],[.208,.033,.81],[.223,-.004,.72]];
 mesh(p,geo('highWindowMoulding',()=>patch(30,rim.length-1,(u,v)=>{
   const [d,z,ao]=rim[Math.round(v*(rim.length-1))],[x,h]=section(u,r+d);
   return [x,h,z,ao,u*3,v*.17];
 },true)),M.shell);
 mesh(p,geo('highGlass',()=>patch(32,2,(u,v)=>{
   const t=PI*u,x=1.059*cos(t),h=y+1.06*sin(t);
   return [x,bottom+(h-bottom)*v,-.392,1,.5+.47*x,(h-bottom)*v/3.372];
 },true)),glass);
 // The fanlight and two side lights form one window.
 for(const level of [11.25,y])box(p,M.bronze,0,level,-.32,2.046,.042,.061);
 for(const x of [-.325,.325])box(p,M.ledge,x,(y+bottom)/2,-.30,.065,y-bottom,.093);
 for(let j=1;j<6;j++){
   const a=j*PI/6;
   box(p,M.brass,.496*cos(a),y+.496*sin(a),-.314,.992,.037,.044).rotation.z=a;
 }
 ring(p,M.brass,0,y,-.29,.296,.025,PI,23);
 box(p,M.ledge,0,10.106,0,w*2,.196,.662);
 box(p,M.white,0,10.24,.013,2.381,.114,.455);
 box(p,M.gold,0,10.277,.241,2.381,.02,.018).castShadow=false;
 outerWindow(p,w,y,bottom);
 box(p,M.brass,0,13.413,.092,.304,.183,.162);
 box(p,M.stone,0,13.432,.122,.228,.284,.218);
 // Fluted marble colonnettes at the corners of the drum.
 const x=-w+.045;
 box(p,M.ledge,x,11.887,.058,.717,3.734,.387);
 const pier=geo('highPilaster',()=>patch(80,5,(u,v)=>{
   const a=TAU*u,k=.286*(1.-.046*sin(10*a)**2*sin(PI*v)**.26)*(1.-.073*v);
   return [sin(a)*k,2.816*v,cos(a)*k,(.906+.094*cos(a*20))*(.74+.26*sin(PI*v)),u,v];
 }));
 mesh(p,pier,M.shell,x,10.419,.245);
 for(const [h,rt,rb,height,m] of [[10.27,.415,.423,.261,M.white],[10.419,.342,.382,.092,M.ledge],
  [10.511,.283,.325,.051,M.brass],[13.153,.297,.291,.058,M.gold],[13.308,.435,.283,.265,M.white],[13.47,.463,.456,.079,M.ledge]]){
    cyl(p,m,x,h,.241,rt,rb,height,24).castShadow=false;
 }
}


function balcony(p){
 // A balustrade stands a half-metre clear of the drum. The turned
 // spindles are a single instanced profile, also used along the rear.
 const baluster=geo('highBaluster',()=>{
   const rim=[[.094,0],[.094,.048],[.069,.066],[.083,.099],[.074,.151],[.041,.229],[.04,.284],[.067,.324],[.071,.35]];
   return patch(8,rim.length-1,(u,v)=>{
     const [r,y]=rim[Math.round(v*(rim.length-1))];
     return [r*cos(TAU*u),y,r*sin(TAU*u),.74+.22*sin(PI*v)];
   },true);
 });
 for(let i=-4;i<=4;i++){
   const a=angle*i/10;
   mesh(p,baluster,M.shell,8.263*sin(a),10.03,8.263*(1.-cos(a)));
 }
 box(p,M.ledge,-1.61,10.224,.143,.29,.477,.326);
 box(p,M.white,-1.61,10.443,.143,.35,.099,.356);
}

function vaultPoint(t,offset=0){
 const a=t*finish;
 const x=span*cos(a),h=spring+rise*sin(a);
 // Tangency at the ledger. All archivolt profiles follow the same ellipse.
 return [x-offset*cos(a),h-offset*sin(a)];
}
// There is a second shell over the frescoes. The air space grows
// towards midspan and closes again at the base of the lantern.
function roofPoint(v,offset){
 const [r,h]=vaultPoint(v,offset);
 const gap=sin(PI*v)**2;
 return [r+.77*gap,h+.339*gap];
}
function paintings(p){
 const frescos=[maps.canticle,maps.fresco].map(tex=>{
   const m=std(0xfff7ec,.861,0,{map:tex,vertexColors:true,side:T.DoubleSide,emissiveMap:tex,emissive:0xffffff});
   m.onBeforeCompile=s=>{
     s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`
       #include <emissivemap_fragment>
       float topWash=smoothstep(15.,24.8,place.y);
       vec3 pigment=totalEmissiveRadiance;
       totalEmissiveRadiance*=vColor.rgb*mix(vec3(.579,.587,.528),vec3(.19,.197,.294),moonlight)*(.98+.26*topWash);
       totalEmissiveRadiance*=.875+.224*pigment;
     `);
   };
   return m;
 });
 for(let j=0;j<8;j++){
   const figure=(j%2)===0;
   const n=j>>1;
   const sail=patch(28,36,(u,v)=>{
     // Map height to meridian distance. Keep the faces below the point
     // where the taper of the vault would distort their proportions.
     const t=PI-j*PI/4-(u-.5)*PI/4;
     const [r,h]=vaultPoint(v);
     const k=exp(-min(u,1.-u)*26.)*.35+.28*exp(-32*v)+.33*exp(-24*(1-v));
     const vPaint=1.-(1.-v)**1.725;
     const left=[0,.248,.495,.747][n];
     const texX=figure?left+u*.248:(n%2?.695:.006)+u*.299;
     const texY=figure?vPaint:n<2?v:1.-v;
     return [r*sin(t),h,r*cos(t),1.-k,texX,texY];
   });
   mesh(p,sail,frescos[figure?0:1]);
 }
 // Stone ribs are separately modelled and narrow naturally toward
 // the eye. A raised gold wire on either side catches the high sun.
 function rib(material,profile){
   const g=patch(profile.length-1,37,(u,v)=>{
     const [w,depth,c=1]=profile[Math.round(u*(profile.length-1))];
     const [r,h]=vaultPoint(v,depth*(1-.46*v));
     const a=w*(1.-.67*v)/r;
     return [r*sin(a),h,-r*cos(a),c,u*.26,v*4.35];
   });
   for(let j=0;j<8;j++)mesh(node(p,0,0,0,PI*(j+.5)/4),g,material).castShadow=false;
 }
 const edge=[[0,.206],[.107,.191,.92],[.139,.15,.78],[.15,.133,.62],[.198,.117,.93],[.218,.099,.62],[.263,.112,.83],[.278,.081,.94],[.307,.026,.57],[.325,-.025,.64]];
 rib(M.shell,[...edge.slice(1).reverse().map(([w,...t])=>[-w,...t]),...edge]);
 rib(M.gold,[[-.051,.199],[-.039,.223],[0,.229],[.039,.223],[.051,.199]]);
 const bead=[[.232,.111],[.239,.141],[.266,.146],[.274,.117],[.279,.084]];
 rib(M.brass,bead);rib(M.brass,bead.map(([x,y])=>[-x,y]).reverse());
 // A roof over the painted intrados, visible from the fountain terrace.
 const sheath=patch(256,48,(u,v)=>{
   const [r,y]=roofPoint(v,-.31);
   const radius=r+.0042*sin(PI*v)*cos(TAU*u*64);
   return [sin(TAU*u)*radius,y,cos(TAU*u)*radius,1,u,v];
 });
 const copper=M.copper;
 mesh(p,sheath,copper).castShadow=false;
 // Lead battens and two slight arrises at the edges of each stone rib.
 const cap=[[-1.,0,.54],[-.94,.067,.839],[-.82,.101,1.],[-.72,.108,.78],[-.635,.075,.693],
   [-.46,.142,.848],[0.,.163,1.], [.46,.142,.848],[.635,.075,.693],[.72,.108,.78],[.82,.101,1.],[.94,.067,.839],[1.,0,.54]];
 const g=geo('upperMeridian',()=>patch(cap.length-1,34,(u,v)=>{
   const [w,extra,c]=cap[Math.round(u*(cap.length-1))];
   const [r,h]=roofPoint(v,-.351-extra*(1.-.28*v));
   const a=.022*w;
   return [sin(a)*r,h,cos(a)*r,c];
 }));
 // The rolled joints stand clear of the roof, so each meridian catches
 // a narrow highlight, followed by its own small cast shadow.
 const h=geo('copperBatten',()=>patch(5,38,(u,v)=>{
   const [offset,thickness]=[[-1,0],[-.62,.036],[-.49,.048],[.49,.048],[.62,.036],[1,0]][Math.round(5*u)];
   const [r,y]=roofPoint(v,-.307-thickness);
   const a=.00261*offset;
   return [sin(a)*r,y,cos(a)*r];
 }));
 for(let j=0;j<64;j++){
   const frame=node(p,0,0,0,TAU*j/64);
   if(j%8===0)mesh(frame,g,M.dressed).castShadow=false;
   else mesh(frame,h,M.roofRib).castShadow=false;
 }
 return copper;
}

function lantern(root,copper){
 const y=spring+rise*sin(finish);
 const p=node(root,0,y,0);
 band(p,M.shell,[[2.61,.021,.75],[2.45,-.217,.61],[2.4,-.224],[2.372,-.296,.83],[2.316,-.301,.93],
   [2.273,-.242,.73],[2.242,-.26,.94],[2.17,-.298],[2.153,-.344,.72],[1.994,-.383,.85],
   [1.898,-.335],[1.82,-.31,.86],[1.81,-.259],[1.744,-.2,.62],[1.67,-.12],[1.62,.031,.84],
   [1.62,.163,.97],[1.592,.19,.69],[1.555,.26],[1.555,.382,.93],[2.07,.396,.82],[2.16,.28,.92],[2.16,.113,.86]]);
 band(p,M.gold,[[2.224,-.277],[2.218,-.293],[2.148,-.349]]);
 band(p,M.gold,[[1.947,-.37],[1.887,-.362],[1.823,-.326],[1.809,-.304]]);
 band(p,M.brass,[[1.625,.025],[1.608,.045],[1.608,.099],[1.624,.118]]);
 for(let i=0;i<8;i++){
   const a=PI*(i+.5)/4,q=node(p,sin(a)*1.76,0,cos(a)*1.76,a);
   cyl(q,M.white,0,1.312,0,.142,.177,1.944,16);
   for(const h of [.459,2.193]){
     cyl(q,M.ledge,0,h,0,.239,.239,.173,16);
     cyl(q,M.brass,0,h+.121*(h<1?1:-1),0,.186,.186,.064,16);
   }
 }
 band(p,M.shell,[[2.04,2.231],[1.629,2.181,.71],[1.532,2.217],[1.509,2.341,.89],[1.593,2.422,.79],
  [1.51,2.65,.95],[1.253,3.081,.81],[1.075,3.238,.92],[1.052,3.32,.93],[1.024,3.49,.76]]);
 band(p,M.gold,[[1.539,2.247],[1.49,2.287],[1.49,2.364],[1.509,2.389]]);
 // The eye remains open to the moving sky. Day and night use the same
 // geometry, seen from above as well as through the lantern.
 band(p,copper,[[1.021,3.484],[1.133,3.493],[1.23,3.351],[1.53,3.123],[1.791,2.831],[1.916,2.566],[2.067,2.432],[2.063,2.225]],96,.21);
}

export function cupola(world,cx,cz){
 const p=node(world,cx,0,cz);
 foundation(p,cx,cz);
 const glass=glazing();
 for(let i=0;i<bays;i++){
   const bay=node(p,0,0,0,i*angle);
   clerestory(node(bay,0,0,-drum),glass);
   balcony(node(bay,0,0,-8.263));
 }
 band(p,M.shell,[[8.386,10.362],[8.21,10.355,.72],[8.176,10.393,.96],[8.176,10.439],[8.221,10.466,.86],[8.39,10.459]]);
 band(p,M.shell,[[9.19,13.447,.7],[8.512,13.456,.88],[8.451,13.49],[8.435,13.55,.7],[8.342,13.593,.86],
   [8.312,13.643],[8.32,13.704,.7],[8.225,13.76,.92],[8.225,13.892],[8.187,13.928,.71],
   [8.162,14.032],[8.25,14.076,.94],[8.494,14.07,.74],[8.625,14.165,.82],[8.642,14.343,.68],
   [9.052,14.345],[9.144,14.093,.85],[9.172,13.44,.77]]);
 band(p,M.gold,[[8.325,13.619],[8.293,13.63],[8.295,13.671],[8.328,13.685]]);
 band(p,M.gold,[[8.186,13.949],[8.153,13.972],[8.151,14.013],[8.175,14.024]]);
 // Deeply recessed, evenly spaced dentils are legible at a grazing angle.
 for(let i=0;i<112;i++){
   const a=i*TAU/112;
   box(p,M.ledge,sin(a)*8.346,13.606,cos(a)*8.346,.196,.179,.327).rotation.y=a;
 }
 outerOrder(p,bays,band);
 const copper=paintings(p);
 lantern(p,copper);
}
