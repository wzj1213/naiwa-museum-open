import * as T from 'three';
import {minerals} from './finishes.js';
import {DIGITS,JOINTS,limb} from './visitor-geometry.js';
import {handSize} from './fingers.js';

// Reuse the same drawn heraldry as the museum doors. The cloth samples
// this tiny, mipmapped thread mask in its own UV space as the cape moves.
let crest;
function embroidery(){
 if(crest)return crest;
 const tile=document.createElement('canvas');
 tile.width=512;tile.height=352;
 const g=tile.getContext('2d');
 g.fillStyle='#000';g.fillRect(0,0,512,352);
 g.translate(16,26);g.scale(5,5);
 g.strokeStyle=g.fillStyle='#fff';
 g.lineWidth=1.46;g.lineJoin=g.lineCap='round';
 const wing=new Path2D(document.getElementById('feather').getAttribute('d'));
 g.stroke(wing);g.save();g.translate(96,0);g.scale(-1,1);g.stroke(wing);g.restore();
 for(const shape of document.querySelectorAll('#sigil path, #sigil circle,#sigil ellipse')){
   const value=key=>Number(shape.getAttribute(key));
   const path=new Path2D(shape.getAttribute('d')||'');
   if(shape.localName!=='path')path.ellipse(value('cx'),value('cy'),value('r')||value('rx'),value('r')||value('ry'),0,0,2*Math.PI);
   if(shape.getAttribute('stroke')==='none')g.fill(path);else g.stroke(path);
 }
 crest=new T.CanvasTexture(tile);crest.anisotropy=4;
 return crest;
}

