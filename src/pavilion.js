import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { circle,box,mesh,plane,materials as M,maps,PI,TAU,patch,repeat,plain,std,shadow,ring,V } from './fabric.js';
import {touch} from './base.js';
import {slope} from './skylight.js';

export function lightGallery(renderer,scene){
 const gpu=renderer.getContext();
 const ext=gpu.getExtension('WEBGL_debug_renderer_info');
 const soft=ext&&/swiftshader|llvmpipe|software/i.test(gpu.getParameter(ext.UNMASKED_RENDERER_WEBGL));
 const small=touch.matches || soft;
 const env=new RoomEnvironment();
 const pmrem=new T.PMREMGenerator(renderer);
 const rt=pmrem.fromScene(env,.035,.1,120,{size:128});
 scene.environment=rt.texture;
 scene.environmentIntensity=.22;
 env.dispose();pmrem.dispose();
 scene.background=new T.Color(0xcde7ff);
 scene.fog=new T.FogExp2(0xfff6e6,.009);
 const sky=new T.HemisphereLight(0xc9e0ff,0xffd5b1,.59);scene.add(sky);
 const sun=new T.DirectionalLight(0xffebc5,2.47);sun.position.set(-78*slope,82,24-78*slope);sun.target.position.set(0,4,24);scene.add(sun,sun.target);
 const fill=new T.DirectionalLight(0xd5e5ff,.46);fill.position.set(6,14,-17);scene.add(fill);
 const front=new T.DirectionalLight(0xffebca,.42);front.position.set(1,0,7);scene.add(front);
 sun.castShadow=true;
 const cam=sun.shadow.camera;
 cam.up.set(0,0,-1);
 Object.assign(cam,{near:14,far:201,left:-54,right:54,top:63,bottom:-63});cam.updateProjectionMatrix();
 // On shared-memory desktops the static sun has to fit alongside the
 // colour buffers, browser and server. The photo buffer stays full-size.
 const compact=small||navigator.hardwareConcurrency<=4||navigator.deviceMemory<=4;
 const shadowSize=compact?2048:4096;
 sun.shadow.mapSize.set(shadowSize,shadowSize);
 sun.shadow.bias=-.00016;sun.shadow.normalBias=.028;sun.shadow.radius=1.68;
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFShadowMap;
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
 renderer.toneMapping=T.NeutralToneMapping;renderer.toneMappingExposure=.98;
 const votive=new T.PointLight(0xffdfad,13,13,2);
 votive.position.set(1.92,5.32,.37);scene.add(votive);
 const halo=new T.PointLight(0xffc156,10,7.5,1.64);
 halo.position.set(-1.04,4.8,-3.465);scene.add(halo);
 return {small,soft,sun,sky,fill,front,votive,halo};
}
export function pavement(scene,root,low){
 const mat=std(0xf3efe6,.382,.044,{map:maps.ivory});
 mat.userData.finish='floor';
 // One planar reflector spans both wings. The notch on either side of
 // the nave stays open to the landscape beneath the parapets.
 const nave=29,wings=48,n=12.031,south=78,crossing=30;
 function footprint(border){
   const a=nave+border,b=wings+border,s=-south-border,t=-crossing+border;
   const shape=new T.Shape();
   shape.moveTo(-a,n);shape.lineTo(a,n);shape.lineTo(a,t);shape.lineTo(b,t);
   shape.lineTo(b,s);shape.lineTo(-b,s);shape.lineTo(-b,t);shape.lineTo(-a,t);shape.closePath();
   const g=new T.ShapeGeometry(shape),{position,uv}=g.attributes;
   for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/59+.5,position.getY(i)/61+.5);
   return g;
 }
 const floor=mesh(scene,footprint(.5),mat);
 floor.rotation.x=-PI/2;floor.name='marbleFloor';
 const terrace=plane(scene,M.paving,0,0,-21.2655,59,18.469);
 terrace.rotation.x=-PI/2;terrace.name='terrace';
 // A second pass into a modest texture gives moving, softened floor reflections.
 const shader=Reflector.ReflectorShader;
 const refl=new Reflector(footprint(0),{
   textureWidth:low?448:880,textureHeight:low?288:512,multisample:0,clipBias:.0007,
   shader:{...shader,uniforms:{...shader.uniforms,time:{value:0}},
     vertexShader:'varying vec2 groundSpot;\n'+shader.vertexShader.replace(
       'vUv = textureMatrix', 'groundSpot = vec2(position.x,-position.y);vUv = textureMatrix'),
     fragmentShader:'uniform float time;varying vec2 groundSpot;\n'+shader.fragmentShader.replace(
      'gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );',`
        vec2 st=vUv.xy/vUv.w;
        vec2 p=groundSpot+vec2(.94,2.49);
        float r=length(p);
        float pool=1.-smoothstep(3.60,3.624,r);
        float grazing=1.-clamp(cameraPosition.y/length(cameraPosition-vec3(groundSpot.x,.01,groundSpot.y)),0.,1.);
        // Capillary waves across the basin. Resolve the smaller wavelets
        // only when their wavelength spans at least a couple of pixels.
        vec2 u=p+vec2(.061*sin(6.209*p.y+time*.722),.048*sin(4.352*p.x-time*.691));
        vec3 phase=vec3(dot(u,vec2(8.21,19.66)),dot(u,vec2(-17.21,26.864)),dot(u,vec2(28.1,7.603)))+time*vec3(-1.982,2.519,1.662);
        vec3 ripple=sin(phase)*(1.-smoothstep(vec3(1.31),vec3(3.25),fwidth(phase)));
        float wave=dot(ripple,vec3(.614,.36,.261));
        float tide=dot(ripple,vec3(.251,-.59,.45));
        st.y+=pool*(.00353*wave+.00108*tide);
        st.x+=pool*.00138*tide;
        vec2 d=mix(vec2(.0026,.0045),vec2(.00057,.0015),pool);
        vec3 blurred=(texture2D(tDiffuse,st).rgb*2.+texture2D(tDiffuse,st+d).rgb+texture2D(tDiffuse,st-d).rgb+texture2D(tDiffuse,st+vec2(d.x,-d.y)).rgb+texture2D(tDiffuse,st+vec2(-d.x,d.y)).rgb)/6.;
        float light=pow(smoothstep(.45,1.12,abs(wave-.482*tide)),4.);
        float contact=smoothstep(2.09,2.43,r)*(1.-smoothstep(3.47,3.622,r));
        vec3 reflection=min(blurred,vec3(2.8))*(1.+pool*(.071*tide+.052*wave+.39*light));
        reflection*=1.-pool*.21*(1.-contact);
        gl_FragColor=vec4(reflection,mix(.086+.198*pow(grazing,2.7),.514+.228*grazing+.041*wave,pool));`)}
 });
 refl.material.transparent=true;refl.material.depthWrite=false;refl.rotation.x=-PI/2;refl.position.y=.010;refl.renderOrder=-1;scene.add(refl);
 refl.userData.reflectingAreas=[[-nave,nave,-n,crossing],[-wings,wings,crossing,south]];
 return {floor,refl};
}
const {sin,cos}=Math;
