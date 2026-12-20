import * as T from 'three';
import {courtLight,metalReflection} from './court.js';
import {skyDirection,skyLight} from './skylight.js';
import {textureSurface, minerals} from './finishes.js';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {clamp,reduce,isModal} from './base.js';
import {sharedClock} from './hours.js';
import {galleryClock} from './gallery-clock.js';

// Linear scene light is kept above white up to the final display transform.
// Render the penumbra, dust-filled air and the lens in separate resolutions.
const vertex=`varying vec2 st;
void main(){
 st=uv;
 gl_Position=vec4(position.xy,0.,1.);
}`;
const common=`varying vec2 st;
uniform sampler2D colorTex, zTex;
uniform vec2 lens, screen, clip;
uniform float clock;
uniform vec3 origin;
uniform mat3 cameraBasis;
float zAt(vec2 q){
 float z=texture2D(zTex,q).r;
 return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));
}
vec3 viewPoint(vec2 uv){
 return vec3((2.*uv-1.)*lens,-1.)*zAt(uv);
}
float powder(vec2 q){
 return fract(52.98287 * fract(dot(q,vec2(.06711056,.00583715))));
}`;
// A ray at the gallery's sun angle reaches the north-west clerestory.
// Reuse the three projected windows in both the air and the marble pass.
const apertures=skyDirection+`
float windowRay(vec2 q,vec2 n,float softness){
 float h=(8.84+dot(q,n))/dot(n,lightSlope);
 vec2 hit=q-lightSlope*h;
 float w=dot(hit,vec2(-n.y,n.x));
 float arch=length(vec2(w,max(0.,h-.57)))-.89;
 float lit=1.-smoothstep(-softness,softness,max(arch,-1.57-h));
 float bar=abs(abs(w)-.325);
 return lit*(.71+.29*smoothstep(0.,softness+.09,bar));
}
float galleryWindows(vec2 q,float softness){
 return windowRay(q,vec2(.92388,.382683),softness)
    +.88*windowRay(q,vec2(.707107),softness)
    +.58*windowRay(q,vec2(.382683,.92388),softness);
}
`;
const air=common+apertures+`
vec3 neighbor(vec3 p, vec2 delta){
 vec3 a=viewPoint(st+delta)-p, b=p-viewPoint(st-delta);
 return abs(a.z)<abs(b.z)?a:b;
}
float occlusion(vec3 p,float seed) {
 if(p.z< -35.)return 1.;
 vec3 N=normalize(cross(neighbor(p,vec2(screen.x,0.)),neighbor(p,vec2(0.,screen.y))));
 float r=clamp(-p.z*.055,.145,.92);
 float scale=clamp(r/(-p.z*2.*lens.y),screen.y*6.,.142);
 vec2 rUv=scale*vec2(lens.y/lens.x,1.);
 float a=seed*6.2831853;
 vec2 d=vec2(cos(a),sin(a));
 mat2 stepDir=mat2(-.737369,.675490,-.675490,-.737369);
 float blocking=0.;
 for(int i=0;i<NS;i++){
   d=stepDir*d;
   float t=(float(i)+.55+seed*.4)/float(NS);
   vec2 q=st+rUv*d*(t*t*.93+.025);
   vec3 diff=viewPoint(q)-p;
   float dist=max(length(diff),.0004);
   float angle=dot(N,diff)/dist;
   float h=max(0.,angle-.068-.0012/dist);
   blocking+=h*(1.-smoothstep(.15,1.18,dist/r));
 }
 return clamp(1.-3.42*blocking/float(NS),.19,1.);
}
// Light through the actual circular opening. Work in the plane of the
// skylight so its volume and the pool hitting the floor always coincide.
float shaft(vec3 p){
 if(p.z>30.){
   vec2 a=mod(p.xz-vec2(0.,30.),24.)-12.;
   vec2 offset=a-(11.2-p.y)*lightSlope;
   float pool=exp(-.094*dot(offset+vec2(2.4,1.8),offset+vec2(2.4,1.8)));
   float rib=.62+.38*smoothstep(.2,.8,cos(2.81*offset.x+1.3*offset.y));
   return pool*rib*.41*(1.-smoothstep(9.3,12.,p.y));
 }
 // The two banks of arches shade the air just as they shade the paving.
 // A view against the sun catches dust around the lip of the fountain.
 if(p.z< -12.){
   float opening=p.z< -14.5?-28.73:-14.5;
   float dz=p.z-opening;
   float span=abs(mod(p.x-dz+3.74,7.49)-3.745);
   float y=p.y+dz/lightSlope.y;
   float stone=length(vec2(span,max(0.,y-3.67)));
   float transmission=1.-smoothstep(3.22,3.62,stone);
   transmission=max(transmission,smoothstep(7.84,8.13,y));
   vec2 pool=p.xz-vec2(0.,-22.08);
   float spray=exp(-1.2*abs(length(pool)-2.61)-1.736*abs(p.y-.754));
   float air=smoothstep(-32.,-28.,p.z)*.021*transmission+.071*spray;
   return air+.007;
 }
 float mainBeam=0.;
 vec2 well=p.xz+vec2(.94,2.49);
 if(abs(well.x)<10.&&abs(well.y)<10.){
   float up=clamp(p.y/11.87,0.,1.);
   vec2 q=well-(11.87-p.y)*lightSlope;
   float panes=galleryWindows(q,.154+.311*(1.-up));
   float detail=.9+.11*sin(q.x*9.89-5.37*q.y+.042*clock)+.059*sin(7.03*q.x+16.43*q.y);
   mainBeam=panes*detail*(.395+.513*up)*(1.-smoothstep(11.94,13.27,p.y));
   vec2 top=well-vec2(.027,.018)*(26.3-p.y);
   mainBeam+=.139*exp(-dot(top,top)*.386)*(.63+.48*up);
 }
 vec2 sky=p.xz-vec2(19.8,1.)-(12.-p.y)*lightSlope;
 float stripes=.12+.88*smoothstep(-.8,-.50,cos(2.124*sky.y));
 float east=exp(-.057*dot(sky,sky*vec2(1.,.32)));
 vec2 tracery=(p.xy-vec2(0.,8.17))+(30.-p.z)*vec2(.19,.62);
 float south=exp(-.434*dot(tracery,tracery))*smoothstep(16.,28.,p.z);
 return mainBeam+east*stripes*.16+.16*south;
}
void main(){
 vec3 p=viewPoint(st);
 float seed=powder(gl_FragCoord.xy);
 float shade=occlusion(p,seed);
 vec3 direction=cameraBasis*normalize(p);
 float d=min(34.,length(p));
 if(direction.y>.04)d=min(d,(14.3-origin.y)/direction.y);
 float veil=0.;
 for(int i=0;i<NV;i++){
   float a=(float(i)+seed)/float(NV);
   vec3 v=origin+direction*(a*d);
   veil+=shaft(v);
 }
 float face=max(0.,dot(direction,sunlight));
 veil*=d*(.123+.621*pow(face,3.))/float(NV);
 gl_FragColor=vec4(shade,veil,0.,-p.z);
}`;
const spread=`varying vec2 st;
uniform sampler2D source;
uniform vec2 unit;
uniform float threshold;
vec3 sampleLight(vec2 uv){
 vec3 a=max(texture2D(source,uv).rgb,vec3(0.));
 float k=max(max(a.x,a.y),a.z);
 return min(vec3(8.),a*mix(1.,smoothstep(.51,1.65,k),threshold));
}
void main(){
 vec2 x=vec2(unit.x,0.),y=vec2(0.,unit.y);
 vec3 a=sampleLight(st)*4.;
 a+=sampleLight(st+x)+sampleLight(st-x)+sampleLight(st+y)+sampleLight(st-y);
 a+=.5*(sampleLight(st+x+y)+sampleLight(st-x-y)+sampleLight(st-x+y)+sampleLight(st+x-y));
 gl_FragColor=vec4(a*.10,1.);
}`;
const finish=common+skyDirection+`
uniform sampler2D scatter,haloA,haloB,haloC,haloD,haloE;
uniform vec2 stepAir;
uniform float bloom,stops,airK,aoK;
vec2 haze(float depth){
 vec2 values=vec2(0.);
 float tot=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
   vec2 offset=vec2(float(i),float(j));
   vec4 ab=texture2D(scatter,st+offset*stepAir);
   float dz=abs(depth-ab.a);
   float w=exp(-.58*dot(offset,offset)-min(15.,dz*59./max(1.,depth)));
   values+=w*ab.rg;
   tot+=w;
 }
 return tot<=1e-4?vec2(1.,0.):values/tot;
}
vec3 lensGlow(){
 return texture2D(haloA,st).rgb*.12+texture2D(haloB,st).rgb*.17+
   texture2D(haloC,st).rgb*.22+texture2D(haloD,st).rgb*.25+texture2D(haloE,st).rgb*.24;
}
vec3 film(vec3 x){
 // A soft shoulder retains detail in gilding, veined stone and the
 // bright clouds. Put warmth in sunlight, cooler colour in the shade.
 x=max(x,vec3(0.))*stops;
 float day=smoothstep(.17,.37,airK);
 float garden=(1.-smoothstep(-16.,-10.,origin.z))*day;
 x*=mix(1.,.982,garden);
 vec3 u=x*.614;
 vec3 curve=(u*(2.51*u+.03))/(u*(2.43*u+.59)+.14);
 vec3 linear=1.-exp(-pow(max(vec3(0.),x-.015)*1.183,vec3(1.115)));
 curve=mix(linear,curve,.08+.88*day);
 float luma=dot(curve,vec3(.234,.667,.099));
 curve=mix(vec3(luma),curve,1.064-.078*garden);
 vec3 shadows=mix(vec3(.898,.961,1.084),vec3(.923,.981,1.132),garden);
 vec3 light=mix(vec3(1.023,.994,.946),vec3(1.036,1.,.967),garden);
 curve*=mix(shadows,light,smoothstep(.09,.738,luma));
 return curve+vec3(.004,.005,.007);
}
void main(){
 float depth=zAt(st);
 vec2 media=haze(depth);
 vec2 q=st*2.-1.;
 float off=dot(q,q)*.48;
 vec3 raw=texture2D(colorTex,st).rgb;
 float farAway=smoothstep(22.,52.,depth)*(1.-smoothstep(53.,68.,depth));
 vec2 k=screen*(1.084+farAway*1.23)*clamp(.001/screen.y,.85,1.44);
 vec3 soft=texture2D(colorTex,st+k*vec2(.98,.25)).rgb+texture2D(colorTex,st-k*vec2(.98,.25)).rgb+
 texture2D(colorTex,st+k*vec2(-.25,.98)).rgb+texture2D(colorTex,st-k*vec2(-.25,.98)).rgb;
 vec3 detail=clamp(raw-soft*.25,-.093*raw,.09*raw);
 raw=mix(raw+detail*.384,soft*.25,farAway*.51);
 float strength=(1.-media.x)*aoK;
 raw*=max(vec3(.14),vec3(1.)-strength*vec3(.92,1.,1.02));
 vec3 halo=lensGlow()*bloom;
 vec3 col=raw+halo*vec3(1.,.905,.707);
 col=mix(col,mix(vec3(.22,.39,.81),vec3(1.52,1.15,.73),smoothstep(.1,.42,airK)),1.-exp(-media.y*airK*mix(.51,1.19,smoothstep(.26,.92,st.y))));
 vec3 axis=cameraBasis*normalize(vec3(q*lens,-1.));
 float backlit=pow(max(0.,dot(axis,sunlight)),13.);
 float openSky=(1.-smoothstep(-13.6,-9.1,origin.z))*smoothstep(.17,.38,airK);
 col+=vec3(.33,.233,.139)*backlit*openSky*smoothstep(1.,17.,depth);
 col*=1.-(.25-.093*openSky)*off;
 col=film(col);
 float noise=powder(gl_FragCoord.xy)-.5;
 col+=noise*(.010*sqrt(max(0.,col.g))+.001);
 gl_FragColor=vec4(max(vec3(0.),col),1.);
 #include <colorspace_fragment>
}`;
export function daylight(renderer,scene,camera,small,soft){
 const ctx=renderer.getContext();
 if(!ctx.getExtension('EXT_color_buffer_float')){
   return {draw:(t,studio)=>renderer.render(studio||scene,camera),resize:()=>{}};
 }
 const maxSamples=ctx.getParameter(ctx.MAX_SAMPLES);
 const depth=new T.DepthTexture(1,1,T.UnsignedIntType);
 const sceneTarget=new T.WebGLRenderTarget(1,1,{
    format:T.RGBAFormat,type:T.HalfFloatType,depthTexture:depth,
    samples:soft?0:small?2:Math.min(4,ctx.getParameter(ctx.MAX_SAMPLES)),
    resolveDepthBuffer:true
 });
 const intermediate=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
 const shadow=intermediate(),pyramid=Array.from({length:5},intermediate);
 const U=x=>({value:x});
 const shared={
   colorTex:U(sceneTarget.texture),zTex:U(depth),clock:U(0),origin:U(camera.position),cameraBasis:U(new T.Matrix3()),
   screen:U(new T.Vector2()),clip:U(new T.Vector2(camera.near,camera.far)),lens:U(new T.Vector2())
 };
 const make=(fragmentShader,uniforms,defines={})=>new FullScreenQuad(new T.ShaderMaterial({
    vertexShader:vertex,fragmentShader,uniforms,defines,depthTest:false,depthWrite:false,toneMapped:false
 }));
 const penumbra=make(air,shared,{NS:small?11:19,NV:small?13:23});
 const scale=make(spread,{unit:U(new T.Vector2()),source:U(null),threshold:U(1)});
 const settings={
    ...shared,scatter:U(shadow.texture),stepAir:U(new T.Vector2()),bloom:U(.235),stops:U(1.11),airK:U(.93),aoK:U(.97)
 };
 pyramid.forEach((p,i)=>settings['halo'+'ABCDE'[i]]=U(p.texture));
 const output=make(finish,settings);
 function resize(w,h,samples,moving=false){
   samples=Math.min(samples,maxSamples);
   if(samples!==sceneTarget.samples){sceneTarget.dispose();sceneTarget.samples=samples}
   w=Math.max(2,Math.floor(w));h=Math.max(2,Math.floor(h));
   sceneTarget.setSize(w,h);
   // During sustained GPU pressure sample the *soft* occlusion and shafts
   // at a lower resolution. Geometry, gilding, type and the shutter retain
   // their own resolution and the still view restores the full pass.
   const ratio=moving?(small?.375:.45):small?.45:.60;
   shadow.setSize(Math.max(1,Math.round(w*ratio)),Math.max(1,Math.round(h*ratio)));
   settings.stepAir.value.set(1.03/shadow.width,1.03/shadow.height);
   for(let i=0;i<pyramid.length;i++)pyramid[i].setSize(Math.max(1,w>>(i+1)),Math.max(1,h>>(i+1)));
   shared.screen.value.set(1/w,1/h);
   const ty=Math.tan(camera.fov*Math.PI/360);
   shared.lens.value.set(ty*camera.aspect,ty);
 }
 function drawPass(time,studio,pass){
   shared.cameraBasis.value.setFromMatrix4(camera.matrixWorld);
   const tangent=Math.tan(camera.fov*Math.PI/360)/camera.zoom;
   shared.lens.value.set(tangent*camera.aspect,tangent);
   shared.clock.value=time;
   renderer.setRenderTarget(sceneTarget);
   renderer.render(studio||scene,camera);
   renderer.setRenderTarget(shadow);
   penumbra.render(renderer);
   let src=sceneTarget;
   const controls=scale.material.uniforms;
   for(const level of pyramid){
     renderer.setRenderTarget(level);
     controls.source.value=src.texture;
     controls.unit.value.set(1.48/src.width,1.48/src.height);
     controls.threshold.value=src===sceneTarget?1:0;
     scale.render(renderer);
     src=level;
   }
   renderer.setRenderTarget(null);
   const density=settings.airK.value;
   const intensity=settings.stops.value;
   if(studio){settings.airK.value=0;settings.stops.value*=.795;}
   // Average into the existing drawing buffer. All depth, reflection and
   // bloom targets can be reused even on a shared-memory GPU.
   const clear=renderer.autoClear,m=output.material;
   try{
     if(pass){
       renderer.autoClear=false;
       m.blending=T.CustomBlending;
       m.blendSrc=T.ConstantAlphaFactor;
       m.blendDst=T.OneMinusConstantAlphaFactor;
       m.blendAlpha=1/(pass+1);
     }
     output.render(renderer);
   }finally{
     m.blending=T.NormalBlending;
     renderer.autoClear=clear;
     settings.airK.value=density;settings.stops.value=intensity;
   }
 }
 const two=[[.25,-.25],[-.25,.25]];
 const four=[[-.375,.125],[.125,.375],[.375,-.125],[-.125,-.375]];
 function draw(time,studio=null,samples=1){
   if(samples<2||soft){drawPass(time,studio,0);return}
   // Rotated samples of a single still. No movement, cloth, particles or
   // network poses are advanced between the exposures.
   const projection=camera.projectionMatrix,e=projection.elements;
   const x=e[8],y=e[9],pattern=samples===2?two:four;
   try{
     for(let j=0;j<pattern.length;j++){
       e[8]=x+pattern[j][0]*2/sceneTarget.width;
       e[9]=y+pattern[j][1]*2/sceneTarget.height;
       camera.projectionMatrixInverse.copy(projection).invert();
       drawPass(time,studio,j);
     }
   }finally{
     e[8]=x;e[9]=y;
     camera.projectionMatrixInverse.copy(projection).invert();
   }
 }
 // Compile for the actual linear scene target, not the display's sRGB
 // framebuffer. The latter would build a second set of unused programs.
 function warm(){
   const output=renderer.getRenderTarget();
   try{
     renderer.setRenderTarget(sceneTarget);
     return renderer.compileAsync(scene,camera);
   }finally{renderer.setRenderTarget(output)}
 }
 return {draw,resize,settings,warm};
}