// The eyes, gilt, ivory feathers, silk and skin share one opaque pass.
// Iris fibres and woven silk resolve from surface coordinates at portrait
// distance and filter out before they can shimmer in a crowd.
// Parameterise the cavity and the rim in the same coordinates in both
// shader stages. This keeps the tongue and corners on the deforming muzzle.
const mouth=`
vec3 vocal(vec2 p){
 float x=p.x/(.097+.046*smile.x+.005*smile.y);
 float h=.006+.033*smile.x+.031*smile.y;
 float y=(p.y-1.067+.033*smile.y-.054*smile.x*x*x)/h;
 return vec3(x,y,length(vec2(x*(.838+.162*abs(x)),y)));
}
`;
const vertex=`
attribute vec3 joint,finish;
uniform mat4 joints[${JOINTS}];
uniform vec4 expression;
uniform vec2 smile;
${mouth}
varying vec3 portrait,rest;
varying float curled;
// Soft contact under the hands. Follow the posed wrist, including the
// moment it lifts away, without a shadow pass per nearby visitor.
float handContact(vec3 point,mat4 wrist){
 vec3 d=point-wrist[3].xyz;
 float along=clamp(dot(d,wrist[1].xyz),.018,.159);
 vec3 gap=d-along*wrist[1].xyz-.026*wrist[2].xyz;
 return 1.-smoothstep(.016,.117,length(gap));
}
`;
const deform=`
 mat4 jointA=joints[int(joint.x)];
 mat4 bone=jointA;
 curled=0.;
 if(finish.z==12.||finish.z==13.){
   // The middle segment of the ring finger folds down in the hand sign.
   curled=1.-smoothstep(-.646,.96,joints[${DIGITS+7}][1].y);
   int idx=int(joint.y);
   mat4 prev=(idx-${DIGITS})%3==0 ? mat4(1.) : joints[idx-1];
   mat4 curl=prev*(1.-joint.z)+joints[idx]*joint.z;
   // Mirror around the local palm, including the normals. The wrist
   // palette remains in the actor's space, as for the rest of the arm.
   float side=finish.z==12. ? 1. : -1.;
   curl[0].xyz*=vec3(1.,side,side);
   curl[1].x*=side;curl[2].x*=side;curl[3].x*=side;
   float taper=smoothstep(${handSize.throat},${handSize.palm},position.y);
   float reach=mix(${handSize.rest},1.,max(0.,expression.w));
   reach=mix(reach,${handSize.sign},taper*max(0.,-expression.w));
   curl[0].xyz*=reach;curl[1].xyz*=reach;curl[2].xyz*=reach;curl[3].xyz*=reach;
   bone=jointA*curl;
 }else if(joint.z>.0001)bone=jointA*(1.-joint.z)+joints[int(joint.y)]*joint.z;
 portrait=finish;
 rest=position;
 vec3 surface=position;
 if(expression.w<0.&&(finish.z==1.||finish.z==7.||finish.z==8.)){
   float lift=-expression.w*smoothstep(.834,1.174,position.y);
   surface.x*=1.-.178*lift;
   surface.z-=.117*lift*(position.z-.057);
 }
 if(finish.z==1.&&smile.x>0.&&position.z>.09){
   // The upper abdomen follows the hands as the visitor doubles over.
   // Blend back into the hips below the hands, across the whole waist.
   if(position.y<.75){
     float follow=smile.x*smoothstep(.229,.437,position.y)*smoothstep(.09,.185,position.z);
     bone=bone*(1.-follow)+joints[int(joint.y)]*follow;
   }
   float belly=1.-smoothstep(.0,.254,abs(position.y-.497));
   surface.xz*=1.+belly*(.058*smile.x-.042*smile.y);
   if(position.y<.75){
     vec3 point=(bone*vec4(surface,1.)).xyz;
     curled=smile.x*max(handContact(point,joints[${limb(0)+8}]),handContact(point,joints[${limb(1)+8}]));
   }
   if(position.y>.852&&position.y<1.22&&position.z>.209){
     vec3 uv=vocal(position.xy);
     float jaw=(1.-smoothstep(.024,.141,abs(position.y-.992)))*(1.-smoothstep(.066,.215,abs(position.x)));
     float cavity=1.-smoothstep(.46,1.124,uv.z);
     float lip=1.-smoothstep(.02,.27,abs(uv.z-1.063));
     surface.y-=.021*smile.y*jaw;
     surface.z+=smile.x*(.005*lip-.037*cavity)+.012*jaw*smile.y;
   }
 }else if(finish.z==7.){
   float lid=max(0.,1.-dot(finish.xy,finish.xy));
   surface.z-=.028*lid*expression.x;
 }else if(finish.z==8.){
   surface.z-=.141*smoothstep(.0,.254,smile.x);
 }
 vec3 objectNormal=mat3(bone)*normal;
`;
const fragment=`
uniform vec3 dye;
uniform vec4 expression;
uniform vec2 smile;
${mouth}
uniform sampler2D grain,heraldry;
varying vec3 portrait,rest;
varying float curled;
float spotAt(vec2 p,vec2 center,float r,float aa){
 return 1.-smoothstep(r-aa,r+aa,length(p-center));
}
`;
const surface=`
 // A close wall can shorten the view right through our own wings.
 // Blend the opaque mesh out with stable coverage, in the same pass.
 if(opacity<1. && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>=opacity)discard;
 float part=floor(portrait.z+.5);
 vec2 tile=portrait.xy;
 bool hand=part==12.||part==13.,skin=part<1.5||hand,plumage=part==10.;
 bool cuff=part==14.,metal=part==4.||(cuff&&(tile.y<.718||tile.y>.881));
 bool silk=part==2.||part==11.||(cuff&&!metal),pearl=part==5.,halo=part==6.,eye=part==7.,stone=part==9.;
 if(cuff){
   if(metal)diffuseColor.rgb*=vec3(.988,.659,.241);
   else tile.y*=.344;
 }
 float micro=texture2D(grain,(rest.xy+vec2(.59,-.54)*rest.z)*1.16).r-.5;
 float aa=max(.014,min(.156,fwidth(tile.x)*.71));
 float closeEye=expression.x;
 vec3 honey=vec3(1.,.627,.107);
 float wet=0.,stitch=0.,mouthFill=0.,relief=0.,occlusion=0.;
 if(part==1.){
   float face=exp(-pow(abs(rest.y-1.11)*3.53,2.));
   vec2 bib=vec2(rest.x/.235,(rest.y-.479)/.235);
   float ivory=(1.-smoothstep(.937,1.068,length(bib)))*smoothstep(.08,.197,rest.z);
   vec2 cheek=vec2((abs(rest.x)-.198)/.061,(rest.y-1.058)/.036);
   float pink=exp(-.88*dot(cheek,cheek))*smoothstep(.05,.207,rest.z);
   float crown=smoothstep(.986,1.412,rest.y);
   diffuseColor.rgb*=vec3(1.,.833+.148*face+.112*crown,.823+.291*face+.53*crown);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.911,.641),ivory*.986);
   diffuseColor.rgb*=1.-vec3(.34,.421,.49)*curled;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.307,.104),(.565+.36*smile.x)*pink);
   vec2 speck=vec2(abs(rest.x),rest.y);
   float dots=spotAt(speck,vec2(.213,1.057),.0041,.0016)+spotAt(speck,vec2(.231,1.068),.003,.0014)+spotAt(speck,vec2(.222,1.042),.0029,.0012);
   diffuseColor.rgb+=.298*dots*pink*vec3(.68,.988,.72);
   float mouth=exp(-abs(rest.y-1.064)*116.)*(1.-smoothstep(.083,.129,abs(rest.x)))*step(.301,rest.z);
   diffuseColor.rgb*=1.-.207*mouth*(1.-smile.x);
   if(smile.x>.001&&rest.z>.235){
     vec3 uv=vocal(rest.xy);
     float x=uv.x,y=uv.y,r=uv.z;
     float edge=clamp(fwidth(r)*.78,.016,.181);
     float inside=1.-smoothstep(.947-edge,.947+edge,r);
     float rim=1.-smoothstep(1.-edge,1.+edge,r);
     float roll=1.-smoothstep(.03,.177+edge,abs(r-1.084));
     float tongue=1.-smoothstep(-edge,edge,y+.283+.928*x*x+.053*cos(8.*x));
     float bounce=exp(-4.1*dot(uv.xy-vec2(.04,-.473),uv.xy-vec2(.04,-.473)));
     vec3 throat=mix(vec3(.033,.002,.004),vec3(.323,.034,.031),bounce);
     vec3 rose=mix(vec3(.384,.043,.032),vec3(1.,.217,.152),bounce);
     vec2 bead=vec2((x+.272)*6.6,(y+.384)*19.);
     rose+=vec3(.26,.126,.072)*exp(-dot(bead,bead));
     rose*=1.-.24*exp(-abs(x)*23.)*smoothstep(-.71,-.42,y);
     vec3 colour=mix(vec3(.137,.027,.011),mix(throat,rose,tongue),inside);
     mouthFill=rim*smoothstep(.0,.166,smile.x);
     diffuseColor.rgb*=1.-.17*smile.x*roll;
     diffuseColor.rgb=mix(diffuseColor.rgb,colour,mouthFill);
     // Keep the height field smooth even when the rim is sub-pixel.
     // Derivatives of the antialiased colour mask would sparkle here.
     relief=smile.x*(.0013*roll-.0021*(1.-smoothstep(.72,1.09,r)));
   }
   vec2 socket=vec2((abs(rest.x)-.178)/.073,(rest.y-1.188)/.074);
   diffuseColor.rgb*=1.-.245*exp(-abs(length(socket)-.92)*4.66)*smoothstep(.129,.187,rest.z);
 }
 if(hand){
   float x=part==12.?rest.x:-rest.x,y=rest.y,z=rest.z;
   float t=tile.y,u=tile.x;
   float thumb=smoothstep(.028,.056,-.71*x+.78*z-.44*y)*(1.-smoothstep(.115,.124,y));
   float palm=smoothstep(-.009,.012,z-thumb*(.016+.05*t));
   // The terminal pads and joint folds stay in the undeformed skin
   // coordinates, even on the underside of a tightly curled digit.
   float lineWidth=clamp(fwidth(t)*.54,.008,.072);
   float spread=1.-smoothstep(.63,1.,abs(u));
   // At a web two neighbouring fingers meet with different local UVs.
   // Fade phalanx detail there and sculpt the knuckles in palm space.
   float free=max(smoothstep(.102,.12,y),thumb*smoothstep(.052,.079,y));
   float finger=free*spread;
   float phalanx=t+.045*u*u+.012*sin(3.2*u+.6*x);
   float crease=min(abs(phalanx-.438),abs(phalanx-.741));
   float valley=1.-smoothstep(.008,.034+lineWidth,crease);
   float twin=1.-smoothstep(.0,.021+lineWidth,abs(phalanx-.387));
   float knuckle=exp(-abs(t-.028)*9.)+.67*exp(-abs(t-.434)*13.)+.55*exp(-abs(t-.745)*12.);
   vec2 disc=vec2(u*.91,(t-1.014)*5.87);
   float pad=(1.-smoothstep(.575,.939,length(disc)))*palm*free;
   float arc1=abs(y-.071+.29*x-4.5*x*x);
   float arc2=abs(y-.048-.43*x+5.2*x*x);
   float arc3=abs(x+.012+11.*(y-.028)*(y-.028));
   float lines=exp(-min(min(arc1,arc2),arc3)*559.)*(1.-smoothstep(.043,.061,abs(x)))*smoothstep(.013,.031,y)*(1.-smoothstep(.072,.093,y));
   float fold=exp(-abs(y-.006+.97*x*x)*440.)*(1.-smoothstep(.031,.052,abs(x)));
   float knuckleX=x/max(.62,1.+4.59*(y-.094));
   vec2 distances=min(abs(knuckleX-vec2(-.054,-.017)),abs(knuckleX-vec2(.021,.055)));
   float lateral=min(distances.x,distances.y);
   float crest=exp(-lateral*lateral*7750.);
   float ball=exp(-pow(abs(y-.085+.11*x)*52.,2.));
   float extensor=exp(-pow(abs(y-.062)*23.,2.));
   float web=(1.-crest)*ball;
   float tip=smoothstep(.82,.98,t)*free;
   float nest=1.-smoothstep(.04,.096,length(vec2(x*.72,y-.064)));
   float recess=1.-smoothstep(.0,.039,abs(x-.034));
   float jointLine=finger*(.53+.47*palm)*(valley+.38*twin);
   float ridges=crest*(1.-palm)*(.79*ball+.34*extensor)+.38*knuckle*finger;
   // Warm the translucent pads. Occlusion under the closed fingers
   // follows the actual ring joint, including transitions into the pose.
   occlusion=.172*web+.065*fold+.11*lines*palm+.147*jointLine;
   occlusion+=.31*curled*(1.-thumb)*nest*palm*(.64+.36*recess);
   occlusion+=.134*curled*(1.-palm)*tip*recess;
   diffuseColor.rgb*=vec3(.997,.975,.94);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.445,.084),.21*tip+.46*pad);
   diffuseColor.rgb+=vec3(.089,.037,.009)*ridges;
   relief=.00071*pad+.00124*ridges-.00046*jointLine-.00029*lines*palm;
 }
 if(skin){
   diffuseColor.rgb*=1.+.043*micro;
 }else if(silk){
   vec2 threads=tile*218.;
   vec2 fades=1.-smoothstep(vec2(.087),vec2(.47),fwidth(threads));
   float weave=dot(sin(threads*6.28318),fades);
   diffuseColor.rgb*=dye*(1.062+.184*micro+.077*weave);
   if(cuff){
     float d=min(abs(portrait.y-.745),abs(portrait.y-.856));
     float filterWidth=clamp(fwidth(portrait.y),.001,.02);
     stitch=1.-smoothstep(.002,.005+filterWidth,d);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.986,.722,.322),stitch);
   }
   if(part==11.){
     vec2 herald=(tile-vec2(.645,.496))*vec2(3.019,2.462)+.5;
     stitch=texture2D(heraldry,herald).r;
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.949,.619,.236)*(.837+.163*weave),stitch);
   }
 }else if(plumage){
   float rachis=exp(-abs(tile.y)*36.)*smoothstep(.04,.37,tile.x)*(1.-smoothstep(.83,.98,tile.x));
   float barb=tile.x*30.+abs(tile.y)*3.;
   float pen=(1.-smoothstep(.08,.48,fwidth(barb)))*cos(6.283*barb);
   diffuseColor.rgb*=.98+.027*pen+.081*rachis+.053*micro;
 }else if(eye){
   vec2 p=tile;
   float r=length(p);
   float side=sign(rest.x);
   vec2 iris=p+vec2(side*.106,-.018)-expression.yz;
   float d=length(iris);
   float theta=atan(iris.y,iris.x);
   float fibres=sin(67.*theta+13.*d)+.72*sin(134.*theta-6.*d)+.46*cos(44.*theta+3.*d);
   fibres*=1.-smoothstep(.018,.096,aa);
   vec3 jade=mix(vec3(.302,.521,.185),vec3(.063,.257,.131),smoothstep(-.677,.78,p.y));
   jade+=vec3(.201,.126,.018)*(1.-smoothstep(.51,.842,d));
   jade*=1.+fibres*.087;
   jade*=1.-.677*smoothstep(.768,1.,r);
   vec3 ink=mix(vec3(.0027,.0055,.0068),vec3(.022,.047,.064),smoothstep(.06,.86,iris.y));
   vec3 orb=mix(ink,jade,smoothstep(.588-aa,.605+aa,d));
   orb+=vec3(.039,.074,.049)*smoothstep(.48,.92,-iris.y);
   float lid=mix(p.y+.166-.172*p.x*p.x,p.y-.216+.539*p.x*p.x,smile.x);
   float gap=mix(1.358,.0,closeEye);
   wet=(1.-smoothstep(.925-aa,.967+aa,r))*(1.-smoothstep(gap-aa,gap+aa,abs(lid)));
   vec3 cover=mix(vec3(.909,.443,.053),honey,smoothstep(.936,1.09,r));
   cover*=1.-.156*exp(-31.*abs(r-.988))*(1.-closeEye);
   float line=(1.-smoothstep(.041+.076*smile.x,.077+.093*smile.x+aa,abs(lid)))*(1.-smoothstep(.767,.98,abs(p.x)))*smoothstep(.81,.999,closeEye);
   cover=mix(cover,vec3(.089,.033,.008),line);
   diffuseColor.rgb=mix(cover,orb,wet);
   vec2 offset=vec2(-.209,.275)+expression.yz*.57;
   float star=spotAt(iris,offset,.118,aa)+.77*spotAt(iris,vec2(.221,-.155),.049,aa);
   float window=exp(-48.*pow(abs(iris.y-.39+.27*iris.x*iris.x),2.))*(1.-smoothstep(.14,.72,abs(iris.x)));
   totalEmissiveRadiance+=wet*(star*vec3(2.7,2.54,2.13)+window*vec3(.083,.106,.136)+jade*smoothstep(.57,.64,d)*.118);
 }else if(halo){
   totalEmissiveRadiance+=diffuseColor.rgb*vec3(2.23,1.865,1.246)*(1.+max(0.,expression.w)*.72);
 }else if(stone){
   diffuseColor.rgb*=dye*.58;
 }
`;

