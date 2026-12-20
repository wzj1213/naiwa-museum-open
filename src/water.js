import * as T from 'three';
import {solarCaustics} from './sun-glints.js';
import {lagoon,stream} from './water-optics.js';
import {minerals} from './finishes.js';
import {maps,node,geo,patch,mesh,materials as M,PI,TAU,V,ball,cyl,ring,line,std,shadow,sweep,circle} from './fabric.js';

const clock={value:0},night={value:0};
export function waterTime(t,n){clock.value=t;night.value=n}
const vert=`
 varying vec3 pos;
 varying vec3 nm;
 varying vec2 fuv;
 void main(){
   vec4 p=vec4(position,1.);
   vec3 n=normal;
   #ifdef USE_INSTANCING
     p=instanceMatrix*p;
     n=mat3(instanceMatrix)*n;
   #endif
   pos=(modelMatrix*p).xyz;
   nm=normalize(mat3(modelMatrix)*n);
   fuv=uv;
   gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
 }
`;
const droplets=`
 uniform float clock;
 attribute vec4 launch;
 varying float alpha;
 void main(){
   float s=fract(clock*launch.w+launch.z);
   float a=launch.x+s*launch.y;
   float r=2.738+s*(.12+.149*sin(launch.z*177.));
   float y=.451+(1.2+.74*sin(launch.z*52.))*s*(1.-s);
   vec3 p=vec3(cos(a)*r,y,-22.08+sin(a)*r);
   vec4 eye=viewMatrix*vec4(p,1.);
   gl_Position=projectionMatrix*eye;
   gl_PointSize=clamp(22./(-eye.z),1.,4.8);
   alpha=1.-.68*s;
 }
`;
export function fountainJets(root,basin){
 const waterMaterial=(frag,extra={})=>new T.ShaderMaterial({
    transparent:false,uniforms:{night,clock,cells:{value:minerals()},court:{value:maps.court}},vertexShader:vert,fragmentShader:frag,...extra
 });
 const pool=circle(basin,waterMaterial(lagoon),0,.462,0,3.368,92);pool.rotation.x=-PI*.5;
 const glass=waterMaterial(stream,{transparent:true,depthWrite:false,side:T.DoubleSide});
 const drops=[];
 for(let i=0;i<8;i++){
   const angle=TAU*i/8;
   const section=node(basin,0,0,0,angle);
   // The section gets narrower as gravity accelerates the falling jet.
   const jet=geo('arcStream',()=>patch(58,12,(t,u)=>{
     const a=TAU*u,k=(1.849-5.48*t)/1.697,c=1/Math.sqrt(1+k*k);
     const r=(.034+.006*c)*(1.+.069*Math.sin(6*a+19.43*t));
     return [1.033+1.697*t-r*k*c*Math.cos(a),1.352-.89*t+2.74*t*(1.-t)+r*c*Math.cos(a),r*Math.sin(a),1,t,u];
   }));
   mesh(section,jet,glass);
   const bronze=M.bronze;
   const nozzle=node(section,1.024,1.339,0);
   ball(nozzle,bronze,0,0,0,.102,.147,.139,20);
   const spout=node(nozzle,.022,.034,0);
   spout.rotation.z=-.752;
   cyl(spout,M.brass,0,.031,0,.075,.109,.099,24);
   cyl(spout,M.gold,0,.081,0,.087,.086,.035,24);
   cyl(spout,bronze,0,.105,0,.053,.061,.014,24);
   for(let j=0;j<52;j++)drops.push(angle+.029*Math.sin(j*12.51),.108*Math.sin(j*2.722),(j*.712329+i*.31)%1,1.03+.4*Math.sin(j*4.233));
 }
 const g=new T.BufferGeometry();
 g.setAttribute('launch',new T.Float32BufferAttribute(drops,4));
 g.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(drops.length*.75),3));
 const mat=new T.ShaderMaterial({
   uniforms:{clock},vertexShader:droplets,fragmentShader:`varying float alpha;void main(){
    float r=length(gl_PointCoord-.5);
    gl_FragColor=vec4(1.12,1.27,1.29,.734*alpha*(1.-smoothstep(.11,.5,r)));
   }`,transparent:true,depthWrite:false,blending:T.AdditiveBlending
 });
 const sparkle=new T.Points(g,mat);sparkle.frustumCulled=false;
 return sparkle;
}
export function orrery(r){
 const q=node(r,0,2.252,-1.398);
 const wire=std(0xeaba69,.214,.929,{emissive:0x864207,emissiveIntensity:.034});
 const cut=std(0xb9813a,.32,.879);
 for(const m of [wire,cut]){
   Object.assign(m.userData,{exterior:true,court:'ring',probe:false});
 }
 // A rolled profile gives the edge a bright crown and a dark return.
 // The narrow sun reflection moves continuously along the smooth tube.
 const hoop=(p,m,r,d)=>mesh(p,geo('hoop'+r+','+d,()=>new T.TorusGeometry(r,d,12,220)),m);
 const scale=cyl(q,cut,0,0,0,2.517,2.517,.093,216,true);
 scale.rotation.x=PI/2;cut.side=T.DoubleSide;
 hoop(q,wire,2.472,.032);
 hoop(q,wire,2.759,.0255);
 for(const side of [-1,1]){
   hoop(q,wire,2.521,.012).position.z=side*.044;
   hoop(q,wire,2.487,.011).position.z=side*.032;
 }
 for(const angle of [-.469,.469]){
   const a=node(q);a.rotation.z=angle;
   hoop(a,wire,2.715,.0158).rotation.x=.667;
 }
 // Every fifth division has a slightly heavier raised head.
 for(let i=0;i<90;i++){
   const phi=i*TAU/90,n=node(q);n.rotation.z=phi;
   const major=i%5===0;
   line(n,wire,V(0,2.516,0),V(0,2.752,0),major?.018:.013,8);
   if(major)for(const y of [2.544,2.728])cyl(n,cut,0,y,0,.024,.026,.037,10);
 }
 solarCaustics(q,night,2.759,.0255);
}