import {materials as M, maps, V} from './fabric.js';
const surfaces=apertures+skyLight+`
uniform float moonlight, shimmer, skyTime;
varying vec3 place;
float sat(float x){return clamp(x,0.,1.);}
vec3 galleryLight(vec3 wp,vec3 lamp,vec3 n,vec3 v,float metal,float rough) {
 vec3 diff=lamp-wp;
 float fall=1./(.44+dot(diff,diff));
 vec3 l=normalize(diff);
 vec3 h=normalize(l+v);
 float cosL=max(.0,dot(n,l));
 float gloss=pow(sat(dot(n,h)),mix(130.,12.,rough));
 float reflection=(1.+metal*1.4)*gloss;
 return (vec3(1.,.56,.186)*cosL+vec3(1.,.73,.36)*reflection)*fall;
}
`;
// The loggia and its roof get direct sun, a blue vault and warm light
// reflected off the paving. Wall lights from the interior stay indoors.
const exteriorLight=`
 vec3 N=normalize((vec4(normal,0.)*viewMatrix).xyz);
 vec3 V=normalize(cameraPosition-place);
 float up=clamp(.52+.48*N.y,0.,1.);
 float night=moonlight;
 vec3 albedo=diffuseColor.rgb*(1.-metalnessFactor);
 vec3 direct=reflectedLight.directDiffuse+reflectedLight.directSpecular;
 vec3 indirect=reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular;
 vec3 sky=mix(vec3(.532,.605,.639),vec3(.667,.776,.893),up);
 vec3 bounce=mix(vec3(.134,.112,.077),vec3(.021,.024,.022),up);
 float ground=1.-exp(-2.25*max(0.,place.y));
 vec3 outside=direct*vec3(1.058,1.094,1.123)+indirect*sky+albedo*bounce;
 outside*=.914+.086*ground;
 vec3 dusk=direct*vec3(.488,.713,1.04)+indirect*vec3(.51,.822,1.29);
 float distanceToLamp=length(vec3(abs(abs(place.z+21.625)-6.505),abs(mod(place.x,7.52)-3.76),place.y-1.337));
 dusk+=albedo*vec3(1.26,.712,.265)/(.83+distanceToLamp*distanceToLamp)*.603;
 outgoingLight=mix(outside,dusk,night)+totalEmissiveRadiance;
 #include <opaque_fragment>
`;
const lightingCode=`
vec3 P=place;
vec3 N=normalize((vec4(normal,0.)*viewMatrix).xyz);
vec3 V=normalize(cameraPosition-P);
float F=pow(1.-sat(dot(N,V)),3.);
float night=moonlight;
float metal=metalnessFactor;
float outdoors=1.-smoothstep(-13.2,-11.33,P.z);
float footShade=smoothstep(0.,.39,P.y);
float central=(1.-smoothstep(10.52,11.52,abs(P.x)))*(1.-smoothstep(13.3,14.8,P.z));
vec2 well=P.xz+vec2(.94,2.49);
vec2 lightAtRoof=well-lightSlope*(11.87-P.y);
float circleOfLight=0.;
if(central>0.&&P.y<13.6){
 float panels=galleryWindows(lightAtRoof,.12+.15*sat(1.-P.y/12.));
 float reflected=.44*exp(-.036*dot(well,well));
 circleOfLight=min(1.21,.151+panels*.79+reflected+.52*(1.-smoothstep(.781,2.19,length(well))));
}
float sanctuary=1.-smoothstep(1.98,5.291,length(well));
float portal=1.-smoothstep(-11.98,-8.,P.z);
float door=1.-smoothstep(5.1,5.54,abs(P.x-1.*(P.z+12.)+4.4));
float sideWindow=exp(-.079*(P.z-3.)*(P.z-3.))*smoothstep(13.,20.,abs(P.x));
float sideGlass=(1.-smoothstep(7.2,8.9,abs(P.x-20.-lightSlope.x*(11.-P.y))))*smoothstep(-12.,-7.5,P.z);
float longGallery=exp(-.056*(P.z-22.)*(P.z-22.));
float row=exp(-.086*pow(abs(mod(P.x+6.8-lightSlope.x*(11.-P.y),14.5)-7.25),2.));
float sunPool=mix(.51*sideGlass+.13*sideWindow+.21*longGallery*row,circleOfLight,central);
sunPool=mix(max(sunPool,portal*(.09+.29*door)),1.,outdoors);
vec2 salon=mod(P.xz-vec2(0.,30.),24.)-12.;
if(P.z>30.){
 vec2 light=salon-lightSlope*(11.2-P.y);
 bool east=P.x>0.;
 bool rear=P.z>54.;
 bool barrel=(P.x< -24.&&rear)||(P.x>24.&&!rear);
 bool tiles=P.x>0.&&P.x<24.;
 bool garden=P.x<0.&&P.x> -24.&&rear;
 float radius=P.x>24.?7.19:P.x< -24.?4.2:5.65;
 float panel=1.-smoothstep(radius-.18,radius+.3,length(light));
 if(tiles){
    vec2 span=rear?vec2(5.7,7.6):vec2(6.77,5.02);
    vec2 spot=salon-lightSlope*(9.45-P.y);
    vec2 k=abs(spot)/span;
    vec2 strips=smoothstep(vec2(.016),vec2(.094),abs(fract(k*4.+.5)-.5));
    panel=(1.-smoothstep(.98,1.024,max(k.x,k.y)))*(.19+.81*strips.x*strips.y);
 }
 if(barrel)panel=.69*exp(-.037*dot(light,light*vec2(1.,.41)));
 if(garden)panel=.85*(1.-smoothstep(8.7,11.7,abs(light.x)))*(.38+.62*smoothstep(-.95,-.61,-cos(2.0944*light.y)));
 sunPool=(.041+panel*.973)*(1.-smoothstep(10.,11.81,max(abs(salon.x),abs(salon.y))));
}
// Project the upper lantern and the clerestory mullions onto the floor
// and the relief of each bronze. The moving eye sees the same world grid.
bool tribune=abs(P.x)>29.01&&P.z<29.99&&P.z>=-12.08;
if(tribune){
 vec2 q=P.xz-vec2(sign(P.x)*38.5,P.z<14.?1.:22.);
 vec2 pane=q-(17.91-P.y)*lightSlope;
 vec2 halfSize=P.z<14.?vec2(4.83,10.58):vec2(3.95,6.51);
 vec2 opening=1.-smoothstep(halfSize-.34,halfSize+.29,abs(pane));
 vec2 cell=abs(fract(pane/vec2(1.2075,1.176)+.5)-.5);
 vec2 strips=smoothstep(vec2(.012),vec2(.091),cell);
 float skylight=opening.x*opening.y*(.36+.64*strips.x*strips.y);
 float run=max(0.,P.x-(P.x<0.?-47.77:29.23));
 float h=P.y+run/.7577-10.95;
 float span=mod(P.z-run+4.08,8.16)-4.08;
 float windows=(1.-smoothstep(1.6,1.97,length(vec2(span,max(0.,h-1.45)))))*smoothstep(-.11,.1,h);
 float grille=.39+.61*smoothstep(.019,.105,abs(fract(span*1.72+.5)-.5));
 float wash=exp(-.021*dot(q,q*vec2(1.,.42)));
 sunPool=.071+.39*wash+1.31*skylight+.97*windows*grille;
 if(P.z<14.)footShade=smoothstep(5.94,6.57,P.y);
}
float precast=.587+.162*portal+.118*footShade+.116*sanctuary;
// Marble outside the light pool keeps a cool indirect contribution.
float incidence=sat(dot(N,sunlight));
float amount=precast+.676*sunPool*incidence-.084*sanctuary+.092*outdoors;
float maxChannel=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
float unshadowed=sat((reflectedLight.directDiffuse.r/max(.02,maxChannel)-.28)*1.34);
amount*=1.-.41*(1.-unshadowed)*sunPool;
vec3 wash=mix(vec3(.777,.928,1.14),vec3(1.111,1.065,.986),sat(.09+.91*sunPool+.24*sanctuary));
vec3 lit=mix(vec3(amount)*wash,vec3(.81+.37*sunPool),metal);
vec3 evening=mix(vec3(.39,.64,.98),vec3(.648,.802,1.23),sunPool);
outgoingLight*=mix(lit,evening,night);
vec3 ambient=vec3(.033,.045,.073)*(.33+portal)*(1.-night);
outgoingLight+=diffuseColor.rgb*(1.-metal)*ambient;

// Grazing gallery lights at the heads of the wall bays.
vec3 lamps=vec3(0.);
if(P.z<14.&&P.z> -12.){
 if(abs(P.x)<11.1){
   lamps=galleryLight(P,vec3(6.56,5.22,-8.68),N,V,metal,roughnessFactor)*6.6;
   vec3 spot=vec3(sign(P.x)*8.7,5.1,P.z<3.?-2.21:10.75);
   lamps+=galleryLight(P,spot,N,V,metal,roughnessFactor)*(P.z<3.?1.45:4.15);
 }else{
   if(P.x< -11.){
    vec3 west=vec3(-26.24,5.44,P.z<.1?-3.45:P.z>8.5?10.71:4.25);
    lamps=galleryLight(P,west,N,V,metal,roughnessFactor)*6.71;
   }else{
    lamps=galleryLight(P,vec3(18.1,5.12,.94),N,V,metal,roughnessFactor)*5.31;
    lamps+=galleryLight(P,vec3(26.2,5.4,-2.33),N,V,metal,roughnessFactor)*4.68;
   }
 }
}
if(P.z>30.){
  // Blend neighbouring bays at the pilaster rather than switching lights
  // part way across a frame. Keep the light out of the central doorway.
  vec2 edge=abs(salon);
  float crosswall=min(edge.x,edge.y);
  bool eastwest=edge.x>edge.y;
  vec2 centre=P.xz-salon;
  bool outer=eastwest?abs(centre.x+sign(salon.x)*12.)>47.:
    ((centre.y>54.&&salon.y>0.)||(centre.y<54.&&salon.y<0.&&abs(centre.x)>24.));
  float spacing=outer?7.75:7.18;
  vec2 lens=eastwest?vec2(9.82,spacing):vec2(spacing,9.82);
  vec2 side=centre+sign(salon)*lens;
  vec2 mid=centre+sign(salon)*(eastwest?vec2(9.74,0.):vec2(0.,9.74));
  float weight=smoothstep(2.41,5.52,crosswall);
  lamps=galleryLight(P,vec3(side.x,5.72,side.y),N,V,metal,roughnessFactor)*weight*5.41;
  if(outer&&weight<1.)lamps+=galleryLight(P,vec3(mid.x,6.05,mid.y),N,V,metal,roughnessFactor)*(1.-weight)*6.55;
  float skylight=.181+.092*(1.-smoothstep(1.,10.6,length(salon)));
  float crown=exp(-1.67*abs(P.y-8.13));
  outgoingLight+=diffuseColor.rgb*(1.-metal)*mix(skylight*vec3(1.,.906,.804),.079*vec3(.74,.86,1.24),night);
  outgoingLight+=vec3(.34,.249,.156)*crown*mix(.67,1.23,night);
}
else if(P.z>14.){
 vec3 spot=vec3(floor((P.x+4.69)/9.38)*9.38,5.49,27.1);
 lamps=galleryLight(P,spot,N,V,metal,roughnessFactor)*6.58;
}
if(P.z< -12.){
 lamps=galleryLight(P,vec3(0.,4.28,-19.55),N,V,metal,roughnessFactor)*5.63;
}
if(tribune){
 bool salon=P.z<14.;
 vec2 q=P.xz-vec2(sign(P.x)*38.5,salon?1.:22.);
 vec3 lamp=salon?vec3(sign(P.x)*(38.5+3.54*sign(abs(P.x)-38.5)),11.629,sign(q.y)*4.42+.61)
              :vec3(sign(P.x)*36.26,10.877,23.356);
 lamps=galleryLight(P,lamp,N,V,metal,roughnessFactor)*(salon?8.51:15.6);
 float sill=exp(-6.4*abs(P.y-14.19));
 float warm=exp(-.058*dot(q,q));
 vec3 radiance=vec3(1.,.592,.206)*(.047+warm*.29+sill*.29);
 outgoingLight+=radiance*(diffuseColor.rgb+.68*metal)*(.149+.934*night)*(.38+.66*sat(.5+.5*N.y));
 if(!salon)outgoingLight+=vec3(.964,.594,.16)*exp(-.309*abs(q.y)-.384*abs(abs(P.x)-46.5))*(.03+.288*night);
}else if(P.y>=6.&&P.z>4.8&&P.z<13.&&abs(P.x)>12.&&abs(P.x)<28.93){
 lamps=galleryLight(P,vec3(20.*sign(P.x),10.2,8.1),N,V,metal,roughnessFactor)*7.733;
}
outgoingLight+=lamps*mix(.236,.672,night)*(diffuseColor.rgb+metal*.81);
// The lantern is a second room above the vault. Keep the gold light
// physically along the carved cornices and the lip of the lantern.
if(P.y>8.85&&central>0.){
 float h=P.y;
 float radial=length(well);
 float mask=central*(1.-outdoors)*smoothstep(8.85,9.3,h);
 float sill=exp(-6.2*abs(h-10.07))+1.23*exp(-4.23*abs(h-14.16));
 float eye=exp(-.89*abs(radial-1.87))*smoothstep(23.22,24.75,h);
 float falloff=smoothstep(8.22,8.52,radial)*(1.-smoothstep(9.6,10.2,radial));
 vec3 wash=diffuseColor.rgb*(1.-metal*.70);
 vec3 gold=vec3(1.,.611,.231);
 vec3 high=vec3(.513,.732,1.);
 vec3 cornice=(wash+.69*metal)*gold*sill*mix(.31,.81,night);
 float shine=dot(N,normalize(vec3(-.37,.9,-.217)))*.48+.52;
 vec3 drum=high*wash*mix(.28,.132,night)*(.333+.724*shine);
 vec3 cloud=vec3(.991,.846,.628)*(.119+.181*shine)*wash;
 vec3 zenith=eye*mix(vec3(.97,.81,.6),vec3(.592,.392,.146),night)*(.43+wash+.35*metal);
 outgoingLight+=mask*(falloff*(cornice+drum)+zenith+cloud*smoothstep(13.8,14.5,h)*mix(.8,.44,night));
 outgoingLight+=mask*metal*gold*(.23+.55*F)*mix(.78,1.14,night);
}
float glaze=exp(-4.84*abs(8.51-P.y))*smoothstep(.19,.77,1.-abs(N.y));
outgoingLight+=glaze*vec3(.224,.159,.088)*mix(1.,.62,night)*(1.-outdoors);
vec3 toAngel=vec3(-1.014,4.71,-3.16)-P;
float edgeLight=F*max(.07,dot(N,normalize(toAngel))+.42);
outgoingLight+=vec3(1.21,.736,.314)*(edgeLight*3.48+.093)/(1.6+dot(toAngel,toAngel)*.76);
vec3 face=P-vec3(-.875,3.94,-1.52);
float headLight=exp(-.182*dot(face,face));
float sacrum=pow(sat(dot(N,normalize(vec3(-.374,.746,.56)))),1.42);
outgoingLight+=diffuseColor.rgb*(.059+sacrum)*headLight*mix(vec3(.363,.331,.301),vec3(.986,.852,.69),night);
if(P.y<1.06&&P.y>.06)outgoingLight*=.75+P.y*.236;
outgoingLight+=F*.055*mix(vec3(.88,.9,1.),vec3(.32,.48,.91),night)*diffuseColor.rgb;
#include <opaque_fragment>
`;
// View-dependent glints from the actual oculus and the tall arched light
// wells. A satin surface broadens the reflected contours. Only the carved
// pieces and architectural details need this more expensive lobe.
const galleryReflection=`
 vec3 bounce=reflect(-V,N);
 float spread=.04+roughnessFactor*roughnessFactor*1.74;
 vec2 ceilingSpot=well+bounce.xz*max(0.,11.87-P.y)/max(.01,bounce.y);
 float aperture=(1.-smoothstep(.41+spread,2.12+spread*6.,abs(length(ceilingSpot)-8.85)))*smoothstep(.01,.14,bounce.y);
 aperture+=.72*(1.-smoothstep(.93,2.03+spread*6.,length(well+bounce.xz*max(0.,24.9-P.y)/max(.01,bounce.y))))*smoothstep(.05,.56,bounce.y);
 vec2 port=P.xy+bounce.xy*(12.+P.z)/max(.01,-bounce.z)-vec2(-4.4,2.63);
 float curve=length(vec2(port.x,max(0.,port.y)));
 float arch=(1.-smoothstep(5.48-spread*7.,5.48+spread*7.,curve))*smoothstep(-1.,.8,port.y+2.68)*smoothstep(.05,.31,-bounce.z);
 float panel=exp(-abs(bounce.x+.136)*3.17)*smoothstep(.0,.33,bounce.y);
 float fresnel=.045+.448*pow(1.-sat(dot(V,N)),4.);
 #ifdef CARVED
  // The rough cut and the recesses under the arms scatter the sky.
  fresnel=.046+.236*pow(1.-sat(dot(V,N)),3.5);
  #ifdef USE_COLOR
   fresnel*=smoothstep(.134,.91,vColor.r);
  #endif
 #endif
 float widthK=1.18-smoothstep(.08,.84,roughnessFactor);
 vec3 glint=mix(vec3(.868,.978,1.22),vec3(.31,.419,.754),moonlight);
 if(tribune){
   vec2 glass=P.xz-vec2(38.5*sign(P.x),P.z<14.?1.:22.)+bounce.xz*max(0.,17.94-P.y)/max(.01,bounce.y);
   vec2 haze=vec2(1.2,1.837)*(spread*3.9+.15);
   vec2 apertureSize=P.z<14.?vec2(4.83,10.58):vec2(3.95,6.51);
   vec2 reflection=1.-smoothstep(apertureSize-haze,apertureSize+haze,abs(glass));
   panel+=reflection.x*reflection.y*2.781*smoothstep(.1,.45,bounce.y);
 }
 vec3 domeLight=glint*(aperture*1.933+arch*.959)*central*(1.-outdoors);
 outgoingLight+=(domeLight+.44*panel*glint)*mix(vec3(fresnel),diffuseColor.rgb*.345,metal)*widthK;
 #include <opaque_fragment>
`;
function lightMaterial(material,moon,shimmer,skyTime){
 const original=material.onBeforeCompile,cache=material.customProgramCacheKey();
 const sculpture=material.userData.finish==='sculpture';
 const quill=material===M.quill;
 const leaf=!!material.userData.plant;
 const gem=material.userData.gem;
 const finish=material.userData.finish;
 const facade=material.userData.exterior,bronze=material.userData.court;
 const bloom=!!material.userData.botanical,raised=material.bumpMap?.image===maps.strip.image;
 material.customProgramCacheKey=()=>cache+'dawn'+finish+gem+sculpture+bloom+raised+leaf+quill+facade+bronze;
 material.onBeforeCompile=(shader,r)=>{
   original.call(material,shader,r);
   textureSurface(shader,finish,maps);
   shader.uniforms.firmament={value:maps.zenith};
   shader.uniforms.skyTime=skyTime;shader.uniforms.moonlight=moon;shader.uniforms.shimmer=shimmer;
   if(sculpture)shader.fragmentShader='#define CARVED\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
     #include <emissivemap_fragment>
     // Cool diffuse backscatter under a warm, tight specular lobe.
     totalEmissiveRadiance+=.016*diffuseColor.rgb*(1.-.68*moonlight);
   `);
   shader.vertexShader='varying vec3 place;\n'+shader.vertexShader.replace('#include <project_vertex>',`
     vec4 here=vec4(transformed,1.);
     #ifdef USE_INSTANCING
      here=instanceMatrix*here;
     #endif
     place=(modelMatrix*here).xyz;
     #include <project_vertex>
   `);
   shader.fragmentShader=surfaces+shader.fragmentShader.replace('#include <opaque_fragment>',facade?exteriorLight:lightingCode);
   if(bronze){
     shader.uniforms.court={value:maps.court};
     shader.fragmentShader=courtLight+shader.fragmentShader.replace('#include <opaque_fragment>',metalReflection(bronze==='cast'));
   }else if(sculpture||gem||['frame','brass','trim','floor'].includes(finish)){
     shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',galleryReflection);
   }
   if(sculpture)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float grazing=pow(1.-sat(dot(N,V)),2.7);
    float transmitted=smoothstep(-.58,.71,dot(N,normalize(vec3(-.38,1.,-.27))));
    float backlit=pow(max(.0,dot(V,normalize(vec3(.31,-.96,.22)))),2.);
    outgoingLight+=diffuseColor.rgb*vec3(1.14,.905,.682)*grazing*(.202*transmitted+.126*backlit)*mix(1.,.8,night);
    #include <opaque_fragment>
   `);
   if(gem==='iris')shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     float radial=dot(N,normalize(vec3(.0,.56,.77)));
     float q=atan(N.x,N.y);
     float enameled=sin(q*47.)+sin(q*103.)*.51+cos(q*18.)*.78;
     outgoingLight*=.844+.075*enameled*(1.-smoothstep(.01,.1,fwidth(q)))+.153*radial;
     #include <opaque_fragment>
   `);
   if(gem==='onyx')shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     outgoingLight*=vec3(.294,.35,.46);
     outgoingLight+=vec3(.014,.016,.023)*F;
     #include <opaque_fragment>
   `);
   if(quill)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     float wingU=2.*vMapUv.x-1., wingV=vMapUv.y;
     float ribDist=abs(wingU-.021*sin(9.*wingV));
     float hair=smoothstep(.06,.119,ribDist);
     float flutes=(wingV-ribDist*(.167-.078*wingV)-wingU*.028)*136.;
     float ridge=(.38*pow(max(.0,1.-ribDist),9.)-.168*exp(-85.*abs(ribDist-.124)))*smoothstep(.1,.6,wingV);
     float relief=.069*sin(flutes)+.027*sin(2.17*flutes+2.4);
     float contrast=1.-smoothstep(1.,3.12,fwidth(flutes));
     outgoingLight*=1.+ridge+relief*hair*contrast;
     #include <opaque_fragment>
   `);
   if(leaf)shader.vertexShader='uniform float skyTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     vec3 p=vec3(transformed);
     float shift=0.;
     #ifdef USE_INSTANCING
       shift=dot(instanceMatrix[3].xz,vec2(.86,.41));
     #endif
     float sway=(.015*sin(1.79*skyTime+p.x*.82+p.z+shift)+.009*sin(2.16*skyTime+2.8*p.y-shift));
     transformed.x+=sway*min(.428,abs(p.y))*smoothstep(.071,.994,abs(p.y));
   `);
   if(leaf){
     shader.uniforms.plantSeed={value:minerals()};
     shader.fragmentShader='uniform sampler2D plantSeed;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
       vec2 shoot=vec2(place.x-.73*place.z,place.y+.43*place.z);
       vec3 speck=texture2D(plantSeed,shoot*.74).rgb-.5;
       vec3 clump=texture2D(plantSeed,shoot*.029).rgb-.5;
       vec3 cool=vec3(.81,1.,1.06);
       float forwardScatter=smoothstep(.17,.91,dot(-V,sunlight));
       float transmittance=.159+F*.117+.495*forwardScatter;
       outgoingLight+=diffuseColor.rgb*transmittance*mix(cool,vec3(.21,.29,.51),night);
       outgoingLight*=1.+.39*speck.z+.395*clump.x+.413*speck.y;
       outgoingLight.r*=1.+.283*clump.b+.166*speck.x;
       #include <opaque_fragment>
     `);
   }
   if(bloom)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float thickness=.7+.23*F+.35*sat(dot(N,vec3(-.42,.48,.51)));
    outgoingLight+=diffuseColor.rgb*thickness*mix(vec3(.68,.624,.495),vec3(.41,.255,.194),night);
    outgoingLight+=.13*sqrt(max(diffuseColor.rgb,vec3(.001)))*F;
    #include <opaque_fragment>
   `);
   if(raised)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     vec3 materialInk=texture2D(map,vMapUv).rgb;
     float gilt=smoothstep(.028,.49,materialInk.r-materialInk.b);
     float g=pow(sat(dot(N,normalize(V+vec3(-.59,.61,.61)))),9.);
     float ivoryLight=dot(outgoingLight,vec3(.299,.587,.114));
     outgoingLight=(vec3(ivoryLight)+(.14*materialInk)+(.074+g*.153)*(.5+gilt))*vec3(1.08,.957,.78)*mix(1.,.84,night);
     #include <opaque_fragment>
   `);
 };
}
function dustCloud(scene,moon){
 const n=2130,pos=[],attrs=[];
 let seed=491;
 function rnd(){seed=(seed*48271)%2147483647;return seed/2147483647}
 for(let i=0;i<n;i++){
   if(i<540)pos.push((rnd()-.5)*16,1+rnd()*8,(rnd()-.5)*14-2.);
   else pos.push((rnd()-.5)*55,.4+rnd()*8,(rnd()-.5)*56);
   attrs.push(rnd(),rnd(),rnd());
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('mote',new T.Float32BufferAttribute(attrs,3));
 const time={value:0},density={value:1};
 const mat=new T.ShaderMaterial({
   transparent:true,blending:T.AdditiveBlending,depthWrite:false,
   uniforms:{time,moonlight:moon,density},
   vertexShader:`
      uniform float time,moonlight,density;
      attribute vec3 mote;
      varying float br,phase;
      void main(){
       phase=mote.z;
       vec3 p=position;
       float l=mote.x*483.;
       p.x+=.185*sin(.35*time+l);
       p.z+=.18*cos(.24*time+l);
       p.y+=.52*sin((.14+mote.y*.22)*time+l);
       vec4 q=modelViewMatrix*vec4(p,1.);
       gl_Position=projectionMatrix*q;
       float d=-q.z;
       br=(.31+.66*pow(.5+.5*sin(time*(.93+mote.y)+l),3.))*(1.-smoothstep(8.,24.,d))*smoothstep(.4,2.,d);
       br*=(.185+.86*pow(mote.y,6.))*(1.+.8*moonlight);
       gl_PointSize=clamp(density*(2.1+48.*mote.y/(1.+d)),1.,18.);
     }`,
   fragmentShader:`
      varying float br,phase;
      void main(){
       vec2 q=abs(2.*gl_PointCoord-1.);
       float t=dot(q,q);
       float gleam=exp(-t*7.)*.32+exp(-t*43.);
       if(phase>.89)gleam+=exp(-min(q.x,q.y)*23.-t*2.)*.46;
       gl_FragColor=vec4(vec3(1.75,1.21,.53),gleam*br);
     }`
 });
 const o=new T.Points(g,mat);o.renderOrder=4;scene.add(o);
 return (t,scale)=>{time.value=t;density.value=scale};
}
export function ambience({cameraLight,lighting,renderer,scene,request,camera}){
 const {sky,sun,front,fill,votive,halo,small,soft}=lighting;
 const moon={value:0},shimmer={value:1},skyTime={value:0},settings=cameraLight.settings;
 const dust=dustCloud(scene,moon);
 const all=new Set();
 scene.traverse(o=>{if(o.material)all.add(o.material)});
 const art=[],signs=[],transoms=[];
 for(const m of all){
   if(m.isMeshStandardMaterial)lightMaterial(m,moon,shimmer,skyTime);
   if(m.userData.art)art.push(m);
   if(m.userData.plaque)signs.push(m);
   if(m.userData.transom)transoms.push(m);
 }
 const sundial=sharedClock(),display=galleryClock();
 let hours=sundial.sample(),painted=-1;
 const setColor=(o,a,b,x)=>o.color.set(a).lerp(new T.Color(b),x);
 const tint=(o,a,b,x)=>{o.intensity=a*(1.-x)+b*x};
 const fogDay=new T.Color(0xfff3e4),fogDark=new T.Color(0x202d50);
 const sunset=new T.Color(0xffad70),dawn=new T.Color(0xffd1a8);
 const observers=new Set();
 function advance(){
   if(document.hidden)return;
   hours=sundial.sample();
   display(hours);
   if(hours.night!==painted&&!isModal())request();
   for(const observer of observers)observer(hours);
 }
 advance();setInterval(advance,250);
 document.addEventListener('visibilitychange',advance);
 function paint(t,probe){
   const x=__CHECK__&&probe!==undefined?probe:hours.night;
   if(x!==painted){
     painted=x;moon.value=x;
     const glow=4*x*(1-x),gold=hours.hour<12?dawn:sunset;
     setColor(sky,0xc9e0ff,0x7ca5ed,x);
     setColor(sun,0xffe5bc,0xadc7ff,x);
     sun.color.lerp(gold,.78*glow);
     setColor(front,0xffebca,0xb6c2fc,x);
     setColor(votive,0xffdfad,0xffb563,x);
     tint(sky,.621,.286,x);tint(sun,3.895,.49,x);
     tint(front,.217,.088,x);tint(fill,.297,.135,x);
     scene.environmentIntensity=.185-.113*x;
     scene.fog.color.copy(fogDay).lerp(fogDark,x).lerp(gold,.45*glow);
     scene.fog.density=.0076+.0105*x;
     M.mural.emissiveIntensity=.23-.207*x;
     for(const s of transoms){
       s.emissiveIntensity=1.468-x*1.233;
       s.emissive.set(0xfff6db).lerp(new T.Color(0x728ee1),x);
     }
     M.glass.color.setScalar(1.62-.85*x);
     M.yellow.emissiveIntensity=.21+.09*x;
     M.candle.color.setRGB(12.,6.9,2.72);
     M.lampGlass.emissiveIntensity=.214+x*5.2;
     M.lampGlow.opacity=.067+.81*x;
     M.shine.color.setRGB(1.79,.862,.271);
     M.shine.opacity=.782;
     M.light.opacity=.62-.42*x;
     for(const s of art)s.color.setRGB(.963-.29*x,.912-.36*x,.89-.46*x);
     for(const s of signs)s.color.setRGB(1.06-.38*x,.99-.39*x,.892-.47*x);
     if(settings){
       settings.stops.value=1.181-.071*x;
       settings.airK.value=.404-.282*x;
       settings.bloom.value=.135+.191*x;
     }
   }
   const clock=reduce.matches?0:t;
   skyTime.value=clock;
   dust(clock,clamp(renderer.domElement.height/996,.73,1.6));
   shimmer.value=.972+.018*Math.sin(3.2*clock)+.016*Math.sin(10.*clock)+.007*Math.sin(21.*clock);
   votive.intensity=(7.38+4.88*x)*shimmer.value;
   halo.intensity=(6.44-.59*x)*(1.+.044*Math.sin(1.6*clock));
 }
 return {paint,moon,get dial(){return sundial.hour},get hours(){return hours},syncClock(stamp){if(sundial.sync(stamp))advance()},
   onTime(observer){observers.add(observer);return ()=>observers.delete(observer)}};
}