// Metric height gradient in view space. Derive it from the same
// location as the fold colour so it stays anchored during knuckle flex.
const relief=`
 if(hand||(part==1.&&smile.x>.001)){
   vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
   vec3 u=cross(dy,normal),v=cross(normal,dx);
   float det=dot(dx,u);
   vec3 slope=dFdx(relief)*u+dFdy(relief)*v;
   normal=normalize(normal-sign(det)*slope/max(abs(det),1e-8));
 }
`;

const finish=`
 vec3 eyeDir=normalize(vViewPosition);
 float rim=1.-clamp(dot(normal,eyeDir),0.,1.);
 float soft=rim*rim;
 float edge=soft*rim;
 vec3 L=normalize(vec3(-.44,.796,.42));
 float key=max(0.,dot(normal,L));
 vec3 reflected=reflect(-eyeDir,normal);
 float windowLight=pow(max(0.,dot(reflected,normalize(vec3(-.68,.621,.374)))),13.);
 float glint=pow(max(0.,dot(reflected,normalize(vec3(-.51,.597,.6)))),32.);
 float amber=clamp(dot(normal,vec3(.09,.91,.49)),0.,1.);
 if(skin||eye){
   float softness=1.-wet-mouthFill;
   vec3 wax=vec3(.99,.55,.179)*(.155+.42*key+.16*amber);
   outgoingLight+=softness*(wax*soft+.093*diffuseColor.rgb+vec3(1.,.723,.29)*.123*windowLight);
   outgoingLight+=softness*diffuseColor.rgb*(.108*key+.049*(1.-amber));
   outgoingLight+=wet*(vec3(.77,.911,1.02)*(.053*windowLight+.072*soft+.023*glint));
   if(hand){
     outgoingLight*=vec3(1.,.985,.939)*(.964+.076*key);
     outgoingLight*=1.-vec3(.89,1.,.991)*min(.56,occlusion);
     outgoingLight+=vec3(.108,.064,.022)*windowLight*(1.-occlusion);
   }
 }else if(silk){
   outgoingLight+=diffuseColor.rgb*(.206+.47*key+.34*windowLight);
   outgoingLight+=stitch*vec3(.28,.184,.063)*(.889+.128*micro+1.37*windowLight);
   outgoingLight+=(.021+.124*soft)*mix(dye,vec3(.276,.312,.38),.49)*(.87+.75*amber);
 }else if(plumage||pearl||part==3.){
   outgoingLight+=diffuseColor.rgb*(.141+.173*key+.053*windowLight)+edge*vec3(.36,.293,.181);
 }else if(metal){
   outgoingLight+=vec3(.99,.602,.173)*(.285+.257*key+.59*windowLight+.401*edge);
   outgoingLight+=glint*vec3(2.14,1.75,.86);
 }else if(stone){
   outgoingLight+=glint+vec3(.413,.686,.781)*soft*.51+dye*(.113+.68*max(0.,-normal.y));
 }
 #include <opaque_fragment>
`;

export function visitorMaterial(tint,transforms,expression,smile){
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.51,side:T.DoubleSide});
 m.customProgramCacheKey=()=> 'naiwa-visitor-5';
 m.onBeforeCompile=s=>{
   s.uniforms.joints={value:transforms};
   s.uniforms.dye={value:new T.Color(tint)};
   s.uniforms.expression={value:expression};
   s.uniforms.smile={value:smile};
   s.uniforms.grain={value:minerals()};
   s.uniforms.heraldry={value:embroidery()};
   s.vertexShader=vertex+s.vertexShader.replace('#include <beginnormal_vertex>',deform)
       .replace('#include <begin_vertex>','vec3 transformed=(bone*vec4(surface,1.)).xyz;');
   s.fragmentShader=fragment+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+surface)
       .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+relief)
       .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(metal?.26:pearl||stone?.192:silk?.61:skin?.437:.526,.179,wet);')
       .replace('#include <metalnessmap_fragment>','float metalnessFactor=metal?.764:stone?.217:stitch*.43;')
       .replace('#include <opaque_fragment>',finish);
 };
 return m;
}
