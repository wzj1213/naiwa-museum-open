import * as T from 'three';
import {skyDirection,skyLight} from '../skylight.js';
import {solarGLSL} from './sun.js';
import {minerals} from '../finishes.js';

// All land, vegetation, masonry and water share the same air, exposure
// and travel direction of sunlight. Values here are linear radiances.
const air=`
 uniform float dusk,elapsed;
 uniform sampler2D seed;
 ${skyDirection}
 mat2 sweep=mat2(1.676,-1.244,1.244,1.676);
 float field(vec2 p){
   vec2 q=fract(p);q*=q*(3.-2.*q);
   return texture2D(seed,(floor(p)+q+.5)/256.).x;
 }
 float turbulence(vec2 p){
   float q=field(p)*.524;p=sweep*p;
   q+=field(p)*.271;p=sweep*p;
   q+=field(p)*.141;p=sweep*p;
   return q+field(p)*.064;
 }
 vec3 horizon(vec3 dir){
   float glow=pow(max(0.,dot(dir,normalize(vec3(-.76,.16,-.61)))),3.);
   vec3 day=mix(vec3(.944,1.215,1.437),vec3(1.48,1.332,1.198),glow);
   return mix(day,vec3(.069,.102,.196)+.026*glow,dusk);
 }
 vec3 perspectiveAir(vec3 radiance,vec3 pos){
   vec3 delta=pos-cameraPosition;
   float d=length(delta);
   vec3 dir=delta/max(d,.01);
   float altitude=smoothstep(-83.,162.,pos.y);
   float low=(1.-altitude);
   vec3 mist=mix(vec3(.341,.612,.936),vec3(.053,.082,.154),dusk);
   float warmth=pow(max(0.,dot(dir,normalize(vec3(-.85,.11,-.56)))),4.);
   mist+=vec3(.137,.089,.03)*warmth*(1.-dusk);
   // Valleys catch the warm suspended dust. Clear, colder air on
   // each crest brings back its own surface colour and side light.
   float lift=exp(-.0132*max(0.,pos.y+40.));
   float k=smoothstep(51.,522.,d);
   float density=.000431+.000429*lift+.00015*k+.000414*dusk;
   float f=1.-exp(-d*mix(.64,1.,k)*density);
   mist*=.842+.197*low+.062*k;
   mist+=vec3(.119,.094,.05)*lift*k*(1.-dusk);
   vec3 colour=mix(radiance,mist,f);
   return mix(colour,horizon(dir),smoothstep(834.,2130.,d)*.825);
 }
 float daylight(vec3 p){
    vec2 q=p.xz*.0048+vec2(.026,.006)*elapsed;
    return 1.-.35*smoothstep(.481,.862,.76*field(q)+.24*field(q*3.127));
 }
`;
export function outdoors(night,solar){
 const time={value:0};
 function material(vertex,frag,options={},uniforms={}){
   return new T.ShaderMaterial({
     side:T.DoubleSide, ...options,
     uniforms:{dusk:night,elapsed:time,...solar.uniforms,seed:{value:minerals()},...uniforms},
     vertexShader:vertex,
     fragmentShader:air+solarGLSL+frag+`
       void main(){
         gl_FragColor=vec4(renderView(),1.);
         #include <tonemapping_fragment>
         #include <colorspace_fragment>
       }`
   });
 }
 return {material,time};
}
const skyVertex=`
 varying vec3 ray;
 void main(){
    // Translation cannot move the firmament, while a reflected eye still
    // sees the correct directions. All finite landmarks are independent.
    ray=position;
    vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
    gl_Position=clip.xyww;
 }`;
const skyFrag=skyLight+`
 varying vec3 ray;
 vec3 renderView(){
   vec3 dir=normalize(ray);
   vec3 horizonLight=horizon(dir);
   float h=max(0.,dir.y);
   float solar=length(dir-sunlight);
   float detail=max(0.,log2(max(.25,fwidth(dir.y)*975.)));
   vec3 day=skyRadiance(dir,detail,elapsed);
   day+=vec3(16.,12.7,8.4)*(1.-smoothstep(.004,.011,solar));
   float cloud=smoothstep(.37,.89,day.g);
   float edge=clamp(day.g-.471,-.28,.78);
   vec3 night=mix(vec3(.061,.094,.169),vec3(.005,.01,.038),smoothstep(.028,.62,h));
   if(dusk>.001){
     vec2 tp=vec2(atan(dir.x,-dir.z),asin(dir.y))*139.;
     vec2 cell=floor(tp);
     float r=fract(sin(dot(cell,vec2(78.233,81.639)))*43758.5453);
     float star=1.-smoothstep(.012,.165,length(fract(tp)-.5));
     night+=vec3(.85,.90,1.)*smoothstep(.945,1.,r)*star*smoothstep(.12,.26,h)*(1.-cloud);
     vec3 axis=normalize(vec3(-.369,.392,-.852));
     float disk=distance(dir,axis);
     float inner=distance(dir,normalize(axis+vec3(.014,.008,-.004)));
     vec3 light=vec3(.97,1.12,1.35);
     float crescent=(1.-smoothstep(.028,.029,disk))*(.046+2.7*smoothstep(.026,.027,inner));
     night+=light*(.115*exp(-10.*disk)+.094*exp(-32.*disk)+crescent);
     night+=cloud*(.55+edge)*vec3(.031,.052,.089);
   }
   // Backlit cirrus and a warm horizon pass through blue hour. The
   // existing sun direction stays aligned with the baked colonnade shadows.
   float afterglow=4.*dusk*(1.-dusk);
   vec3 sky=mix(day,night,dusk);
   vec3 amber=vec3(1.28,.438,.148)*(1.+.37*cloud)*exp(-2.74*h);
   sky+=afterglow*(amber+vec3(.18,.026,.007)*exp(-2.1*solar));
   return mix(horizonLight,sky,smoothstep(.012,.135,h));
 }`;
export function heavens(root,env,zenith){
 const m=env.material(skyVertex,skyFrag,{side:T.BackSide,depthWrite:false,depthTest:true},{firmament:{value:zenith}});
 const vault=new T.Mesh(new T.SphereGeometry(1,36,20),m);
 vault.frustumCulled=false;vault.renderOrder=1800;vault.name='Atmosphere';
 root.add(vault);
}
