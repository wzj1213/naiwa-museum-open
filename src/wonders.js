import {floorAt} from './upper.js';
import * as T from 'three';
import {reduce} from './base.js';
import {exhibits} from './palace.js';

// Reusable light, in world coordinates. Nothing is attached to the camera.
// Each type has one bounded batch, even when many visitors participate.
const materialOptions={transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending};

function sparks(count,type){
 const g=new T.BufferGeometry(),vertices=new T.BufferAttribute(new Float32Array(3*count),3);
 const seeds=new T.BufferAttribute(new Float32Array(3*count),3);
 for(let i=0;i<count;i++)seeds.setXYZ(i,(i*.619033)%1,(i*.32361)%1,(i*.137018)%1);
 g.setAttribute('position',vertices);g.setAttribute('seed',seeds);
 const u={age:{value:0},alpha:{value:0},scale:{value:1},still:{value:0}};
 const m=new T.ShaderMaterial({...materialOptions,uniforms:u,defines:{EFFECT:type},
   vertexShader:`
   attribute vec3 seed;
   uniform float age,alpha,scale,still;
   varying float strength,angle;
   void main(){
     float t=mix(age,1.4,still);
     vec3 q=position;
     float size=108.,light=alpha;
     angle=seed.x*6.283+t*1.4;
     #if EFFECT == 0
       // Petals turn over on their way down from the lantern.
       float f=fract(seed.z+t*(.084+.074*seed.y));
       q.y*=1.-f;
       q.xz+=vec2(cos(angle),sin(angle))*.23;
       light*=smoothstep(.0,.14,f)*(1.-smoothstep(.9,1.,f));
       size=168.+seed.x*149.;
     #elif EFFECT == 1
       float head=fract(t*.35);
       light*=.21+.95*exp(-7.*abs(head-seed.z));
       size=57.+62.*smoothstep(.73,.97,seed.x);
     #elif EFFECT == 2
       float a=seed.x*6.283;
       float f=fract(t*.89+seed.z);
       q.xz+=vec2(cos(a),sin(a))*(.16+.44*f);
       q.y+=.58*f;
       light*=sin(f*3.14159);
       size=56.+55.*seed.y;
     #else
       light*=smoothstep(seed.z*.9,seed.z*.9+.1,t)*(.82+.18*sin(t*3.+angle));
       size=130.+125.*seed.x;
     #endif
     vec4 v=modelViewMatrix*vec4(q,1.);
     strength=light;
     gl_Position=projectionMatrix*v;
     gl_PointSize=clamp(size*scale/max(1.8,-v.z),2.,75.);
   }`,
   fragmentShader:`
   varying float strength,angle;
   void main(){
     vec2 p=(gl_PointCoord-.5)*2.;
     float d=length(p);
     #if EFFECT == 0
       vec2 q=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
       q.x*=1.7+2.4*abs(sin(angle*2.));
       float body=1.-smoothstep(.75,1.,length(q));
       float power=.16*exp(-d*3.)+body*(.74-.31*q.y);
       gl_FragColor=vec4(2.1,1.08,.29,strength*power);
     #else
       float beam=exp(-min(abs(p.x),abs(p.y))*25.-2.7*d);
       float power=exp(-4.*d)+exp(-41.*d*d)+beam*.84;
       gl_FragColor=vec4(3.45,2.,.64,strength*min(1.,power)*(1.-smoothstep(.7,1.,d)));
     #endif
   }`
 });
 const points=new T.Points(g,m);points.frustumCulled=false;
 points.renderOrder=5;points.visible=false;
 return {points,vertices,seeds,u,draw(age,alpha,scale){
   points.visible=alpha>.001;
   u.age.value=age;u.alpha.value=alpha;u.still.value=+reduce.matches;u.scale.value=scale;
 }};
}
function shaft(){
 const u={strength:{value:0},phase:{value:0}};
 const mesh=new T.Mesh(new T.CylinderGeometry(.27,1,1,64,1,true),new T.ShaderMaterial({
   ...materialOptions,uniforms:u,side:T.DoubleSide,forceSinglePass:true,
   vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 st;
   uniform float strength,phase;
   void main(){
     float theta=st.x*6.283185;
     float band=.5+.5*sin(19.*theta+.26*phase+sin(7.*theta)*2.);
     float fine=pow(.5+.5*cos(53.*theta-.17*phase+sin(11.*theta)),7.);
     float soft=.22+.37*band+.75*pow(band,5.)+.52*fine;
     float edge=smoothstep(.0,.24,st.y)*(1.-smoothstep(.76,1.,st.y));
     gl_FragColor=vec4(2.42,1.34,.376,.13*strength*soft*edge);
   }`
 }));
 mesh.renderOrder=4;mesh.visible=false;
 return {mesh,u};
}
function frogStars(){
 // Draw the eyes, belly and little feet as a three-dimensional asterism.
 const shape=[
   [-.83,.24],[-.88,.6],[-.69,.84],[-.45,.83],[-.31,.65],[.31,.65],[.45,.83],[.69,.84],[.88,.6],[.83,.24],
   [1.07,-.19],[.99,-.52],[.83,-.65],[.93,-.82],[.48,-.8],[.37,-.69],[-.37,-.69],[-.48,-.8],[-.93,-.82],[-.83,-.65],[-.99,-.52],[-1.07,-.19],
   [-.57,.55,.15],[.57,.55,.15],[-.39,.24,.21],[0,.18,.3],[.39,.24,.21],[-.73,-.14,.1],[-.5,-.41,.3],[.5,-.41,.3],[.73,-.14,.1]
 ];
 const group=new T.Group(),stars=sparks(shape.length,3),data=[];
 for(const [i,[x,y,z=0]] of shape.entries()){
   stars.vertices.setXYZ(i,x,y,z);stars.seeds.setXYZ(i,i===22||i===23?1:(.27+i*.193)%1,0,i/shape.length);
 }
 for(const [a,b] of [...Array.from({length:22},(_,i)=>[i,(i+1)%22]),[24,25],[25,26],[0,27],[27,28],[9,30],[30,29]]){
   for(const j of [a,b])data.push(...shape[j].slice(0,2),shape[j][2]||0);
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(data,3));
 const thread=new T.LineSegments(geo,new T.LineBasicMaterial({...materialOptions,color:0xffdf98,opacity:0}));
 group.add(thread,stars.points);group.visible=false;
 return {group,draw(age,alpha,scale){
   group.visible=alpha>0;
   stars.draw(age,alpha,scale);
   thread.material.opacity=alpha*.81;
   geo.setDrawRange(0,2*Math.floor(data.length/6*Math.min(1,reduce.matches?1:age/1.15)));
   if(!reduce.matches)group.position.y=7.38+.117*Math.sin(age*1.22);
 }};
}
const opacity=(age,end)=>age<0||age>=end?0:T.MathUtils.smoothstep(age,0,.46)*(1-T.MathUtils.smoothstep(age,end-1.42,end));
export function wonders(api){
 const {scene,renderer,pos,request}=api;
 const root=new T.Group();root.name='Museum rituals';scene.add(root);
 let light,petals,stars,trail,burst;
 let atLight=-100,atStars=-100,atWave=-100,atLaugh=-100;
 function miracle(site,t){
   if(!light){
     light=shaft();petals=sparks(api.small||api.quality.low?66:134,0);
     root.add(light.mesh,petals.points);
   }
   const work=exhibits.find(e=>e.work.id===site.key);
   const radius=work.figure?3.45:2.1,h=site.key==='angel'?16:site.key==='ascension'?13:7.9;
   const d=work.figure?0:1.15;
   const x=site.x+Math.sin(work.yaw)*d,z=site.z+Math.cos(work.yaw)*d;
   const base=floorAt(site);petals.points.position.y=base;
   light.mesh.position.set(x,base+h/2,z);light.mesh.scale.set(radius,h,radius);
   for(let i=0;i<petals.vertices.count;i++){
     const a=i*2.399963,r=radius*(.39+.61*petals.seeds.getY(i));
     petals.vertices.setXYZ(i,x+r*Math.sin(a),h,z+r*Math.cos(a));
   }
   petals.vertices.needsUpdate=true;atLight=t;request();
 }
 function constellation(t){
   if(!stars){stars=frogStars();root.add(stars.group)}
   stars.group.position.set(0,7.38,-22.08);
   stars.group.lookAt(pos.x,1.67,pos.z);
   stars.group.scale.setScalar(1.37);atStars=t;request();
 }
 function relay(actors,t){
   if(!trail){trail=sparks(96,1);root.add(trail.points)}
   for(let i=0;i<96;i++){
     const f=i/95*(actors.length-1),j=Math.min(actors.length-2,Math.floor(f));
     const a=actors[j],b=actors[j+1],k=f-j;
     trail.vertices.setXYZ(i,a.x+(b.x-a.x)*k,floorAt(a)*(1-k)+floorAt(b)*k+1.43+3.88*k*(1-k),a.z+(b.z-a.z)*k);
     trail.seeds.setZ(i,i/95);
   }
   trail.vertices.needsUpdate=trail.seeds.needsUpdate=true;atWave=t;request();
 }
 function laugh(members,t){
   if(!burst){burst=sparks(11*14,2);root.add(burst.points)}
   const size=Math.min(11,members.length);
   for(let i=0;i<size*14;i++){
     const actor=members[Math.floor(i/14)];
     burst.vertices.setXYZ(i,actor.x,floorAt(actor)+1.56,actor.z);
   }
   burst.points.geometry.setDrawRange(0,size*14);burst.vertices.needsUpdate=true;atLaugh=t;request();
 }
 function draw(t){
   const busy=t<Math.max(atLight+7,atStars+16,atWave+4.5,atLaugh+4.1);
   if(!busy&&!root.visible)return false;
   root.visible=busy;
   const scale=Math.min(2.45,Math.max(.65,renderer.domElement.height/940));
   const on=opacity(t-atLight,7);
   if(light){
     light.mesh.visible=on>0;
     light.u.strength.value=on;light.u.phase.value=reduce.matches?0:t-atLight;
     petals.draw(t-atLight,on,scale);
   }
   stars?.draw(t-atStars,opacity(t-atStars,16),scale);
   trail?.draw(t-atWave,opacity(t-atWave,4.5),scale);
   burst?.draw(t-atLaugh,opacity(t-atLaugh,4.1),scale);
   return busy;
 }
 return {miracle,constellation,relay,laugh,draw,root};
}
