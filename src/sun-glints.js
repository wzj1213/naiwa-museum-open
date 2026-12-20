import * as T from 'three';
import {skyDirection} from './skylight.js';

// For a highlight on a circular tube, the bisector of light and view
// must be normal to its tangent. Locate the zero crossing on each arc.
// Nothing rotates on a timer, and depth testing keeps the sun glints
// hidden behind the statue or a pier when the visitor walks around it.
export function solarCaustics(parent,night,radius,tube){
 const g=new T.BufferGeometry(),pos=[],faces=[];
 const n=80;
 for(let i=0;i<n;i++){
   const j=i*4;
   for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]])pos.push(x,y,i*2*Math.PI/n);
   faces.push(j,j+1,j+2,j,j+2,j+3);
 }
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setIndex(faces);
 g.boundingSphere=new T.Sphere(new T.Vector3(),radius+.27);
 const shader=new T.ShaderMaterial({
   uniforms:{night,radius:{value:radius},tube:{value:tube}},
   transparent:true,blending:T.AdditiveBlending,depthWrite:false,
   vertexShader:skyDirection+`
    varying vec2 local;
    varying float energy;
    uniform float radius,tube,night;
    float testArc(float t,vec3 eye){
       vec3 norm=vec3(cos(t),sin(t),0.);
       return dot(sunlight+normalize(eye-radius*norm),vec3(-norm.y,norm.x,0.));
    }
    void main(){
       vec3 eye=cameraPosition-modelMatrix[3].xyz;
       float s=position.z;
       float stepArc=6.2831853/${n}.;
       float a=testArc(s,eye),b=testArc(s+stepArc,eye);
       if((a>0.)==(b>0.)||night>.998){
         gl_Position=vec4(-2.,-2.,-2.,1.);
         energy=0.;local=vec2(0.);return;
       }
       float t=s+stepArc*a/(a-b);
       vec3 center=radius*vec3(cos(t),sin(t),0.);
       vec3 view=normalize(eye-center);
       vec3 h=normalize(view+sunlight);
       vec3 p=center+tube*h;
       vec4 screen=modelViewMatrix*vec4(p,1.);
       local=position.xy;
       float size=min(.27,.047*abs(screen.z));
       screen.xy+=size*local;
       screen.z+=.011;
       gl_Position=projectionMatrix*screen;
       energy=(1.-night)*smoothstep(.08,.594,dot(h,view))*(1.-smoothstep(10.,23.,length(eye)));
    }`,
   fragmentShader:`
    varying vec2 local;
    varying float energy;
    void main(){
       vec2 a=abs(mat2(.982,.189,-.189,.982)*local);
       float r=length(a);
       float rays=exp(-72.*min(a.x,a.y)-r*4.11);
       float glow=exp(-r*7.2);
       float pin=exp(-r*r*302.);
       gl_FragColor=vec4(4.73*pin*vec3(1.,.982,.816)+(.91*glow+1.38*rays)*vec3(1.,.667,.321),energy);
    }`
 });
 shader.userData.probe=false;
 const mesh=new T.Mesh(g,shader);mesh.renderOrder=4;parent.add(mesh);
}
