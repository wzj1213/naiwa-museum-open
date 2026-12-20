import * as T from 'three';
import {ground,terrainPoint,max,min,sin,cos,smooth,waterLevel,tau,byRiver,riverX,riverV} from './land.js';

// Two ground-space light maps for contact shadows, road edges and grazing
// land. Objects stamp only the patches under their real world coordinates.
export function soils(low){
 function fieldMap(size,span,x0,v0){
   const src=new Uint8Array(size*size*4);
   const map=new T.DataTexture(src,size,size,T.RGBAFormat);
   map.generateMipmaps=true;map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter;
   map.anisotropy=2;
   const k=size/span;
   function stamp(x,v,a,b,turn,amount,channel=0,soft=.65){
     const cx=(x-x0)*k-.5,cy=(v-v0)*k-.5;
     const r=(a+b)*k;
     if(cx< -r||cy< -r||cx>size+r||cy>size+r)return;
     const left=max(0,Math.floor(cx-r)),right=min(size-1,Math.ceil(cx+r));
     const top=max(0,Math.floor(cy-r)),bottom=min(size-1,Math.ceil(cy+r));
     const cc=cos(turn),ss=sin(turn),xx=cc/(a*k),xy=ss/(a*k),yx=-ss/(b*k),yy=cc/(b*k);
     for(let j=top;j<=bottom;j++){
       const bv=(j-cy)*xy,cv=(j-cy)*yy;
       let idx=(j*size+left)*4+channel;
       for(let i=left;i<=right;i++,idx+=4){
         const u=(i-cx)*xx+bv,w=(i-cx)*yx+cv;
         const sq=u*u+w*w;
         if(sq>=1)continue;
         const value=(1-smooth(1-soft,1,sq))*amount*255;
         src[idx]=max(src[idx],value);
       }
     }
   }
   function weight(x,v,channel){
     const i=Math.floor((x-x0)*k),j=Math.floor((v-v0)*k);
     if(i<0||j<0||i>=size||j>=size)return 0;
     return src[4*(j*size+i)+channel]/255;
   }
   return {map,stamp,weight,info:new T.Vector3(x0,v0,span)};
 }
 const near=fieldMap(low?512:1024,144,-72,-68),far=fieldMap(low?1024:2048,890,-445,-319);
 function stamp(...args){near.stamp(...args);far.stamp(...args)}
 function path(points,r=1.7,gain=1,channel=1){
   const curve=new T.CatmullRomCurve3(points.map(([x,v])=>new T.Vector3(x,0,v)));
   const n=Math.ceil(curve.getLength()/max(.24,r*.37));
   for(const p of curve.getPoints(n))stamp(p.x,p.z,r,r,0,gain,channel,.413);
 }
 function finish(){near.map.needsUpdate=true;far.map.needsUpdate=true}
 return {stamp,path,finish,weight:far.weight,uniforms:{nearSoil:{value:near.map},farSoil:{value:far.map},local:{value:near.info},broad:{value:far.info}}};
}
const groundVert=`
 varying vec3 location;
 varying vec3 slope;
 void main(){
   location=position;slope=normal;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;
const groundFrag=`
 varying vec3 location;
 varying vec3 slope;
 uniform sampler2D nearSoil,farSoil;
 uniform vec3 local,broad;
 float dice(vec2 key){return fract(sin(dot(key,vec2(47.64,19.12)))*27880.3);}
 vec3 renderView(){
   float d=distance(cameraPosition,location);
   vec2 p=vec2(location.x,-30.-location.z);
   vec3 N=normalize(slope);
   float lambert=max(0.,dot(N,sunlight));
   float grit=field(p*.253)+.35*field(p*.78);
   float milli=texture2D(seed,p*.024).z;
   float drift=turbulence(p*.034);
   float hill=field(p*.0076+vec2(41.2,48.17));
   float dotty=field(p*.612+vec2(18.16,45.1));
   vec3 albedo;
   vec3 night;
   float contact=1.;
   if(d<802.){
     vec2 clip=(p-local.xy)/local.z;
     vec2 bc=(p-broad.xy)/broad.z;
     float nearWeight=1.-smoothstep(.41,.495,max(abs(clip.x-.5),abs(clip.y-.5)));
     vec4 mask=mix(texture2D(farSoil,bc),texture2D(nearSoil,clip),nearWeight);
     mask*=1.-smoothstep(.475,.5,max(abs(bc.x-.5),abs(bc.y-.5)));
     vec2 uv=mat2(.961,.277,-.277,.961)*p*vec2(.0272,.0202);
     uv+=vec2(.112*sin(.046*p.y+.014*p.x),.107*sin(p.x*.03-p.y*.01));
     uv+=(vec2(field(p*.025),hill)-.5)*.172+vec2(.12,-.54);
     float split=step(.583,dice(floor(uv)));
     vec2 tess=uv*vec2(1.+split,1.);
     vec2 patchId=floor(tess)+vec2(split,0.);
     float region=dice(patchId*3.7+12.3);
     vec2 edge=.5-abs(fract(tess)-.5);
     float gap=min(edge.x,edge.y);
     float rowSeed=dice(patchId+6.);
     vec2 grid=mat2(.961,.277,-.277,.961)*p;
     grid+=1.55*vec2(sin(p.y*.038+.026*p.x),sin(.043*p.x-.017*p.y))+.33*(drift-.5);
     float along=mix(grid.x,grid.y,step(.36,rowSeed));
     float freq=along*mix(.68,.598,step(.49,region))+.172*grit+.112*dotty;
     float lines=.5+.5*cos(6.28318*freq);
     lines=mix(.5,lines,1.-smoothstep(.178,.75,fwidth(freq)));
     vec3 ochre=mix(vec3(.373,.241,.052),vec3(.693,.515,.127),hill);
     vec3 grass=mix(vec3(.088,.164,.025),vec3(.356,.396,.076),drift);
     vec3 greens=mix(ochre,grass,smoothstep(.16,.396,region));
     greens=mix(greens,vec3(.034,.094,.025),smoothstep(.68,.90,region));
     float lane=smoothstep(.008,.041,gap+.028*(grit-.65));
     vec3 vineyard=mix(vec3(.059,.096,.027),vec3(.137,.182,.038),smoothstep(.122,.86,lines));
     vec3 grain=mix(greens,vineyard,smoothstep(.41,.49,region)*(1.-smoothstep(.784,.822,region)));
     grain*=.657+.171*lines+.35*grit+.145*milli+.203*(dotty-.5);
     vec3 bank=mix(vec3(.047,.082,.012),vec3(.184,.201,.038),rowSeed);
     grain=mix(bank,grain,lane);
     float farm=smoothstep(32.,63.,length(p))*(1.-smoothstep(354.,487.,length(p)));
     vec3 meadow=mix(vec3(.067,.104,.019),vec3(.379,.364,.069),smoothstep(.21,.81,drift+.09*(grit-.64)));
     albedo=mix(meadow,grain,farm);
     // Mown strips and dry seed heads below the terrace, shaded in
     // world metres so fine marks stay in place while strafing.
     if(d<90.){
       vec2 strip=p*vec2(8.32,3.71)+.617*grit;
       vec4 seedhead=texture2D(seed,p*.1241);
       float tufts=field(strip)+.514*field(strip*2.614);
       float cut=field(vec2(.231*p.x,.541*p.y)+.446*grit);
       vec3 wild=mix(vec3(.087,.133,.026),vec3(.317,.316,.067),smoothstep(.173,.933,cut+.23*(tufts-.731)));
       wild*=.391+.371*tufts+.387*seedhead.x+.288*cut;
       wild+=vec3(.192,.112,.039)*smoothstep(1.51,1.839,seedhead.z+tufts);
       albedo=mix(albedo,wild,.838*(1.-smoothstep(19.,64.,d)));
     }
     // Forest floor, riparian scrub and chalk tracks beneath the vineyards.
     albedo=mix(albedo,vec3(.049,.076,.019)*(.61+.7*drift),mask.b);
     float track=smoothstep(.19,.945,mask.g+.194*(grit-.66)+.134*(milli-.51));
     vec3 laneColour=vec3(.568,.408,.228)*(.557+.461*drift+.167*grit);
     laneColour*=.685+.331*dotty+.301*milli;
     albedo=mix(albedo,laneColour,track);
     float coast=1.-smoothstep(-55.2,-53.6,location.y);
     albedo=mix(albedo,vec3(.279,.192,.102),coast);
     albedo*=.62+.39*drift+.226*grit+.122*(milli-.49)+.114*(dotty-.5);
     contact=1.-.42*mask.r;
     lambert*=.169+.831*directSun(location);
   }else albedo=vec3(.038,.079,.067);
   if(d>320.){
     // Broad alternating spurs, silvery clearings and deep folds. Small
     // trees merge into the mountainside before single leaves disappear.
     vec2 slopeUV=p*vec2(.0138,.0114)+vec2(-.029,.008)*location.y;
     float massif=turbulence(slopeUV+.78*hill+.15*drift);
     float trench=turbulence(slopeUV*vec2(4.3,1.26)+2.5*massif);
     float wood=field(p*.206+1.861*massif);
     float sunlit=smoothstep(-.23,.38,dot(N.xz,vec2(-.873,-.412))+.49*(trench-.5));
     float patchy=.52*massif+.33*trench+.15*drift;
     float pasture=smoothstep(.451,.678,patchy+.058*(grit-.5));
     vec3 ridge=mix(vec3(.022,.049,.028),vec3(.126,.177,.072),pasture);
     vec3 grey=mix(vec3(.068,.093,.078),vec3(.247,.229,.212),pasture);
     ridge=mix(ridge,grey,smoothstep(.191,.43,1.-N.y+.281*(trench-.467)));
     ridge*=.293+.761*sunlit+.264*drift+.441*wood;
     ridge+=vec3(.095,.073,.042)*smoothstep(.461,.753,patchy)*sunlit;
     ridge=mix(ridge,vec3(.04,.067,.082),smoothstep(578.,1531.,d)*.51);
     albedo=mix(albedo,ridge,smoothstep(354.,482.,d+106.*(drift-.46)));
   }
   vec3 diffuse=vec3(1.21,1.093,.788)*(1.17*lambert*daylight(location))*contact+vec3(.128,.178,.281)*(.42+.58*contact);
   vec3 day=albedo*diffuse;
   night=vec3(.023,.026,.042)+albedo*vec3(.185,.24,.484)*(.37+.69*lambert)*contact;
   return perspectiveAir(mix(day,night,dusk),location);
 }`;
const streamFrag=`
 varying vec3 location;
 uniform sampler2D farSoil;
 uniform vec3 broad;
 uniform vec4 bridge;
 uniform vec2 riverAxis;
 float distanceToBank(vec2 p){
   float s=dot(p,riverAxis);
   float a=dot(p,vec2(riverAxis.y,-riverAxis.x));
   float center=-155.+52.*sin((s-70.)/43.)-22.*sin(s/85.);
   float bend=(52./43.)*cos((s-70.)/43.)-(22./85.)*cos(s/85.);
   float width=15.6+3.16*sin(s*.031)+2.54*sin(s*.012+1.7);
   return width-abs(a-center)/sqrt(1.+bend*bend);
 }
 vec3 renderView(){
   vec2 p=vec2(location.x,-30.-location.z);
   vec3 ray=normalize(cameraPosition-location);
   vec2 dir=normalize(vec2(-ray.x,ray.z));
   float river=turbulence(p*vec2(.071,.159)+vec2(.04*elapsed,0.));
   float wave=texture2D(seed,p*vec2(.0097,.0181)-.00041*elapsed).r;
   float ripples=texture2D(seed,p*vec2(.0051,.0138)+.00071*elapsed).b;
   float chop=(river-.5)*2.1+.782*(wave-.5)+.608*(ripples-.5);
   vec3 water=mix(vec3(.033,.133,.173),vec3(.273,.486,.555),smoothstep(.17,.76,river));
   float fresnel=pow(1.-clamp(ray.y,0.,1.),3.);
   float shore=distanceToBank(p);
   float rise=ray.y/max(.071,length(ray.xz));
   float shade=0.;
   // Trace the reflected line of sight over the same woodland and banks
   // used to place the riverside trees. Re-use the ground shadow atlas.
   for(int j=1;j<10;j++){
     float q=2.79*float(j)+chop;
     vec2 r=p+dir*q;
     vec4 mask=texture2D(farSoil,(r-broad.xy)/broad.z);
     float h=1.1+7.1*mask.b+.4*mask.r;
     float bank=1.-smoothstep(-.81,.622,distanceToBank(r));
     shade=max(shade,bank*(1.-smoothstep(h-.9,h+1.1,q*rise+chop*2.)));
   }
   vec3 reflected=mix(vec3(.503,.741,.924),vec3(.055,.121,.058),.971*shade);
   water=mix(water,reflected,.39+.545*fresnel);
   water=mix(water,vec3(.026,.071,.046),.72*(1.-smoothstep(-1.13,4.716,shore+chop)));
   vec3 night=vec3(.021,.046,.081)+.129*water;
   // Ray/plane hit on the five actual arches and their parapet. Changes
   // in head height or lateral motion shift each reflection independently.
   vec2 outward=vec2(-bridge.w,bridge.z);
   float dv=dot(dir,outward);
   float normal=dot(p-bridge.xy,outward);
   float along=dot(p-bridge.xy,bridge.zw);
   float t=(-sign(dv)*2.671-normal)/(dv+.0001);
   float projected=along+t*dot(dir,bridge.zw)+chop*1.769;
   float y=t*rise+chop*1.21;
   float arc=mod(projected+6.3,12.6)-6.3;
   float bottom=abs(arc)>5.16?-.52:1.08+sqrt(max(0.,26.52-arc*arc));
   float hit=step(.0,t)*step(abs(projected),35.634)*step(bottom,y)*step(y,9.02);
   float shadow=(1.-smoothstep(3.08,4.88,abs(normal+1.104)))*step(abs(along),35.);
   water*=.42+.58*min(1.-.61*shadow,directSun(location));
   water=mix(water,vec3(.147,.129,.088)*(.59+river),.83*hit);
   night=mix(night,vec3(.014,.018,.035),hit);
   float band=6.3-abs(arc);
   float lantern=exp(-2.72*band*band-.49*abs(y-9.98))*step(.0,t)*step(abs(projected),33.);
   night+=vec3(1.04,.52,.109)*lantern*(.21+4.16*wave*wave);
   vec3 beam=normalize(vec3(-.328,.34,-.884));
   float track=pow(max(.0,dot(beam,vec3(-ray.x,ray.y,-ray.z))),64.);
   float sparkle=track*pow(smoothstep(.188,.899,wave+.264*river),8.)*(1.-.84*shade)*(1.-hit);
   water+=vec3(1.756,1.417,.916)*sparkle;
   night+=vec3(.197,.343,.691)*sparkle;
   return perspectiveAir(mix(water,night,dusk),location);
 }`;
export function terrain(root,env,soil,low){
 // Rings keep a continuous skyline on the far ridges. Share the same
 // vertices and normals across the meridian (also visible in reflections).
 const n=low?168:246,width=low?464:704,count=16,steps=width/count;
 const coords=new Float32Array((n+1)*width*3),indices=new Uint32Array(n*width*6);
 const dx=Array.from({length:width},(_,i)=>sin(tau*i/width));
 const dv=Array.from({length:width},(_,i)=>cos(tau*i/width));
 for(let i=0,k=0;i<=n;i++){
   const r=terrainPoint(i,n);
   for(let j=0;j<width;j++){
     const x=r*dx[j],v=r*dv[j];
     coords[k++]=x;coords[k++]=ground(x,v);coords[k++]=-30-v;
     if(i===n)continue;
     const a=i*width+j,b=i*width+(j+1)%width,c=a+width,e=b+width;
     let h=(j*n+i)*6;
     indices[h++]=a;indices[h++]=b;indices[h++]=c;
     indices[h++]=b;indices[h++]=e;indices[h++]=c;
   }
 }
 const mesh=new T.BufferGeometry();
 mesh.setAttribute('position',new T.BufferAttribute(coords,3));mesh.setIndex(new T.BufferAttribute(indices,1));mesh.computeVertexNormals();
 const m=env.material(groundVert,groundFrag,{side:T.FrontSide},soil.uniforms);
 const boxes=Array.from({length:count},()=>Array.from({length:5},()=>new T.Box3()));
 const limits=[-1,56,191,475,1010,3300];
 const bands=Array.from({length:n+1},(_,i)=>{
   const min=terrainPoint(Math.max(0,i-1),n),max=terrainPoint(Math.min(n,i+1),n);
   return limits.slice(1).map((end,j)=>max>limits[j]&&min<end);
 });
 const point=new T.Vector3();
 for(let j=0;j<width;j++)for(let i=0;i<=n;i++){
   point.fromArray(coords,(i*width+j)*3);
   const r=Math.floor(j/steps);
   if(Math.abs(point.x)<30&&Math.abs(point.z)<31)continue;
   for(let k=0;k<5;k++)if(bands[i][k]){
     boxes[r][k].expandByPoint(point);
     if(j%steps===0)boxes[(r+count-1)%count][k].expandByPoint(point);
   }
 }
 // The sectors share all buffers including the index. Each draw selects
 // only the contiguous radial strips intersected by the eye's view.
 const land=[];
 for(let i=0;i<count;i++){
   const g=new T.BufferGeometry();
   g.setAttribute('position',mesh.attributes.position);
   g.setAttribute('normal',mesh.attributes.normal);
   g.setIndex(mesh.index);g.setDrawRange(i*n*steps*6,n*steps*6);
   g.boundingBox=new T.Box3();
   for(const box of boxes[i])if(!box.isEmpty())g.boundingBox.union(box);
   g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
   const chunk=new T.Mesh(g,m);
   chunk.userData.landBands=boxes[i].filter(b=>!b.isEmpty());
   chunk.name='Valley '+i;chunk.renderOrder=248;root.add(chunk);land.push(chunk);
 }
 const water=new T.PlaneGeometry(1890,1890);water.rotateX(-Math.PI/2);water.translate(0,waterLevel,-30);
 const [u,v]=byRiver(142),[a,b]=byRiver(142.1);
 const yaw=Math.atan2(b-v,a-u)-Math.PI/2;
 const uniforms={...soil.uniforms,bridge:{value:new T.Vector4(u,v,cos(yaw),sin(yaw))},riverAxis:{value:new T.Vector2(riverX,riverV)}};
 const river=new T.Mesh(water,env.material(groundVert,streamFrag,{side:T.FrontSide},uniforms));
 river.name='The river';river.renderOrder=250;root.add(river);
 return {land,river};
}
