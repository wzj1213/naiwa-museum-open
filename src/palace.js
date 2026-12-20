import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {box,plane,node,geo,mesh,ball,cyl,line,ring,circle,materials as M, maps, PI, TAU, V, plain, std, shadow, patch,paintTex, repeat,sweep} from './fabric.js';
import {canvas} from './base.js';
import {minerals} from './finishes.js';
import {block,post,clear,roomAt,visitFov,readingPosition,zones} from './layout.js';
import {base,makeAngel,importStudy} from './sculpture.js';
import {fountainJets,orrery} from './water.js';
import {posy} from './botany.js';
import {olive} from './olive.js';
import {cypress,parterre} from './garden.js';
import {works,halls} from './collection.js';
import {buildLoggia} from './tribune.js';
import {bridge,deck,stairDoor} from './upper.js';
import {benches} from './rooms.js';
import {BY_KEY,reachRadius} from './protocol.js';
import {salons} from './salons.js';
import {cupola} from './cupola.js';
import {arcade,gardenFront} from './loggia.js';

const {max,min,sin,cos,abs,sqrt,pow,exp}=Math;
const H=8.6;
export const exhibits=[];
function column(world,x,z,height=H,r=.426,fluted=true,level=0){
 const p=node(world,x,0,z);
 post(x,z,r*1.194,'column',level);
 shadow(p,0,.019,0,r*5.4,r*5.4);shadow(p,0,.023,0,r*3.87,r*3.87,M.contact);
 for(const [ratio,y,h,m] of [[1.24,.086,.17,M.ledge],[1.14,.225,.108,M.white],[1.07,.291,.025,M.brass],[1.045,.349,.105,M.stone],
  [1.05,height-.38,.12,M.stone],[1.1,height-.301,.031,M.gold],[1.22,height-.175,.223,M.ledge],[1.29,height-.03,.062,M.white]]){
   cyl(p,m,0,y,0,ratio*r,ratio*r,h,48).castShadow=false;
 }
 const shaft=mesh(p,geo('shaft'+fluted,()=>{
   const flute=(u,v)=>{
    const groove=fluted?pow(.5-.5*cos(TAU*u*24),.58):0,a=TAU*u;
    const end=T.MathUtils.smoothstep(min(v,1.-v),0,.062);
    const taper=1.-.061*v+.027*sin(PI*v);
    const k=(1.-.048*groove*end)*taper;
    return [k*sin(a),v,k*cos(a),(.99-.165*groove*end)*(.84+.16*sin(v*PI)),u*1.13,v*1.85];
   };
   const body=patch(216,17,flute);
   // Preserve all 24 flutes, with fewer steps around the distant profile
   // and along the straight middle of the shaft.
   const heights=[0,.058,.161,.381,.635,.836,.942,1];
   body.userData.distant=patch(144,7,(u,v)=>flute(u,heights[Math.round(v*7)]));
   return body;
 }),M.shell,0,.37,0);
 shaft.scale.set(r,height-.755,r);shaft.castShadow=true;
 // Convex and concave mouldings turn the light gradually at the capital.
 for(const end of [-1,1]){
    const profile=[[1.204,.0,.68],[1.216,.021,.94],[1.198,.037,1.],[1.084,.061,.8],
     [1.027,.088,.64],[1.046,.117,.85],[1.104,.128,.97],[1.122,.158,1.],[1.08,.188,.93],
     [1.01,.202,.7],[1.021,.225,.92],[1.001,.24,.81],[.967,.25,.61]];
    const shape=geo('columnMoulding'+end,()=>{
       const turn=(n,rows)=>patch(n,rows.length-1,(u,v)=>{
         const [w,h,ao]=rows[Math.round(v*(rows.length-1))];
         const rad=w*(end<0?1:1.-.16*h);
         return [sin(TAU*u)*rad,-end*h,cos(TAU*u)*rad,ao];
       },end>0);
       const profileMesh=turn(84,profile);
       profileMesh.userData.distant=turn(36,[0,1,3,4,5,7,9,11,12].map(i=>profile[i]));
       return profileMesh;
    });
    const crown=mesh(p,shape,M.shell,0,end<0?.179:height-.225,0);
    crown.scale.set(r,1,r);
 }
 return p;
}
function cornice(p,w,h=H){
 box(p,M.white,0,h+.344,0,w,.719,.535);
 for(const s of [-1,1]){
   box(p,M.ledge,0,h+.047,.228*s,w,.104,.262);
   box(p,M.brass,0,h+.495,.213*s,w,.019,.135);
   box(p,M.stone,0,h+.655,.287*s,w,.113,.194);
 }
}
// A continuous stone reveal, deep enough to see the thickness of the arch
// as you pass through it. The back and front share the same collision shape.
function portal(world,x,z,w,yaw,gap,tint=null,rise=H,head=rise-.498,level=0,passage=false){
 const p=node(world,x,0,z,yaw),rad=gap*.5;
 const width=(w-gap)*.5,top=head,shoulder=top-rad;
 if(gap===0){
   if(passage){
     const opening=bridge.far-bridge.near;
     const mid=z-bridge.centre;
     box(p,tint||M.wall,0,deck*.5,0,w,deck,.403);
     for(const s of [-1,1]){
       const width=w*.5-s*mid-opening*.5;
       box(p,tint||M.wall,s*(w-width)*.5,(rise+deck)*.5,0,width,rise-deck,.403);
       box(p,M.ledge,mid+s*(opening*.5+.116),(rise+deck)*.5,0,.232,rise-deck,.54);
       block(x,z-s*(w-width)*.5,width,.48,yaw,'gallery',1);
     }
   }else box(p,tint||M.wall,0,rise*.5,0,w,rise,.403);
   block(x,z,w,.438,yaw,level?'gallery':'wall',level);
   for(const s of [-1,1]){
     box(p,M.ledge,0,.143,.202*s,w,.286,.114);
     box(p,M.stone,0,.313,.23*s,w,.055,.093);
   }
   cornice(p,w,rise);return p;
 }
 for(const s of [-1,1]){
   const offset=(w/2-width/2)*s;
   box(p,M.wall,offset,rise*.5,0,width,rise,.954);
   block(x+cos(yaw)*offset,z-sin(yaw)*offset,width,1.012,yaw,level?'gallery':'wall',level);
   box(p,M.ledge,offset,.125,0,width+.064,.25,1.017);
   box(p,M.stone,offset,.27,0,width+.038,.049,1.043);
 }
 const arc=geo('arc'+[rad,rise],()=>patch(60,1,(u,v)=>{
   const dx=-cos(PI*u)*rad,b=shoulder+sin(PI*u)*rad;
   return [dx,b+v*(rise-b),0,1,u,v];
 }));
 // The curved and vertical parts of each reveal share a mesh. A cut at
 // the spring line would be visible as a horizontal lighting seam.
 const n=96;
 const section=(u,radius)=>{
   const i=Math.round((n+2)*u);
   if(i===0)return [radius,0];
   if(i===n+2)return [-radius,0];
   const theta=(i-1)*PI/n;
   return [radius*cos(theta),shoulder+radius*sin(theta)];
 };
 for(const s of [-1,1]){
   const f=node(p,0,0,0,s>0?0:PI);
   mesh(f,arc,M.wall,0,0,.477);
   const profile=[[-.012,.462,.77],[-.011,.516,.94],[.006,.538,1.],[.024,.54,.99],[.04,.524,.71],
      [.05,.516,.61],[.059,.525,.90],[.083,.536,1.],[.163,.544,.98],[.18,.522,.74],
      [.185,.491,.57],[.21,.491,.86],[.223,.501,.93],[.24,.502,.87],[.246,.477,.64]];
   const moulding=geo('archProfile'+[rad,rise],()=>patch(n+2,profile.length-1,(u,v)=>{
     const [dr,z,c]=profile[Math.round(v*(profile.length-1))];
     const [dx,y]=section(u,rad+dr);return [dx,y,z,c];
   },true));
   mesh(f,moulding,M.shell);
   ring(f,M.brass,0,shoulder,.528,rad+.057,.009,PI,100).castShadow=false;
   for(const a of [-1,1])cyl(f,M.brass,a*(rad+.057),shoulder*.5,.528,.009,.009,shoulder,12).castShadow=false;
 }
 mesh(p,geo('intrados'+[rad,rise],()=>patch(n+2,8,(u,v)=>{
    const [dx,y]=section(u,rad-.009);
    return [dx,y,v*.948-.474,.738+.23*(2*v-1)**2];
 },true)),M.shell);
 cornice(p,w,rise);
 return p;
}
function galleryRoof(root,x,z,w,len,rise,yaw=0,mode='plain'){
 const p=node(root,x,H+.67,z,yaw),r=w/2;
 if(mode!=='glass'){
   const g=patch(76,7,(u,v)=>[-cos(u*PI)*r,sin(u*PI)*rise,(v-.5)*len,.75+.18*sin(u*PI),u,v]);
   mesh(p,g,mode==='fresco'?M.mural:M.stucco);
 }
 const cuts=Math.round(len/(mode==='glass'?2.95:6.6));
 for(let i=0;i<=cuts;i++){
   const arc=ring(p,M.ledge,0,0,len*(i/cuts-.5),r-.08,mode==='glass'?.085:.138,PI,78);arc.scale.y=rise/r;
 }
 if(mode==='glass')for(let i=1;i<12;i++){
   const phi=i*PI/12;
   box(p,M.white,cos(phi)*r,sin(phi)*rise,0,.079,.083,len);
 }
 for(const s of [-1,1]){
   const g=geo('lunette'+[w,rise],()=>patch(76,5,(u,v)=>{
      const a=u*PI;
      return [-cos(a)*r,rise*sin(a)*v,0,.88,.5-.5*cos(a),sin(a)*v];
   }));
   mesh(p,g,M.stucco,0,0,s*(len*.5+.025));
 }
}
// Follow the actual profile of the moulding around all four mitres.
// Off-axis viewing shows a rolled lip, a concave bevel and the walnut edge.
function frameCore(p,w,h,depth){
 const t=w>5?.20:.147;
 const strips=[
  [M.dark, [[-.045,-.104],[-.046,.026],[.005,.183]]],
  [M.gold, [[.005,.183],[.025,.333],[.055,.384],[.095,.401],[.131,.379],[.154,.319],[.168,.276]]],
  [M.bronze, [[.168,.276],[.18,.244],[.207,.238],[.232,.261]]],
  [M.frame, [[.232,.261,.46],[.249,.314,.82],[.288,.328,1],[.348,.302,.85],[.403,.283,.86],[.486,.274,.94],[.581,.29,.97],[.671,.344,1],[.73,.412,.95],[.75,.54,.72]]],
  [M.gold, [[.75,.54],[.765,.583],[.785,.61],[.811,.598],[.824,.564]]],
  [M.frame, [[.824,.564,.51],[.836,.554,.64],[.853,.61,.93],[.892,.661,1],[.947,.672,.98],[.991,.64,.98],[1.039,.558,.89],[1.052,.449,.77],[1.048,.25,.68],[1.014,.219,.51],[1.015,.161,.73],[1.026,.141,.75],[1.026,-.563,.683],[1.016,-.591,.59],[.981,-.608,.41]]]
 ];
 for(let side=0;side<4;side++){
   const q=node(p);q.rotation.z=side*PI/2;
   const wide=side%2?h:w,high=side%2?w:h;
   for(const [m,profile] of strips){
     const length=[0];
     for(let i=1;i<profile.length;i++)length.push(length[i-1]+Math.hypot(profile[i][0]-profile[i-1][0],profile[i][1]-profile[i-1][1]));
     const panel=patch(1,profile.length-1,(u,v)=>{
       const row=Math.round(v*(profile.length-1)),[k,d,tint=1]=profile[row];
       const x=(u-.5)*(wide+2*k*t),offset=.417*side+.691*wide+.075*high+profile[0][0];
       return [x,high*.5+k*t,depth+d*t,tint,x*.682+offset*.71,length[row]*t*1.29+offset];
     });
     mesh(q,panel,m).castShadow=false;
   }
 }
}
function floriatedInset(p,w,h,depth){
 // A single slim, mitred band on The Creation. Stone relief at hand distance.
 const band=.145;
 const along=(length,other,angle)=>{
   const mat=M.marbleRose.clone();
   mat.map=mat.bumpMap=mat.emissiveMap=repeat('strip',Math.round(length/(band*3)),1);
   const shape=patch(2,1,(u,v)=>{
      const span=length+.068+2*v*band;
      return [(u-.5)*span,other*.5+.034+v*band,depth+.102+.021*v,1,u,v];
   });
   for(let i=0;i<2;i++){
     const q=node(p);q.rotation.z=angle+i*PI;
     mesh(q,shape,mat);
     for(const [offset,thick,m] of [[.027,.018,M.gold],[.192,.025,M.brass],[.208,.01,M.gold]]){
       box(q,m,0,other*.5+offset,depth+.084,length+offset*2+thick,thick,.097).castShadow=false;
     }
     box(q,M.dark,0,other*.5+.093,depth-.013,length+.405,.219,.202).castShadow=false;
     const reveal=[[.203,.11,.6],[.219,.14,.93],[.244,.147,1],[.26,.129,.94],[.265,.092,.86],[.265,-.105,.65]];
     const wood=patch(1,reveal.length-1,(u,v)=>{
        const [r,z,c]=reveal[Math.round(v*(reveal.length-1))],x=(u-.5)*(length+2*r);
        return [x,other*.5+r,depth+z,c,x*.678+i,.318*v+angle+i*.128];
     });
     mesh(q,wood,M.frame);
   }
 };
 along(w,h,0);along(h,w,PI/2);
}

