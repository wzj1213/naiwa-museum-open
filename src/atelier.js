// The gallery and the turntable share these carvings. Coordinates below
// are local to a three-unit standing figure, facing +Z.
import * as T from 'three';
import {materials as M,maps,V,TAU,PI,patch,geo,node,mesh,cyl,line,ball,box,ring,sweep,std,plain} from './fabric.js';
import {weldSeam} from './sculpture.js';
const {sin,cos,abs,sqrt,max,min,pow,exp}=Math;
const spline=pts=>new T.CatmullRomCurve3(pts.map(a=>V(...a)),false,'catmullrom',.43);
const hoop=(p,m,y,r,t,n=56)=>{const o=ring(p,m,0,y,0,r,t,TAU,n);o.rotation.x=PI/2;return o};
let palette;
function patina(c,roughness,metalness,texture,finish){
 const m=std(c,roughness,metalness,{map:texture,side:T.DoubleSide,vertexColors:true});
 m.userData.finish=finish;
 m.userData.cast=true;
 return m;
}
function pigments(){
 const iris=std(0x657b49,.28,.28),eye=std(0x201612,.19,.34),lip=std(0x53382a,.6,.12);
 iris.userData.gem='iris';eye.userData.gem='onyx';
 const light=plain(0xfffae5);light.color.setScalar(2.1);
 const agate=std(0x254452,.22,.57);
 const brass=patina(0xa96e40,.358,.739,maps.ivory,'brass');
 const dark=patina(0x47605b,.408,.661,maps.ivory,'brass');
 const pale=patina(0xfff4db,.337,.007,maps.ivory,'sculpture');
 const pearl=patina(0xfffdfa,.283,.009,maps.ivory,'sculpture');
 return {iris,eye,lip,light,agate,brass,dark,pale,pearl};
}
// Vertex-coloured materials need the white multiplier on the round parts
// as well as the sculpted meshes, even when they merge into one draw.
function oval(p,m,x,y,z,a,b=a,c=a,n=16){
 const g=geo('polished'+n,()=>{
   const g=new T.SphereGeometry(1,n,Math.max(6,n>>1));
   g.setAttribute('color',new T.BufferAttribute(new Float32Array(3*g.attributes.position.count).fill(1),3));
   return g;
 });
 const o=mesh(p,g,m,x,y,z);o.scale.set(a,b,c);return o;
}
// An elliptical cross-section along a curved centreline. Keep the knots
// at the joints, so a narrow wrist remains in place on a bent arm.
function limb(p,m,knots,slices=22,seg=14,flat=1){
 const curve=spline(knots),frames=curve.computeFrenetFrames(slices,false);
 const g=patch(seg,slices,(u,v)=>{
   const i=Math.round(v*slices),a=TAU*u,f=v*(knots.length-1),k=Math.min(knots.length-2,Math.floor(f)),t=f-k;
   const l=knots[k][3],h=knots[k+1][3];
   const a0=(h-knots[max(0,k-1)][3])*.4,b0=(knots[min(knots.length-1,k+2)][3]-l)*.4;
   const width=max(.00025,l+(h-l)*t*t*(3-2*t)+a0*t*(1-t)**2-b0*t*t*(1-t));
   const q=curve.getPoint(v).addScaledVector(frames.normals[i],width*cos(a)).addScaledVector(frames.binormals[i],width*flat*sin(a));
   return [q.x,q.y,q.z,.73+.245*pow(sin(v*PI),.53),u,v];
 });
 return mesh(p,weldSeam(g,seg,slices),m);
}
function torso(p,m,closed){
 const outline=spline([[.001,.01,0],[.34,.033,.007],[.645,.186,.02],[.8,.494,.032],
   [.825,.789,.021],[.747,1.122,0],[.607,1.476,.027],[.505,1.791,.061],
   [.466,1.963,.078],[.402,2.091,.095],[.28,2.184,.109],[.129,2.221,.115],[.001,2.228,.116]]);
 const n=68,h=48;
 const g=geo('torso',()=>weldSeam(patch(n,h,(u,v)=>{
   const {x:r,y,z}=outline.getPoint(v),a=TAU*u,k=cos(a);
   const snout=.071*exp(-((y-1.79)**2)/.012)*max(k,0)**5;
   const waist=1-.173*exp(-((y-1.4)**2)/.043)*sin(a)**4-.344*exp(-y*4.3);
   const eye=exp(-((y-1.988)**2)/.021)*exp(-((abs(sin(a))-.55)**2)/.051)*max(0,k);
   return [r*sin(a),y,z+r*.912*k+snout,(waist-.46*eye)*(.945+.053*k),u*2,v*2.2];
 }),n,h));
 mesh(p,g,m);
 for(const s of [-1,1]){
   const q=node(p,s*.258,1.998,.422,.584*s);q.rotation.x=-.344;
   oval(q,m,0,.003,0,.147,.137,.069,20);
   if(closed){
     sweep(q,palette.lip,[[-.1,-.007,.043],[0,-.029,.066],[.1,-.007,.043]],.009,13,6);
     continue;
   }
   ball(q,palette.iris,0,0,.02,.136,.122,.063,28);
   ball(q,palette.eye,-s*.01,.008,.062,.09,.088,.048,24);
   ball(q,palette.light,-.034,.042,.103,.012,.012,.006,9);
   ball(q,palette.light,.027,.012,.108,.005,.005,.003,8);
 }
 limb(p,palette.lip,[[-.187,1.78,.515,.002],[-.14,1.792,.559,.01],[0,1.799,.596,.013],[.14,1.792,.559,.01],[.187,1.78,.515,.002]],18,8);
}
function hand(p,m,s,wrist,direction,roll,hold){
 const q=node(p,...wrist);
 q.quaternion.setFromUnitVectors(V(0,1,0),V(...direction).normalize());
 q.rotateY(roll||0);
 oval(q,m,0,.097,0,.122,.146,.076,18);
 for(let j=0;j<4;j++){
   const x=(j-1.5)*s*.052,length=[.173,.193,.172,.145][j],spread=hold?1.01:1.36;
   const arc=hold?.105:.019+j*.009;
   const g=node(q,x,.151,.005);g.rotation.z=-x*(spread-1)*4.5;
   limb(g,m,[[0,-.02,0,.029],[0,.037,.003,.031],[.004,length*.58,.012+arc*.32,.026],
     [0,length*(hold?.615:.919),arc,.024],[-.006,length*(hold?.43:1.02),arc+.024,.014],[0,length*(hold?.35:1.045),arc+.026,.002]],10,7);
 }
 limb(q,m,[[-.079*s,.052,.006,.035],[-.119*s,.112,.038,.044],[-.131*s,.155,.086,.036],[-(hold?.074:.129)*s,.19,.112,.028],[-(hold?.05:.109)*s,.196,.129,.003]],12,8);
 return q;
}
function arm(p,m,s,elbow,wrist,dir,roll=0,hold=false){
 const a=V(.488*s,1.396,.02),b=V(...elbow),c=V(...wrist);
 const knot=(q,r)=>[...q.toArray(),r],mid=(a,b,t,r)=>knot(a.clone().lerp(b,t),r);
 limb(p,m,[knot(a,.156),mid(a,b,.26,.224),mid(a,b,.69,.192),knot(b,.161),mid(b,c,.29,.157),mid(b,c,.75,.111),knot(c,.086),knot(c.addScaledVector(V(...dir).normalize(),.082),.035)],27,16);
 return hand(p,m,s,wrist,dir,roll,hold);
}
function step(p,m,s,knee,ankle,turn=s*.16,point=0){
 const a=V(.347*s,.327,-.019),b=V(...knee),c=V(...ankle);
 const pt=(a,b,k,r)=>[...a.clone().lerp(b,k).toArray(),r];
 limb(p,m,[pt(a,b,0,.241),pt(a,b,.29,.306),pt(a,b,.7,.242),pt(a,b,1,.177),pt(b,c,.29,.172),pt(b,c,.84,.108),pt(b,c,1,.094)],24,16);
 const foot=node(p,...ankle,turn);foot.rotation.x=point;
 oval(foot,m,0,-.036,.073,.128,.105,.234);
 for(let i=-1;i<=1;i++){
   oval(foot,m,s*i*.076,-.069,.238-abs(i)*.023,.054,.069,.11-i*.012,10);
 }
}
// A few broad pleats read as cloth at a distance. Two thin gold seams
// follow the actual hem instead of a horizontal disc.
function skirt(p,m,len,spin){
 const n=96,h=16;
 function point(u,v){
   const a=TAU*u,twist=a+.476*v*spin;
   const fold=sin(13*twist)+.54*cos(9*twist)+.374*sin(6*twist);
   const hem=spin*(.119*sin(a*3+.4)-.171*cos(a))+.061*sin(4*twist);
   const r=.869+v*(.032+.217*spin)+(.006+.037*v)*fold+.046*sin(v*PI);
   return [r*sin(a),.949-.103*cos(a)-.097*sin(a)-v*(len+hem),r*.914*cos(a)+.022,(.831+.12*fold)*(.824+.18*v)];
 }
 mesh(p,weldSeam(patch(n,h,point,true),n,h),m);
 for(const v of [0,.933,.988])sweep(p,M.gold,Array.from({length:81},(_,i)=>point(i/80,v)),v===0?.023:.012,96,6);
}
function laurel(p,x,y,z,angle,rise=.77){
 const q=node(p,x,y,z);q.rotation.z=angle;
 sweep(q,M.brass,[[0,-.13,0],[.038,rise*.4,0],[0,rise,0]],.014,12,6);
 for(let j=0;j<7;j++)for(const s of [-1,1]){
   const h=rise*(.14+j*.135),w=.094-.006*j;
   const o=ball(q,M.gold,.032+.057*s,h,.005,.034,w,.014,10);
   o.rotation.z=-s*(.93-j*.08);o.rotation.x=.23*s;
 }
}
function crown(p){
 const t=hoop(p,M.brass,2.109,.387,.018);t.scale.y=.96;t.position.z=.084;
 for(let j=0;j<24;j++){
   const a=TAU*j/24,o=node(p,.401*sin(a),2.143,.084+.371*cos(a),a);
   ball(o,M.gold,0,0,0,.113,.036,.018,10).rotation.z=.449*(j>12?-1:1);
 }
}
function wings(q,span=1){
 const p=node(q,0,0,-.21);p.scale.x=span;
 for(const s of [-1,1]){
   limb(p,M.quill,[[s*.29,1.19,-.03,.127],[s*.7,1.591,-.126,.196],[s*1.171,1.755,-.274,.118],[s*1.719,1.989,-.453,.077],[s*2.102,2.369,-.511,.004]],21,10);
   for(let tier=0;tier<3;tier++){
     const count=13-tier;
     for(let j=0;j<count;j++){
       const t=(j+.37*tier)/(count-1+.37*tier),w=.109-.009*tier;
       const x=.337+t*.791,y=1.33+t*.387;
       const dx=.236+.837*sin(t*PI*.49),dy=-1.082+1.703*t**1.39;
       const g=patch(8,11,(u,v)=>{
         const a=u*TAU,b=v*(1-tier*.284),k=sin(b*PI);
         const width=w*max(0,sin(v**.76*PI))**.68;
         const size=Math.hypot(dx,dy),h=(cos(a)+.15)*width/size;
         return [s*(x+b*dx-.082*k-dy*h),y+b*dy+.073*k+dx*h,-.127-.235*t-.195*b+.089*tier+width*(sin(a)*.414-.274*cos(a)),.704+.232*v+.067*abs(sin(a))**8];
       },s<0);
       mesh(p,weldSeam(g,8,11),M.quill).castShadow=false;
     }
   }
 }
}

