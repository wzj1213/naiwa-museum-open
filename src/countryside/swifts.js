import * as T from 'three';
import {rand,tau} from './land.js';

// Two loose groups above the orchards. All wings share one geometry and
// one draw. Outer primaries lag the shoulder and fold on the upstroke.
const vertex=`
 attribute vec4 orbit;
 attribute vec3 formation;
 uniform float elapsed;
 varying vec3 site;
 varying float light;
 void main(){
   float a=elapsed*orbit.z+orbit.w;
   float t=elapsed+formation.x;
   vec2 centre=orbit.xy+vec2(cos(a),sin(a))*(formation.y+3.*sin(a*3.+formation.x));
   vec2 course=normalize(vec2(-sin(a),cos(a))+.18*vec2(sin(t*.973),cos(t*1.214)));
   float h=formation.z+4.4*sin(2.*a)+.716*sin(t*.826);
   float wing=abs(position.x);
   float flap=sin(30.21*t-3.71*wing);
   float glide=smoothstep(-.22,.57,sin(1.39*t)+.293*cos(.66*t));
   float beat=mix(.124,.942*flap,glide)*smoothstep(.0,.103,wing);
   float bank=-.276+.314*sin(3.*a+formation.x)+.154*sin(2.3*t);
   float lat=position.x*cos(beat);
   float rise=position.y+wing*sin(beat);
   vec2 p=centre+course*position.z+vec2(-course.y,course.x)*(cos(bank)*lat-sin(bank)*rise);
   light=.56+.37*cos(bank+sign(position.x)*beat);
   site=vec3(p.x,h+cos(bank)*rise+lat*sin(bank),-30.-p.y);
   gl_Position=projectionMatrix*viewMatrix*vec4(site,1.);
 }`;
const fragment=`
 varying vec3 site;
 varying float light;
 vec3 renderView(){
   return perspectiveAir(vec3(.081,.053,.039)*light,site);
 }`;
export function swifts(root,env){
 const points=[],flock=[],individual=[];
 const r=rand(45228917);
 for(let i=0;i<11;i++){
   const small=i>5;
   const offset=r()*tau,size=.76+.33*r();
   const radius=small?29+r()*12:55+r()*12;
   const phase=(small?2.39:4.216)+.07*i+.112*r();
   const elevation=(small?5.5:10.21)+6.9*r();
   function face(a,b,c){
     for(const p of [a,b,c]){
       points.push(p[0]*size,p[1]*size,p[2]*size);
       flock.push(small?103:-41,small?158:124,small?.259:.156,phase);
       individual.push(offset,radius,elevation);
     }
   }
   const head=[0,0,.201],low=[0,-.052,-.006],back=[0,.041,-.023],tail=[0,0,-.209];
   for(const s of [-1,1]){
     const collar=[s*.062,.018,.016],a=[s*.236,.036,.133],b=[s*.236,.014,-.043];
     const tip=[s*.542,-.024,-.134],point=[s*.071,0,-.269];
     face(head,low,collar);face(collar,back,head);face(collar,low,tail);face(collar,tail,back);
     face(collar,tail,b);face(collar,b,a);face(b,tip,a);face(low,tail,point);
   }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 g.setAttribute('orbit',new T.Float32BufferAttribute(flock,4));
 g.setAttribute('formation',new T.Float32BufferAttribute(individual,3));
 g.boundingBox=new T.Box3(new T.Vector3(-125,-1,-238),new T.Vector3(156,25,-74));
 g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
 const mesh=new T.Mesh(g,env.material(vertex,fragment));
 mesh.name='Evening swifts';mesh.renderOrder=217;
 root.add(mesh);return mesh;
}