function directionMark(parent,x,z,yaw,index){
 const w=630,h=535,c=canvas(w,h),ctx=c.getContext('2d');
 ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillStyle='#faf3de';
 ctx.font='490 243px Inscription';ctx.fillText(halls[index].roman,w*.5,h*.333);
 ctx.fillRect(w*.426,h*.589,w*.148,5);
 ctx.font='590 76px Palace';ctx.fillText(halls[index].name.split('').join(' '),w*.5,h*.771,w*.94);
 const ink=std(0x9a7545,.371,.48,{map:paintTex(c),alphaTest:.24,transparent:true,depthWrite:false,emissive:0xbd914e,emissiveIntensity:.108});
 const sign=plane(node(parent,x,3.31,z,yaw),ink,0,0,0,2.054,1.75);
 sign.castShadow=false;
}

// Above the central arch the two destinations read in order of approach.
function southInscription(root){
 const c=canvas(1600,196),g=c.getContext('2d');
 g.textAlign='center';g.textBaseline='middle';
 for(const [roman,title,a,b] of [['IV','圣餐礼堂',131,430],['VI – XIII','南翼画廊',1026,1368]]){
   g.fillStyle='#95692c';g.font='600 89px Inscription';g.fillText(roman,a,99,367);
   g.font='620 91px Palace,serif';g.fillStyle='#4a3829';g.fillText(title.split('').join(' '),b,99,418);
 }
 g.fillStyle='#b48547';
 g.save();g.translate(740,98);g.scale(.72,1.4);g.rotate(PI/4);g.fillRect(-15,-15,30,30);g.restore();
 const label=plain(0xfff7df,{map:paintTex(c),transparent:true,alphaTest:.28,depthWrite:false});
 label.userData.plaque=true;
 plane(node(root,0,7.932,13.516,PI),label,0,0,0,6.57,.805);
}
const typeCache=new Map();
function lettering(label,second,wide=656,high=150){
 const key=label+second;
 if(typeCache.has(key))return typeCache.get(key);
 const c=canvas(wide,high),ctx=c.getContext('2d');
 ctx.fillStyle='#f5f0e5';ctx.fillRect(0,0,wide,high);
 ctx.fillStyle='#a98750';ctx.fillRect(wide*.049,high*.201,wide*.0037,high*.58);
 ctx.textAlign='left';ctx.textBaseline='middle';
 ctx.font='620 '+high*.351+'px Palace, "Songti SC", serif';
 ctx.fillStyle='#372f27';ctx.fillText(label,wide*.087,high*.364,wide*.881);
 ctx.font='500 '+high*.18+'px Inscription, serif';
 ctx.fillStyle='#61513c';ctx.fillText(second.toUpperCase(),wide*.087,high*.747,wide*.86);
 const nameplate=plain(0xfff9ee,{map:paintTex(c),polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-2});nameplate.userData.plaque=true;
 typeCache.set(key,nameplate);return nameplate;
}
function register(p,id,center,size){
 const work=works.find(w=>w.id===id),level=work.level;
 p.updateWorldMatrix(true,false);
 const pt=p.localToWorld(center);
 const q=p.getWorldQuaternion(new T.Quaternion());
 const n=V(0,0,1).applyQuaternion(q),centerYaw=Math.atan2(n.x,n.z);
 const hit=new T.Mesh(new T.BoxGeometry(...size),plain(0xffffff,{side:T.DoubleSide}));
 hit.position.copy(pt);hit.quaternion.copy(q);hit.updateMatrixWorld();
 const spacing=work.addition?Math.max(4.4,Math.max(size[0],size[1])*1.302):({pieta:5.95,angel:8.6,ascension:8.51,nike:6.13,herald:6.22,sentinel:5.24,madonna:5.99,lisa:5.71,charioteer:6.01,augustus:6.71,return:5.46,flame:5.9})[id]||Math.max(3.15,Math.min(7.6,size[0]*1.30));
 // Re-evaluate the camera on each visit. In portrait orientation move
 // farther back from wide works, within the same room and clear of seating.
 const entry={work,hit,pt,figure:size[2]>.6?p:null,yaw:centerYaw,
 readingSpot(range,fallback=false){
   // An explicit work destination should end within reading distance.
   // Keep the existing wide composition when selecting a whole room.
   const site=BY_KEY.get(id);
   const limit=reachRadius(site,range||undefined)-.25;
   return readingPosition(site,pt,centerYaw,size,limit,innerWidth/innerHeight)
     ??(fallback?{...zones[work.hall]}:this.spot);
 },
 get spot(){
   const aspect=innerWidth/innerHeight;
   const lens=Math.tan(visitFov(aspect)*PI/360)*aspect;
   const span=({angel:8.01,herald:4.96,ascension:6.1})[id]||size[0];
   const reach=({nike:9.62,ascension:9.61,angel:14.91})[id]||14;
   const desired=Math.min(reach,span/(1.82*lens));
   const at=d=>({x:pt.x+d*n.x,z:pt.z+d*n.z,level,yaw:centerYaw,pitch:Math.atan2(pt.y-1.67-deck*level,d)});
   if(work.addition||desired>spacing){
     const start=work.addition?Math.max(desired,spacing):desired;
     for(let j=0;j<10;j++){
       const distance=start+.22*j;
       if(distance>reach)break;
       const q=at(distance);
       if(roomAt(q.x,q.z,level)===work.hall&&clear(q.x,q.z,.44,false,level))return q;
     }
     for(let d=start-.18;d>(work.hall>=13?1.45:work.addition?3.7:spacing);d-=.18){
       const q=at(d);
       if(roomAt(q.x,q.z,level)===work.hall&&clear(q.x,q.z,.42,false,level))return q;
     }
   }
   return work.hall>=13?this.readingSpot(null,true):at(spacing);
 }};
 exhibits.push(entry);
 return work;
}
function linen(mat,w,h){
 mat.onBeforeCompile=s=>{
   s.uniforms.clothSize={value:new T.Vector2(w,h)};
   s.uniforms.fibre={value:minerals()};
   s.vertexShader='varying vec3 paintEye,paintN;\n'+s.vertexShader.replace('#include <project_vertex>',`
     #include <project_vertex>
     paintEye=-mvPosition.xyz;
     paintN=normalMatrix*normal;
   `);
   s.fragmentShader='uniform vec2 clothSize;uniform sampler2D fibre;varying vec3 paintEye,paintN;\n'+s.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     vec2 metres=vMapUv*clothSize;
     vec2 shadeAt=min(metres,clothSize-metres);
     float shadowRim=exp(-33.*min(shadeAt.x,shadeAt.y));
     float shadowTop=exp(-19.*(clothSize.y-metres.y));
     vec2 yarns=metres*293.;
     vec2 atten=1.-smoothstep(vec2(.14),vec2(.622),fwidth(yarns));
     float weave=dot(sin(6.2831853*yarns),atten);
     float linenGrain=texture2D(fibre,metres*.987).r-.5;
     float pool=1.-smoothstep(.04,.66,length(vMapUv-vec2(.5,.738)));
     diffuseColor.rgb*=(.943+.125*pool)*(1.-.253*shadowRim-.174*shadowTop);
     diffuseColor.rgb*=1.+weave*.046+linenGrain*.152;
     // A satin varnish shows at raking angles and disappears head-on.
     float skim=pow(1.-clamp(dot(normalize(paintEye),normalize(paintN)),0.,1.),3.);
     float fleck=1.+.37*linenGrain+.064*weave;
     diffuseColor.rgb+=diffuse*vec3(.113,.144,.185)*skim*fleck;
   `);
 };
}
// Each corner carries the distance to the two adjacent edges. The
// penumbra is in metres, independent of picture size and aspect.
function hangingShadow(p,w,h,mount){
 if(!M.mounted){
   const material=plain(0x261908,{transparent:true,depthWrite:false});
   material.onBeforeCompile=s=>{
     s.vertexShader='varying vec2 lip;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlip=uv;');
     s.fragmentShader='varying vec2 lip;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
       float along=length(max(lip,vec2(0.)));
       diffuseColor.a=.24*exp(-along*15.2)+.108*exp(-along*7.4);
       diffuseColor.a*=1.-smoothstep(.245,.362,along);
       #include <opaque_fragment>
     `);
   };
   M.mounted=material;
 }
 const backing=patch(2,2,(u,v)=>{
    const s=(u-.5)*(w+.744),t=(v-.5)*(h+.744);
    return [s,t,0,1,abs(s)-w*.5,abs(t)-h*.5];
 });
 mesh(p,backing,M.mounted,.011,-.052,.209-mount);
}
function painting(world,id,x,z,height,w,turn,face){
 const p=node(world,x,height,z,turn);
 const tex=maps[id],h=w/(works.find(a=>a.id===id).aspect||tex.image.width/tex.image.height);
 const axis=abs(sin(turn))>.5?x:z;
 const border=id==='creation'?.254:w>5?.207:.151;
 hangingShadow(p,w+2*border,h+2*border,face!==undefined?face:abs(axis-Math.round(axis)));
 // The frame projects up to 26 cm from the wall. A narrow collider
 // keeps the near clip plane in front of the mitre at arm's length.
 const projection=id==='creation'?.265:w>5?.252:.218;
 block(x+sin(turn)*projection*.5,z+cos(turn)*projection*.5,w+2*border,projection,turn,'frame',BY_KEY.get(id).level);
 const canvasMat=plain(0xfff9f3,{map:tex});canvasMat.userData.art=true;
 linen(canvasMat,w,h);
 plane(p,canvasMat,0,0,.111,w+.01,h+.01);
 box(p,M.dark,0,0, .051,w+.174,h+.174,.106);
 if(id==='creation')floriatedInset(p,w,h,.116);
 else frameCore(p,w,h,.116);
 const work=register(p,id,V(0,0,.12),[w+.36,h+.4,.2]);
 const len=Math.max(.77,Math.min(1.252,w*.383));
 plaque(node(p,w/2-len*.5,0,0),len,id,-h/2-(id==='creation'?.50:.458),.076);
}
function plaque(p,w,id,y,z){
 const work=works.find(a=>a.id===id);
 // A slim enamel panel on a recessed spacer. The name is clickable in 3D.
 box(p,M.bronze,0,y,z-.025,w-.09,w*.185,.061);
 const pad=mesh(p,geo('sign'+w,()=>new RoundedBoxGeometry(w+.017,w*.227+.016,.026,2,.006)),M.brass,0,y,z+.019);
 pad.castShadow=false;
 const plate=plane(p,lettering(work.title,work.en),0,y,z+.035,w,w*.227);
 plate.updateWorldMatrix(true,false);
 const ex=exhibits.find(e=>e.work.id===id);
 const hit=new T.Mesh(new T.BoxGeometry(w+.04,w*.227+.04,.064),plate.material);
 plate.getWorldPosition(hit.position);plate.getWorldQuaternion(hit.quaternion);
 hit.updateMatrixWorld();ex.plaque=hit;
}
function plaza(root,x,z,r){
 const p=node(root,x,0,z);
 post(x,z,r,'statue');
 // Still water and a hairline rim of pale brass, continuous with the surrounding paving.
 const water=std(0x83c9cc,.105,.116,{map:maps.ivory});
 water.userData.pool=true;
 const face=circle(p,water,0,.004,0,r-.055,136);
 face.rotation.x=-PI/2;
 for(const [radius,t,mat] of [[r-.05,.032,M.brass],[r,.046,M.ledge]]){
   const lip=ring(p,mat,0,.011,0,radius,t,TAU,120);
   lip.rotation.x=PI/2;lip.castShadow=false;
 }
}
function sanctuary(root){
 const x=-.94,z=-2.49,turn=.293;
 const a=node(root,x,0,z,turn);
 plaza(root,x,z,3.674);
 const y=base(a,2.235,.856,true);
 makeAngel(node(a,0,y-.015,0));
 register(a,'angel',V(0,2.88,.18),[3.44,4.72,3.3]);
 // The entrance is oblique. Works are on the perimeter to leave the nave open.
 painting(root,'apparition',6.532,-11.755,3.22,5.82,0);
 painting(root,'pieta',7.467,13.723,3.04,4.39,PI);
 painting(root,'psyche',-10.765,10.75,2.85,3.84,PI/2);
 painting(root,'transfiguration',-7.465,13.723,3.027,3.577,PI);
 painting(root,'archangel',10.765,10.71,3.11,3.794,-PI/2);

 directionMark(root,-10.784,-.451,PI/2,1);
 directionMark(root,10.784,-.451,-PI/2,2);

 const tree=olive(root,9.25,.487);
 // Reuse the trunk, twig and leaf meshes under the glass roof.
 const sapling=tree.clone();
 sapling.position.set(-1.676,0,76.237);
 sapling.rotation.y=-1.28;sapling.scale.multiplyScalar(.651);
 root.add(sapling);post(sapling.position.x,sapling.position.z,.513,'plant');
 // Recess the label into the side of the drum, away from the path.
 const tag=node(a,0,0,0,.259);
 plaque(tag,.945,'angel',.433,2.092);
}
function bench(root,x,z,w,rot=0,level=0){
 const p=node(root,x,level*deck,z,rot);
 block(x,z,w,.815,rot,'bench',level);
 // Walnut underframe on a pair of bent bronze runners. The rolled edge
 // remains visible from above when the visitor passes right beside the seat.
 function rounded(w,h,d,r,m,x,y,z,n=2){
    return mesh(p,geo('bench'+[w,h,d,r,n],()=>new RoundedBoxGeometry(w,h,d,n,r)),m,x,y,z);
 }
 rounded(w-.26,.077,.637,.018,M.wood,0,.347,0);
 rounded(w,.057,.785,.021,M.wood,0,.393,0);
 rounded(w-.072,.009,.745,.004,M.brass,0,.427,0,1);
 const pad=rounded(w-.046,.145,.765,.063,M.velvet,0,.494,0,5);
 const {uv,position}=pad.geometry.attributes;
 for(let j=0;j<position.count;j++)uv.setXY(j,2*position.getX(j)/(w-.046),2*position.getZ(j)/.765);
 rounded(w-.063,.014,.756,.0067,M.wood,0,.465,0);
 for(const s of [-1,1]){
    const x=s*w*.374;
    rounded(.073,.047,.624,.012,M.bronze,x,.036,0);
    rounded(.095,.042,.625,.009,M.bronze,x,.312,0);
    for(const a of [-1,1]){
      const foot=rounded(.072,.282,.05,.009,M.bronze,x,.174,a*.275);
      foot.rotation.x=-a*.101;
      rounded(.071,.027,.057,.005,M.brass,x,.063,a*.286);
      rounded(.067,.019,.081,.004,M.wood,x,.013,a*.272,1);
      shadow(p,x,.021,a*.272,.282,.276,M.contact);
    }
    shadow(p,x,.019,0,.439,1.386);
 }
 shadow(p,0,.018,0,w*1.38,1.59);
}
function study(root,key,x,z,h,yaw,scale=1.1){
 const spot=node(root,x,0,z,yaw);
 const height=base(spot,scale,1.04);
 post(x,z,scale,'statue');
 register(spot,key,V(0,h*.55+.76,0),[scale*1.9,h+1.05,scale*1.8]);
 plaque(spot,.746,key,.578,.957*scale);
 if(key==='herald'){
   // Give the cropped bust a support matching its footprint. The extended
   // hand overhangs the west rim while the off-centre torso rests on stone.
   const foot=node(spot,.248,height-.009,.157);
   cyl(foot,M.white,0,.166,0,1.185,1.237,.324,87);
   cyl(foot,M.brass,0,.029,0,1.265,1.27,.046,87);
   cyl(foot,M.ledge,0,.317,0,1.222,1.216,.07,87);
   ring(foot,M.brass,0,.348,0,1.20,.015,TAU,84).rotation.x=PI*.5;
 }
 return node(spot,0,height-.015,0);
}
function medal(p,x,y,z,r,turn=0){
 const q=node(p,x,y,z,turn);
 circle(q,M.glass,0,0,0,r,92);
 for(const [k,m,d] of [[1.06,M.ledge,.10],[1,M.gold,.058],[1.13,M.gold,.036]]){
  ring(q,m,0,0,0,k*r,d,TAU,76);
 }
 const light=plane(q,M.light,0,0,.03,r*3.8,r*3.8);
 light.renderOrder=2;
}
function sideRooms(root){
 const models=[];
 painting(root,'creation',-28.745,4.25,3.54,7.18,PI/2);
 painting(root,'madonna',-28.74,-3.2,3.12,2.83,PI/2);
 painting(root,'lisa',-28.74,11.382,3.12,2.74,PI/2);
 painting(root,'school',-11.26,-2.23,3.04,4.51,-PI/2);
 painting(root,'venus',-11.26,10.70,3.06,3.83,-PI/2);
 painting(root,'calling',-28.74,-8.82,3.22,4.10,PI/2);
 for(const z of [-.75,9.25]){
   column(root,-28.46,z,z>8?5.72:H,.339);
 }
 
 painting(root,'nike',28.74,-2.25,3.35,6.22,-PI/2);
 painting(root,'charioteer',28.74,-9.049,3.15,2.98,-PI/2);
 painting(root,'augustus',28.74,7.899,3.21,2.83,-PI/2);
 for(const z of [-6.51,2.57,10.31])column(root,28.25,z,z>8?5.72:H,.454);
 // A pair of sculptures, each detached from its wall.
 models.push(importStudy('angel',study(root,'herald',16.61,-2.6,3.22,.145,1.88),3.22,false));
 models.push(importStudy('frog',study(root,'sentinel',23.45,5.21,2.92,-.86,1.22),2.92,false));
 
 // Long transverse gallery. The three paths into it continue through the entire north wing.
 painting(root,'supper',0,29.44,3.23,7.39,PI,.28);
 painting(root,'return',7.29,29.45,3.23,2.47,PI,.27);painting(root,'flame',-7.29,29.45,3.23,2.47,PI,.27);
 painting(root,'exodus',19.02,29.45,3.11,6.43,PI,.27);
 painting(root,'altar',-19.02,29.45,3.11,6.43,PI,.27);
 painting(root,'lament',28.72,22,3.13,4.92,-PI/2);
 painting(root,'conversion',-28.72,22,3.13,5.4,PI/2);
 medal(root,0,8.17,29.37,1.75,PI);
 for(const s of [-1,1]){
  for(const dx of [5.12,9.28,14.72,24.34])column(root,dx*s,29.27,H,.529);

 }
 return models;
}
function ceilingAndWalls(root){
 for(const s of [-1,1]){
    const x=s*11;
    for(let j=0;j<4;j++){
      const z=-8.75+6.5*j;
      portal(root,x,z,6.5,PI/2,j%2===0?4.24:0,null,H,H-.498,0,j===3);
    }
    for(let k=0;k<=4;k++)column(root,s*10.609,-12+6.5*k,H,.313);
    portal(root,s*29,1,26,PI/2,0,s<0?M.rose:M.blue,H,H-.498,0,true);
    const end=2*stairDoor.z-30;
    portal(root,s*29,(14+end)/2,end-14,PI/2,0,M.wall);
    portal(root,s*29,stairDoor.z,30-end,PI/2,stairDoor.width,M.wall,H,5.65);
    portal(root,s*20,14,18,0,5.62);
    portal(root,s*20,-12,18,0,5.84);

    portal(root,s*7.47,14,7.06,0,0);
    column(root,s*4.19,14.58,H,.363);column(root,s*4.19,13.42,H,.363);
 }
 portal(root,0,14,7.88,0,5.73,null,H,7.044);
 southInscription(root);
 // A broad arch frames the view across to the mountains.
 portal(root,-4.4,-12,13.2,0,10.872);
 for(const edge of [-10.565,1.766])column(root,edge,-11.498,H,.37);
 portal(root,6.60,-12,8.80,0,0);
 cupola(root,-.94,-2.49);
 galleryRoof(root,-20,1,18,26,4.31,0,'fresco');
 galleryRoof(root,20,1,18,26,4.91,0,'glass');
 galleryRoof(root,0,22,16,58,5.311,PI/2);
 for(const s of [-1,1])column(root,s*9.352,14.395,H,.452);
}
function garden(root,scene){
 const fountain=node(root,0,0,-22.08);
 post(0,-22.08,3.47,'pool');
 cyl(fountain,M.ledge,0,.17,0,3.44,3.6,.34,72);
 scene.add(fountainJets(root,fountain));
 for(const [m,h,r,t] of [[M.white,.343,3.4,.162],[M.gold,.428,3.32,.044],[M.blue,.285,3.48,.075]]){
   ring(fountain,m,0,h,0,r,t,TAU,84).rotation.x=PI/2;
 }
 shadow(fountain,0,.015,0,10,10);
 const pedestal=node(fountain,0,.35,0);
 const modelY=base(pedestal,1.12,1.46);
 const body=node(pedestal,0,modelY,0);
 orrery(body);
 const icon=node(body);icon.rotation.x=.134;
 register(pedestal,'ascension',V(0,2.66,0),[3.8,4.53,2.04]);
 for(const s of [-1,1]){
   for(const offset of [10.54,23.56]){
     const q=node(root,s*offset,0,-21.12);
     const width=offset>20?6.18:7.15;
     block(s*offset,-21.12,width,8.25,0,'hedge');
     parterre(q,width,Math.floor(100*offset)+(s>0?1:0));
     for(const a of [-1,1]){
       for(const b of [-1,1]){
         cypress(q,a*(width*.5-.89),b*2.8,4.95+.8*a*b);
       }
     }
     const pot=node(q,0,.475,0);
     base(pot,.722,.722);
     posy(pot,0,.72,0,1.02,40+Math.round(offset*4));
     for(const side of [-1,1])for(const dz of [-1.75,1.75])posy(q,side*(width*.5-.57),.772,dz,.571,Math.floor(32+17*dz+s*4+side*2));
   }

   balustrade(root,s*29,-21,18,PI/2);
   for(const x of [3.77,11.12,18.62,26.28]){
     gardenLamp(root,x*s,-28.13);gardenLamp(root,x*s,-15.12);
   }
 }
 arcade(root,column);
 gardenFront(root);
 balustrade(root,0,-30,58,0);
 return importStudy('god',icon,3.9,0);
}
function gardenLamp(root,x,z){
 const p=node(root,x,0,z);
 const casing=M.roofRib;
 for(const [y,h,top,base,mat] of [
   [.081,.16,.24,.265,M.soffit],[.186,.067,.194,.231,M.sandstone],[.563,.702,.143,.182,M.sandstone],
   [.907,.076,.196,.168,M.soffit],[.963,.067,.217,.221,M.sandstone],[1.026,.063,.196,.157,casing],
   [1.084,.059,.137,.178,M.brass],[1.144,.061,.208,.143,casing],[1.185,.029,.214,.213,M.brass],
   [1.588,.064,.231,.255,casing],[1.66,.127,.081,.223,casing],[1.736,.044,.062,.112,M.brass]]){
   cyl(p,mat,0,y,0,top,base,h,mat===casing?8:24);
 }
 ball(p,casing,0,1.783,0,.039,.069,.039);
 cyl(p,M.lampGlass,0,1.38,0,.211,.181,.384,8,true);
 for(let i=0;i<8;i++){
   const a=TAU*i/8;
   line(p,casing,V(.181*sin(a),1.19,.181*cos(a)),V(.214*sin(a),1.589,.214*cos(a)),.013,6);
 }
 for(let i=0;i<2;i++){
   const q=plane(p,M.lampGlow,0,1.376,0,1.46,1.46);q.rotation.y=i*PI/2;
 }
 post(x,z,.219,'stand');
}
function balustrade(world,x,z,length,yaw){
 const p=node(world,x,0,z,yaw);
 // Turned limestone balusters, with a recessed fillet under the bevel.
 const mould=[[.201,.129],[.271,.129],[.282,.101],[.319,.106],
  [.374,.134],[.452,.137],[.516,.116],[.61,.07],[.692,.056],
  [.744,.071],[.762,.097],[.799,.097],[.804,.082],[.837,.103],[.846,.127],[.891,.127]];
 const spindle=geo('turnedBaluster',()=>patch(14,mould.length-1,(u,v)=>{
   const [h,r]=mould[Math.round(v*(mould.length-1))];
   return [r*cos(u*TAU),h,r*sin(u*TAU),.927+.062*sin(v*PI)];
 },true));
 for(const [y,h,d,material] of [
    [.062,.124,.464,M.ledge],[.147,.058,.451,M.white],[.192,.04,.367,M.ledge],
    [.881,.064,.332,M.ledge],[.929,.048,.387,M.stone],[.96,.016,.356,M.ledge],
    [.994,.062,.431,M.ledge],[1.031,.022,.386,M.ledge]
 ])box(p,material,0,y,0,length,h,d);
 const blocks=length>50?11:4,n=blocks*10;
 for(let i=0;i<=n;i++){
   const t=length*(i/n-.5);
   if(yaw&&i===n)continue;
   if(i%10!==0){
     mesh(p,spindle,M.shell,t,0,0);
   }else{
     box(p,M.ledge,t,.582,0,.443,1.161,.447);
     for(const [height,w,h,material] of [[.168,.532,.332,M.stone],[.355,.476,.068,M.white],
      [1.034,.465,.071,M.ledge],[1.104,.528,.071,M.stone],[1.15,.574,.034,M.white]]){
       box(p,material,t,height,0,w,h,w);
     }
   }
 }
}
export async function palace(root,scene,onProgress){
 ceilingAndWalls(root);sanctuary(root);
 await onProgress?.(43);
 for(const seat of benches)bench(root,seat.x,seat.z,seat.length,seat.yaw,seat.level);
 salons(root,{portal,column,painting,galleryRoof});
 await onProgress?.(49);
 buildLoggia(root,{portal,column,painting,register,plaque,directionMark});
 await onProgress?.(54);
 await Promise.all([...sideRooms(root),garden(root,scene)]);
 for(const ex of exhibits)if(ex.figure)root.attach(ex.figure);
}
