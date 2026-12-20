import * as T from 'three';
import {PI,tau,cos,sin,min,max,mix,ground,coord,rand,sunX,sunV} from './land.js';

// Dimensions in metres. Wall UVs follow the courses and wrap around corners.
// Window rhythms and ceramic tiles stay locked to each individual building.
const vertex=`
 attribute vec3 pigment;
 attribute vec2 faceSize;
 attribute float finish;
 varying vec3 site,paint;
 varying vec2 chart,dimensions;
 varying float style;
 void main(){
   site=position;paint=pigment;chart=uv;dimensions=faceSize;style=finish;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;
const fragment=`
 varying vec3 site,paint;
 varying vec2 chart,dimensions;
 varying float style;
 uniform sampler2D nearSoil;
 uniform vec3 localSoil;
 vec3 renderView(){
   vec3 N=normalize(cross(dFdx(site),dFdy(site)));
   float d=distance(site,cameraPosition);
   vec2 uv=chart;
   float grain=texture2D(seed,uv*.064).r;
   float patina=field(.61*uv+site.xy*.073);
   float sky=max(0.,N.y);
   float sun=max(0.,dot(N,sunlight));
   float beam=directSun(site+N*.126);
   sun*=.096+.904*beam;
   vec3 material=paint;
   float lit=0.;
   vec3 additive=vec3(0.);
   if(style>.5&&style<1.5){
     vec2 bays=max(vec2(1.),floor(dimensions/vec2(2.61,3.14)+.492));
     vec2 w=uv*bays/max(vec2(.26),dimensions);
     w.y-=.048;
     float seedWindow=field(floor(w)*1.76+floor(site.xz*.034));
     vec2 a=abs(fract(w)-vec2(.5,.54));
     float px=clamp(fwidth(w.x)+fwidth(w.y),.028,.4);
     float ring=max(a.x*1.421,a.y);
     float panes=1.-smoothstep(.182-px*.191,.182+px*.191,ring);
     float stone=1.-smoothstep(.218-px*.257,.218+px*.213,ring);
     float swing=mix(.199,.312,smoothstep(.154,.634,seedWindow));
     float shutters=(1.-smoothstep(swing,swing+.043,a.x))*(1.-smoothstep(.18,.219,a.y));
     float shadow=(1.-smoothstep(.22,.27,a.x))*(1.-smoothstep(.23,.31,abs(fract(w).y-.49)));
     material*=1.-.26*shadow;
     material=mix(material,mix(vec3(.058,.082,.056),vec3(.141,.064,.022),seedWindow),(.59+.369*smoothstep(.19,.6,seedWindow))*shutters);
     material=mix(material,paint*1.25+.06,stone);
     float bars=(1.-smoothstep(.008,.026,min(a.y,a.x)))*(1.-smoothstep(.058,.23,px));
     float panesLight=field(uv*vec2(2.72,1.05));
     vec3 glass=mix(vec3(.018,.026,.035),vec3(.258,.312,.361),smoothstep(.36,.99,panesLight*seedWindow));
     float panesill=1.-smoothstep(.032,.076,abs(fract(w.y)-.306));
     float cornice=1.-smoothstep(.041,.126,1.-fract(w.y));
     material=mix(material,glass+vec3(.06,.052,.041)*bars,panes);
     material*=.783+.468*patina-.208*cornice;
     material+=vec3(.29,.225,.14)*panesill*(1.-smoothstep(.175,.23,a.x));
     lit=panes*(1.-.7*bars)*smoothstep(.425,.712,seedWindow);
   }
   if(abs(style-2.)<.4||abs(style-5.)<.4){
     vec2 p=uv*vec2(4.66,3.16);
     float hang=smoothstep(.0,.16,fract(p.y));
     float tiles=.23*sin(p.x*6.283)+.21*hang+.31*(field(floor(p))-.47);
     tiles-=.188*(1.-smoothstep(.012,.184,fract(p.y)));
     float relief=1.-smoothstep(.26,1.35,length(fwidth(p)));
     float roofDirt=field(uv*vec2(.95,.68));
     material*=.933+mix(.073,tiles,relief)+.391*(patina-.5)+.21*(roofDirt-.5);
     if(style>4.){
       // Staggered courses of fired tiles follow the drum of the dome.
       float row=(site.y+40.)*3.039;
       float column=atan(site.x-112.,-326.-site.z)*358.0+floor(row)*.483;
       float fade=1.-smoothstep(.38,1.18,fwidth(row));
       float chipped=field(vec2(floor(column),floor(row)));
       float clay=.704+.459*chipped+.144*smoothstep(.041,.29,fract(row));
       material*=1.017*mix(1.,clay,fade);
     }
   }
   if(style<.5||abs(style-4.)<.5){
     vec2 key=uv*vec2(.948,2.03);
     key.x+=floor(key.y)*.49;
     vec2 e=abs(fract(key)-.5);
     float block=field(3.49*floor(key)+1.499);
     float fade=1.-smoothstep(.05,.61,length(fwidth(key)));
     float seam=max(smoothstep(.482,.499,e.x),smoothstep(.466,.496,e.y));
     material*=.88+.179*block+.075*patina-.303*fade*seam;
   }
   if(abs(style-3.)<.5)lit=.41;
   if(abs(style-6.)<.5)additive=paint*vec3(1.12,.927,.71)*(.36+sun);
   if(abs(style-7.)<.5)lit=1.49;
   if(abs(style-8.)<.5){
     float bed=turbulence(uv*.45);
     vec2 p=vec2(site.x,-30.-site.z);
     vec4 sand=texture2D(seed,p*.164);
     vec3 shadow=texture2D(nearSoil,(p-localSoil.xy)/localSoil.z).rgb;
     float bedrock=field(p*10.9);
     material*=.284+.413*bed+.25*grain+.15*bedrock+.247*sand.r+.133*sand.g;
     material=mix(material,vec3(.054,.077,.024)*(.622+bed),shadow.b);
     material*=1.-.817*shadow.r;
   }
   float aged=(.796+.194*patina+.131*grain+.146*field(uv*1.242));
   float bounce=.21+.58*smoothstep(.084,.988,patina);
   vec3 day=material*aged*(vec3(.206,.224,.256)+vec3(.286,.183,.082)*bounce*(.672+.461*beam)+sky*.104+sun*daylight(site)*vec3(1.34,1.184,.902));
   vec3 night=vec3(.018,.024,.04)+material*vec3(.138,.219,.335)*(.535+.6*sun);
   night+=lit*vec3(1.95,.886,.246);
   vec3 local=mix(day,night,dusk)+additive*.43;
   return perspectiveAir(local,site);
 }`;
export function stonework(root,env,soil){
 const pos=[],tex=[],dims=[],type=[],colour=[],faces=[];
 const colours=new Map();
 function vertexAt(point,u,v,tone,finish,intensity){
   const [x,y,vv]=point;
   pos.push(x,y,-30-vv);tex.push(u,v);type.push(finish);
   if(!colours.has(tone))colours.set(tone,new T.Color(tone));
   const c=colours.get(tone);colour.push(c.r*intensity,c.g*intensity,c.b*intensity);
 }
 const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
 function quad(a,b,c,d,tone,finish=0,k=1,bottom=1,top=1,dx=0,dy=0){
   const i=type.length,w=len(a,b),h=len(a,d);
   for(let j=0;j<4;j++)dims.push(w,h);
   vertexAt(a,dx,dy,tone,finish,k*bottom);
   vertexAt(b,w+dx,dy,tone,finish,k*bottom);
   vertexAt(c,w+dx,h+dy,tone,finish,k*top);
   vertexAt(d,dx,h+dy,tone,finish,k*top);
   faces.push(i,i+1,i+2,i,i+2,i+3);
 }
 function frame(x,y,v,angle=0){
   const ca=cos(angle),sa=sin(angle);
   return (a,b,c)=>[x+a*ca-c*sa,y+b,v+c*ca+a*sa];
 }
 function box(x,y,v,w,h,d,tone,finish=0,angle=0,k=1,ao=.88,cap=true){
   const q=frame(x,y,v,angle);w*=.5;d*=.5;
   const corners=[[-w,-d],[w,-d],[w,d],[-w,d]];
   for(let j=0;j<4;j++){
     const [l,z]=corners[j],[r,p]=corners[(j+1)%4];
     quad(q(l,0,z),q(r,0,p),q(r,h,p),q(l,h,z),tone,finish,k,ao,.969,0,0);
   }
   if(cap)quad(q(-w,h,d),q(w,h,d),q(w,h,-d),q(-w,h,-d),tone,finish,k);
 }
 function taper(x,y,v,r,s,h,n,tone,finish=0,angle=0,k=1,ao=.86){
   const q=(i,rise,rad)=>[x+rad*cos(i*tau/n+angle),y+rise,v+rad*sin(i*tau/n+angle)];
   for(let i=0;i<n;i++){
     quad(q(i,0,r),q(i+1,0,r),q(i+1,h,s),q(i,h,s),tone,finish,k,ao,1,r*i*tau/n);
   }
 }
 function rod(a,b,r,rr,tone,segments=5,k=1,finish=0){
   const v0=new T.Vector3(...a),v1=new T.Vector3(...b),axis=v1.clone().sub(v0).normalize();
   const arm=new T.Vector3(0,1,0);if(Math.abs(axis.y)>.93)arm.set(0,0,1);
   arm.cross(axis).normalize();
   const leg=arm.clone().cross(axis).normalize();
   const dot=(origin,rad,j)=>origin.clone().addScaledVector(arm,rad*cos(tau*j/segments)).addScaledVector(leg,rad*sin(tau*j/segments)).toArray();
   for(let j=0;j<segments;j++)quad(dot(v0,r,j),dot(v0,r,j+1),dot(v1,rr,j+1),dot(v1,rr,j),tone,finish,k);
 }
 function roof(x,y,v,w,d,h,angle,tone,k=1){
   const q=frame(x,y,v,angle);w*=.5;d*=.5;
   const s=max(.02,w-d*.79);
   const A=q(-w,0,-d),B=q(w,0,-d),C=q(w,0,d),D=q(-w,0,d),E=q(-s,h,0),F=q(s,h,0);
   quad(A,B,F,E,tone,2,k,.82);
   quad(B,C,F,F,tone,2,k,.82);
   quad(C,D,E,F,tone,2,k,.82);
   quad(D,A,E,E,tone,2,k,.82);
 }
 function arch(q,base,r,inner,thickness,material,steps=12,finish=0){
   const pt=(i,rad,z)=>q(cos(i*PI/steps)*rad,base+sin(i*PI/steps)*rad,z);
   for(let j=0;j<steps;j++){
     for(const z of [-thickness/2,thickness/2])quad(pt(j,inner,z),pt(j,r,z),pt(j+1,r,z),pt(j+1,inner,z),material,finish,.99-.053*(j%2));
     quad(pt(j,inner,-thickness/2),pt(j+1,inner,-thickness/2),pt(j+1,inner,thickness/2),pt(j,inner,thickness/2),material,finish,.64);
     quad(pt(j,r,-thickness/2),pt(j+1,r,-thickness/2),pt(j+1,r,thickness/2),pt(j,r,thickness/2),material,finish);
   }
 }
 function shadow(x,v,w,d,h,angle=0){
    soil.stamp(x-.37*sunX*h,v-.37*sunV*h,w*.77+h*.23,d*.72+h*.08,angle,.86,0,.57);
 }
 const material=env.material(vertex,fragment,{}, {nearSoil:soil.uniforms.nearSoil,localSoil:soil.uniforms.local});
 function flush(name){
   if(!faces.length)return;
   const g=new T.BufferGeometry();
   for(const [key,array,size] of [['position',pos,3],['pigment',colour,3],['finish',type,1],['uv',tex,2],['faceSize',dims,2]]){
     g.setAttribute(key,new T.Float32BufferAttribute(array,size));
   }
   g.setIndex(faces.slice());g.computeBoundingSphere();
   const mesh=new T.Mesh(g,material);mesh.name=name;mesh.renderOrder=213;root.add(mesh);
   pos.length=tex.length=colour.length=faces.length=type.length=dims.length=0;
 }
 return {quad,frame,box,taper,rod,roof,arch,flush,shadow};
}