function trumpet(p){
 const q=node(p,.038,1.787,.574);
 q.rotation.y=-.416;q.rotation.x=-.253;
 const g=patch(32,18,(u,v)=>{
   const r=.039+.026*v+.243*v**7;
   return [r*sin(u*TAU),r*cos(u*TAU),v*1.446,.812+.182*v];
 });
 const mat=M.gold.clone();mat.side=T.DoubleSide;
 mesh(q,g,mat);
 for(const [z,r] of [[.025,.065],[.32,.064],[.97,.093],[1.446,.31]])ring(q,M.gold,0,0,z,r,.016);
 sweep(q,M.brass,[[0,0,.235],[0,-.18,.159],[0,-.286,.337],[0,-.286,.773],[0,-.175,.956],[0,0,.9]],.04,24,9);
}
function lantern(p){
 const o=node(p,-.99,2.016,.766);
 ring(o,M.gold,0,-.166,0,.157,.022);
 for(const [r,t,y] of [[.064,.255,-.377],[.249,.264,-.436],[.207,.267,-.859],[.194,.038,-.933]])
   cyl(o,M.brass,0,y,0,r,t,.093,8);
 for(let j=0;j<8;j++){
   const a=TAU*j/8;
   line(o,M.gold,V(sin(a)*.225,-.443,cos(a)*.225),V(sin(a)*.183,-.863,cos(a)*.183),.016,6);
 }
 cyl(o,M.lampGlass,0,-.644,0,.225,.178,.422,8,true);
 ball(o,M.candle,0,-.672,0,.094,.142,.094);
 const lamp=node(o,0,-.664,0);
 for(let j=0;j<2;j++){
    const glow=mesh(lamp,geo('lantern-glow',()=>new T.PlaneGeometry(1.911,1.911)),M.lampGlow);glow.rotation.y=j*PI/2;
 }
}
function lyre(p){
 const a=node(p,-.064,.514,.921,-.05);a.rotation.z=-.104;

 for(const s of [-1,1]){
   const cap=node(a,.611*s,.979,0);
   ring(cap,M.gold,0,0,0,.103,.052);
   ball(cap,M.brass,0,0,.026,.045);
   limb(a,M.gold,[[0,.022,0,.078],[s*.463,.019,0,.098],[s*.618,.267,0,.082],[s*.526,.66,0,.061],[s*.511,.944,0,.069]],18,12);
 }
 line(a,M.brass,V(-.621,.871,0),V(.62,.871,0),.042);
 for(let k=-4;k<=4;k++){
   line(a,M.gold,V(.065*k,0,0),V(.094*k,.889,0),.008,6);
   ball(a,M.gold,k*.094,.898,0,.028,.062,.028,9);
 }
 ball(a,M.gold,0,.079,0,.611,.212,.099,26);
 for(const r of [.13,.166])ring(a,M.brass,0,.084,.095,r,.013);
}
function shield(p){
 const q=node(p,.734,.813,.815,.465);
 const plate=mesh(q,geo('shield',()=>patch(54,12,(u,v)=>{
   const a=TAU*u,r=.719*v;
   return [sin(a)*r,cos(a)*r,.169*(1-v*v),1-.14*v];
 })),palette.dark);
 plate.castShadow=false;
 for(const [r,z] of [[.719,0],[.661,.025],[.449,.107],[.143,.163]])ring(q,M.gold,0,0,z,r,.021);
 for(let i=0;i<24;i++){
   const a=i*TAU/24;
   ball(q,M.brass,sin(a)*.59,cos(a)*.59,.054,.041,.041,.038,9);
   const r=i%2?.305:.366;
   line(q,M.brass,V(.123*sin(a),.123*cos(a),.165),V(r*sin(a),r*cos(a),.126),.036,6,.004);
 }
 ball(q,M.gold,0,0,.154,.138,.138,.097);
 line(p,M.brass,V(-.954,-.834,.42),V(-.952,2.303,.51),.047,10);
 const blade=ball(p,M.gold,-.953,2.461,.515,.123,.282,.049,13);
 blade.rotation.y=-.36;
}
function balance(p){
 const q=node(p,-1.18,2.036,.633);
 ring(q,M.brass,0,-.123,0,.132,.019);
 cyl(q,M.gold,0,-.284,0,.043,.018,.211,8);
 line(q,M.brass,V(-.565,-.317,0),V(.565,-.317,0),.023);
 ball(q,M.gold,0,-.317,0,.053);
 for(const s of [-1,1]){
   const a=node(q,s*.51,-.317,0);
   for(let j=0;j<3;j++){
     const k=TAU*j/3;
     line(a,M.gold,V(),V(.218*sin(k),-.586,.218*cos(k)),.007,6);
   }
   hoop(a,M.gold,-.586,.227,.016);
   const dish=mesh(a,geo('scale',()=>new T.SphereGeometry(1,28,8,0,TAU,PI*.5,PI*.5)),M.gold,0,-.586,0);
   dish.scale.set(.227,.092,.227);
 }
}
function celestial(p){
 const q=node(p,0,3.063,.024,.61);
 q.rotation.z=-.44;
 ball(q,M.lapis,0,0,0,.328,.328,.328,42);
 const gold=M.gold;
 for(let k=-2;k<=2;k++)hoop(q,gold,k*.112,sqrt(.329**2-(k*.112)**2),.008);
 for(let j=0;j<6;j++)ring(q,gold,0,0,0,.33,.006).rotation.y=PI*j/6;
 line(q,M.brass,V(0,-.965,0),V(0,.965,0),.019);
 const ring1=ring(q,gold,0,0,0,.927,.038,TAU,88);
 ring1.rotation.y=1.18;
 ring(q,M.brass,0,0,0,.814,.023,TAU,84).rotation.y=-.461;
 const middle=node(q);middle.rotation.x=.42;
 for(const d of [-1,1])hoop(middle,gold,.055*d,.97,.017,88);
 for(let j=0;j<60;j++){
   const a=j*TAU/60,r=.97;
   cyl(middle,j%5?M.brass:gold,r*sin(a),0,r*cos(a),.009,.009,.11,5);
   if(j%5===0)ball(middle,gold,r*sin(a),0,r*cos(a),.041,.041,.041,9);
 }
 hoop(q,gold,0,.617,.024);
 ring(q,M.brass,0,0,0,.715,.012,TAU,55).rotation.x=.601;
 for(const y of [-1,1])ball(q,gold,0,y*.968,0,.061);
}
function repose(p,m){
 // The cheek, flank and calf meet the low cushion at three points.
 const bed=node(p,0,.166,0);
 oval(bed,M.silk,0,0,0,1.659,.226,.762,32);
 const figure=node(p,-.351,1.019,0,.31);
 figure.rotation.z=-1.503;
 torso(figure,m,true);
 step(figure,m,1,[.356,-.491,.234],[.606,-1.093,.072]);
 step(figure,m,-1,[-.297,-.537,.741],[.277,-1.127,.552]);
 arm(figure,m,1,[.694,1.591,.343],[.517,1.946,.132],[0,.61,-.5],0);
 arm(figure,m,-1,[-.561,.661,.717],[.035,.321,.782],[.3,-1,-.18],.3);
 oval(p,M.silk,1.185,.521,.006,.529,.232,.63,24);
}
function seated(p,m,thinker){
 const chair=node(p,0,0,-.148);
 for(const [y,r,y2,mat] of [[.045,.732,.09,M.white],[.44,.609,.761,M.ledge],[.81,.717,.118,M.white],[.736,.689,.035,M.gold]])cyl(chair,mat,0,y,0,r,r,y2,44);
 const a=node(p,0,.816,-.092);a.rotation.x=thinker?.329:.037;
 torso(a,m,false);
 for(const s of [-1,1])step(a,m,s,[s*.549,.043,.823],[s*.482,-.496,.795]);
 if(thinker){
   arm(a,m,1,[.637,.372,1.072],[.217,1.368,.685],[-.36,.93,-.448],1.695,true);
   arm(a,m,-1,[-.768,.596,.604],[-.315,.342,.935],[1,.041,.145],-.29);
 }else{
   arm(a,m,1,[.852,.972,.471],[.239,1.018,.968],[-1,-.04,.049],-.126);
   arm(a,m,-1,[-.831,.914,.371],[-.705,1.24,.904],[.28,.8,.22],.71,true);
   lyre(a);
 }
}
function standing(p,m,key){
 const dance=key==='dancer',thrower=key==='discobolus';
 const a=node(p,0,.854,0);
 a.rotation.z=dance?-.166:thrower?.201:key==='atlas'?0:.033;
 const ankle=x=>(.138-.854-x*sin(a.rotation.z))/cos(a.rotation.z);
 torso(a,m,false);
 step(a,m,1,[.344,-.199,.15],[.298,ankle(.298),.026]);
 step(a,m,-1,dance?[-.649,-.019,-.303]:[-.449,-.204,-.072],
      dance?[-.98,-.117,-.769]:[-.484,ankle(-.484),-.166],-.34,dance?.862:0);
 if(dance||['lanternbearer','laurel','judgement','nuncio','seraph'].includes(key))skirt(a,m,.938,dance?1:0);
 switch(key){
   case 'nuncio':
    wings(a,.838);trumpet(a);
    arm(a,m,-1,[-.888,1.258,.516],[-.326,1.693,1.164],[.665,.743,.033],-.81,true);
    arm(a,m,1,[.697,.807,.525],[.241,1.223,.857],[-.829,.57,0],.21);
    break;
   case 'lanternbearer':
    wings(a,.82);lantern(a);
    arm(a,m,-1,[-1.044,1.432,.241],[-1.027,1.926,.704],[.27,.941,.246],1.167,true);
    arm(a,m,1,[.868,.838,.12],[.799,.295,.217],[-.166,-1,.074],-.769);
    break;
   case 'dancer':
    arm(a,m,-1,[-1.13,1.513,.22],[-1.561,1.893,.332],[-.65,.743,-.042],.469);
    arm(a,m,1,[1.133,1.562,.023],[1.349,2.059,-.184],[-.037,.98,-.4],-.412);
    crown(a);break;
   case 'discobolus':{
    const disc=node(a,-1.418,2.119,-.452,.604);
    disc.rotation.z=-.399;disc.rotation.x=.62;
    ball(disc,M.gold,0,0,0,.362,.362,.066,28);
    ring(disc,M.brass,0,0,.04,.294,.014);
    arm(a,m,-1,[-1.105,1.656,-.249],[-1.412,1.862,-.405],[-.468,.853,-.05],.09,true);
    arm(a,m,1,[1.025,1.069,.472],[1.496,.756,.351],[.724,-.593,-.263],-.653);
    break;
   }
   case 'laurel':
    crown(a);laurel(a,-.853,1.219,.725,.463);
    arm(a,m,-1,[-.804,.876,.357],[-.799,1.16,.675],[-.429,1,.007],1.125,true);
    arm(a,m,1,[.898,.85,.034],[.752,.637,.483],[-.732,-.343,.33],-.182);
    break;
   case 'aegis':
    shield(a);
    arm(a,m,-1,[-.999,1.096,.007],[-.981,1.317,.418],[0,.99,.067],1.477,true);
    arm(a,m,1,[.886,.847,.084],[.693,.858,.699],[0,.712,0],.318,true);
    break;
   case 'judgement':
    balance(a);
    arm(a,m,-1,[-1.122,1.598,.153],[-1.234,1.915,.565],[.31,.91,.342],.565,true);
    arm(a,m,1,[.903,.721,.153],[.53,.996,.805],[-.94,.28,.045],-.257);
    break;
   case 'seraph':
    wings(a,.932);
    arm(a,m,-1,[-.966,1.388,.411],[-1.154,1.699,.889],[-.241,.654,.389],1.16,true);
    arm(a,m,1,[.947,1.12,.425],[1.226,1.443,.771],[.727,.781,.045],-.724);
    line(a,M.gold,V(-1.167,1.693,.966),V(-1.774,2.795,.654),.031,9,.008);
    crown(a);break;
   case 'atlas':
    for(const s of [-1,1])arm(a,m,s,[1.031*s,1.726,0],[.738*s,2.356,.081],[-s*.655,.857,-.076],s*1.231);
    celestial(a);break;
 }
}
export function sculpture(parent,key){
 palette??=pigments();
 const {pale,pearl,brass,dark}=palette;
 const mat=({nuncio:pale,lanternbearer:dark,seraph:pearl,atlas:brass,discobolus:brass,
   dancer:brass,aegis:dark,pensier:pale,sleeping:pale})[key]||pearl;
 const scale=({seraph:1.891,atlas:1.693,nuncio:.847,lanternbearer:.855,dancer:1.053,sleeping:.99})[key]||1.069;
 const p=node(parent);p.scale.setScalar(scale);
 if(key==='sleeping')repose(p,mat);
 else if(['pensier','harpist'].includes(key))seated(p,mat,key==='pensier');
 else standing(p,mat,key);
 return p;
}
