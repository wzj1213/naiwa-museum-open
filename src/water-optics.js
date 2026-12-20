import {courtLight} from './court.js';
import {skyDirection} from './skylight.js';
const shared=courtLight+skyDirection+`
 uniform sampler2D cells;
 uniform float clock,night;
 varying vec3 pos;
 varying vec2 fuv;
 float noiseAt(vec2 p){return texture2D(cells,p/256.).r;}
 vec3 lightMix(vec3 daylight,vec3 moon){return mix(daylight,moon,night);}
`;
export const lagoon=shared+`
 // The spray lands at the same eight radii used by the ballistic jets.
 // Intersect the reflected ray with the plinth before looking at the sky.
 vec3 reflectedCourt(vec3 v,vec2 p){
   vec3 radiance=courtView(pos,v,2.03,night);
   float d=max(.0001,dot(v.xz,v.xz));
   float q=-dot(v.xz,p)/d;
   float distance=length(p+v.xz*q);
   float near=q-sqrt(max(0.,1.12-distance*distance)/d);
   if(q>0.&&distance<1.125){
     float edge=1.-smoothstep(.984,1.125,distance);
     float h=pos.y+v.y*near;
     vec3 stone=lightMix(vec3(.513,.457,.398),vec3(.132,.106,.093));
     vec3 gold=vec3(.834,.373,.061)*(.52+.38*noiseAt(p*4.))*(1.-.57*night);
     vec3 reflection=mix(stone,gold,smoothstep(1.756,1.856,h));
     float foot=1.-smoothstep(1.96,2.712,h);
     float shape=(1.-smoothstep(.618,1.21,distance))*(1.-smoothstep(4.56,5.693,abs(h)));
     radiance=mix(radiance,reflection,max(foot*edge,shape));
   }
   return radiance;
 }
 void main(){
   vec2 q=pos.xz-vec2(0.,-22.08);
   float r=length(q);
   float phi=atan(q.y,q.x);
   float a=mod(phi+.392699,.785398)-.392699;
   vec2 radial=r*vec2(cos(a),sin(a));
   float d=length(radial-vec2(2.73,0.));
   float t=clock;
   vec2 offset=vec2(sin(q.y*7.+t*.38),cos(q.x*6.-t*.41))*.033;
   float f=noiseAt((q+offset)*5.4+t*vec2(.926,-.42));
   float f2=noiseAt(q*16.93-t*vec2(.414,1.506));
   float shortWave=1.-smoothstep(.16,1.76,fwidth(d*34.));
   float crest=sin(d*34.-t*5.97+.64*f)*exp(-1.41*d);
   float ripple=.00841*crest*shortWave+.0033*sin(22.*r-2.54*t+f*2.81);
   float wave=ripple+.013*f+.00391*f2+.00151*noiseAt(q*40.-t*2.4);
   vec3 n=normalize(cross(dFdx(vec3(q.x,wave,q.y)),dFdy(vec3(q.x,wave,q.y))));
   if(n.y<0.)n=-n;
   vec3 v=normalize(cameraPosition-pos);
   vec3 ref=reflect(-v,n);
   float cosV=max(0.,dot(v,n));
   float fresnel=.052+.867*pow(1.-cosV,4.133);
   // Light through the ripple field and a shallow, jointed pool floor.
   vec2 bottom=q-.22*v.xz+n.xz*.411;
   float vein=noiseAt(bottom*3.66+t*.15)-noiseAt(bottom*4.01-.28*t);
   float caustic=pow(1.-abs(vein),13.);
   vec2 tesserae=abs(fract(bottom*8.)-.5);
   vec2 hit=1.-smoothstep(vec2(.428),vec2(.46)+fwidth(bottom)*9.,tesserae);
   float grout=.882+.118*hit.x*hit.y;
   float wall=smoothstep(.974,1.38,r)*(1.-smoothstep(3.05,3.41,r));
   vec3 bed=mix(vec3(.026,.132,.123),vec3(.111,.265,.218),wall);
   float under=1.-smoothstep(.872,1.09,length(q-clamp(-dot(q,sunlight.xz)*1.814,0.,1.97)*(-sunlight.xz)));
   vec3 color=lightMix(bed,bed*vec3(.082,.19,.349))*grout*(.83+.241*f2+.378*caustic);
   color*=1.-.427*under;
   color=mix(color,reflectedCourt(ref,q),fresnel);
   float spec=pow(max(.0,dot(ref,sunlight)),261.);
   color+=lightMix(vec3(5.5,4.39,3.7),vec3(.54,.67,.9))*spec;
   float foam=1.-smoothstep(.036,.251,d+.104*(f-.5));
   float splash=foam*(.669+noiseAt(q*68.+t*2.701)*.59)+.205*exp(-2.8*d)*(1.+crest);
   vec3 bubbles=lightMix(vec3(.867,1.,.936),vec3(.19,.236,.318));
   color+=splash*bubbles;
   color+=night*vec3(.466,.214,.035)*pow(clamp(dot(ref,normalize(vec3(-q.x,2.54,-q.y))),.0,1.),13.);
   gl_FragColor=vec4(max(vec3(.001),color),1.);
 }
`;

export const stream=shared+`
 varying vec3 nm;
 void main(){
   vec3 n=normalize(nm),v=normalize(cameraPosition-pos);
   vec2 coord=fuv*vec2(49.6,6.34)-vec2(clock*8.9,0.);
   vec3 frost=texture2D(cells,coord/256.).rgb-.5;
   n=normalize(n+frost*(.119+.217*fuv.x));
   float F=.065+.865*pow(1.-abs(dot(v,n)),2.6);
   vec3 ray=reflect(-v,n);
   vec3 ambient=courtView(pos,ray,2.96,night);
   float swirl=sin(fuv.x*77.-clock*8.+2.76*frost.r+fuv.y*4.);
   float strip=pow(max(0.,cos(fuv.y*18.84955+swirl*.9+.673*frost.g)),12.);
   vec3 base=lightMix(vec3(.201,.31,.324),vec3(.055,.073,.132));
   vec3 highlight=lightMix(vec3(1.,.934,.793),vec3(.303,.376,.542));
   float light=pow(max(.0,dot(ray,sunlight)),63.);
   vec3 c=mix(base,ambient,.14+F*.79)+highlight*(.144+.616*strip+light*5.1);
   gl_FragColor=vec4(c,min(.982,.438+.458*F+.37*strip+.136*frost.g));
 }
`;
