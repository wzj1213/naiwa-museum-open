import * as T from 'three';
import {reduce} from './base.js';
import {haloSeconds} from './homage.js';

// One small, depth-tested patch centred on the existing animated gold
// hoop. Project the plane of the hoop into view space so the light follows
// the tilt of each head, even when one partner is seated or mid-bow.
let patch;
export function sharedHalo(root,joint){
 patch??=new T.PlaneGeometry(.94,.94);
 const time={value:0},power={value:0};
 const material=new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
   uniforms:{time,power},
   vertexShader:`
     varying vec2 offset;
     varying float ratio;
     void main(){
       vec3 normalView=normalize(modelViewMatrix[1].xyz);
       vec2 up=normalView.xy;
       up=length(up)>.001?normalize(up):vec2(0.,1.);
       vec2 axis=vec2(up.y,-up.x);
       offset=vec2(dot(position.xy,axis),dot(position.xy,up));
       ratio=clamp(abs(normalView.z),.235,1.);
       vec4 center=modelViewMatrix[3];
       center.xy+=position.xy;
       gl_Position=projectionMatrix*center;
     }`,
   fragmentShader:`
     uniform float time,power;
     varying float ratio;
     varying vec2 offset;
     void main(){
       vec2 q=vec2(offset.x,offset.y/ratio);
       float r=length(q);
       float dist=abs(r-.208);
       float a=atan(q.y,q.x+.00001);
       float arc=pow(max(0.,.5+.5*cos(2.*a-1.75*time)),5.);
       float outer=abs(r-.26);
       float aa=clamp(fwidth(r),.002,.024);
       float rim=1.-smoothstep(0.,aa+.006,dist);
       float filigree=1.-smoothstep(.001,.003+aa,outer);
       float light=exp(-dist*22.)*.74+exp(-outer*28.)*.32;
       float theta=.47*time+.18;
       float n=floor((a-theta)/.785398+.5);
       float b=n*.785398+theta;
       vec2 star=abs(offset-.26*vec2(cos(b),ratio*sin(b)));
       float d=length(star);
       float flare=exp(-d*37.)+exp(-d*18.-min(star.x,star.y)*470.)*1.8;
       flare*=.51+.49*cos(3.14159*n+time*2.3);
       float fade=1.-smoothstep(.35,.45,length(offset));
       vec3 gold=vec3(1.85,.835,.19)*(light+.65*filigree);
       vec3 white=vec3(2.45,1.78,.83)*(rim+flare+arc*(.85*filigree+light));
       gl_FragColor=vec4(gold+white,power*fade);
     }`
 });
 const light=new T.Mesh(patch,material);
 light.name='Mutual blessing';
 light.frustumCulled=false;light.matrixAutoUpdate=false;light.renderOrder=4;
 root.add(light);
 return {draw(age,visibility){
   light.visible=age>=0&&age<haloSeconds;
   if(!light.visible)return;
   light.matrix.copy(joint);light.matrixWorldNeedsUpdate=true;
   time.value=reduce.matches?.8:age;
   power.value=visibility*T.MathUtils.smoothstep(age,0,.35)*
     (1.-T.MathUtils.smoothstep(age,haloSeconds-1.16,haloSeconds));
 },dispose:()=>material.dispose()};
}
