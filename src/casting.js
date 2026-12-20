import * as T from 'three';
import {ball,node,ring,TAU,std,plain,sweep,V,maps} from './fabric.js';
import {minerals} from './finishes.js';

// Average the normal on each side of a texture seam without merging the
// two sets of UVs. The original scans stay untouched in the library.
export function soften(g,refine){
 const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
 const groups=new Map(),members=[],index=g.index.array;
 const scale=100000;
 for(let i=0;i<p.count;i++){
    const key=Math.round(p.getX(i)*scale)+','+Math.round(p.getY(i)*scale)+','+Math.round(p.getZ(i)*scale);
    if(!groups.has(key))groups.set(key,V());
    const normal=groups.get(key);
    normal.x+=n.getX(i);normal.y+=n.getY(i);normal.z+=n.getZ(i);
    members.push(normal);
 }
 for(const v of groups.values())v.normalize();
 members.forEach((v,i)=>n.setXYZ(i,v.x,v.y,v.z));
 n.needsUpdate=true;
 if(!refine)return g;
 const edges=new Map(),xyz=[...p.array],normals=[...n.array],tex=[...uv.array],faces=[];
 const a=V(),b=V(),na=V(),nb=V(),delta=V(),fold=V();
 // Phong subdivision rounds the coarse silhouettes. Move the midpoint
 // towards its two tangent planes, limiting the offset at sharp creases.
 function midpoint(u,v){
    const k=Math.min(u,v)*p.count+Math.max(u,v);
    if(edges.has(k))return edges.get(k);
    const id=xyz.length/3;
    a.fromBufferAttribute(p,u);b.fromBufferAttribute(p,v);
    na.fromBufferAttribute(n,u);nb.fromBufferAttribute(n,v);
    delta.subVectors(b,a);
    fold.copy(na).multiplyScalar(-.25*na.dot(delta)).addScaledVector(nb,.25*nb.dot(delta));
    a.lerp(b,.5).addScaledVector(fold,.82*T.MathUtils.smoothstep(na.dot(nb),-.1,.87));
    na.add(nb).normalize();
    xyz.push(a.x,a.y,a.z);normals.push(na.x,na.y,na.z);
    tex.push((uv.getX(u)+uv.getX(v))*.5,(uv.getY(u)+uv.getY(v))*.5);
    edges.set(k,id);return id;
 }
 for(let i=0;i<index.length;i+=3){
   const a=index[i],b=index[i+1],c=index[i+2];
   const d=midpoint(a,b),e=midpoint(b,c),f=midpoint(c,a);
   faces.push(a,d,f,d,b,e,e,c,f,d,e,f);
 }
 const model=new T.BufferGeometry();
 model.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
 model.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
 model.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 model.setIndex(faces);
 return model;
}
export function castMetal(key,pigment){
 const wing=key==='angel',keeper=key==='frog';
 const m=std(0xffffff,keeper?.409:.365,keeper?.46:.594,{map:key==='god'?maps.gild:pigment,side:T.DoubleSide});
 if(key==='god'){
   m.roughness=.224;m.metalness=.881;
   m.userData.exterior=true;m.userData.court='cast';
 }
 m.customProgramCacheKey=()=>'bronze'+key;
 m.onBeforeCompile=s=>{
   s.uniforms.stipple={value:minerals()};
   s.uniforms.leafColor={value:maps.gild};s.uniforms.leafDetail={value:maps.gildSurface};
   s.fragmentShader='uniform sampler2D stipple,leafColor,leafDetail;\n'+s.fragmentShader.replace('#include <map_fragment>',`
     vec3 old=${key==='god'?'vec3(.617*vMapUv.x)':'texture2D(map,vMapUv).rgb'};
     vec2 lathe=vec2(place.x-.428*place.z,place.y+.62*place.z);
     vec3 foil=texture2D(leafColor,lathe*1.61).rgb;
     vec3 imperfections=texture2D(leafDetail,lathe*1.61).rgb;
     vec3 grains=texture2D(stipple,lathe*.605).rgb-.5;
     vec3 holes=texture2D(stipple,lathe*2.609).rgb-.5;
     vec3 oxide=texture2D(stipple,lathe*.097+grains.xy*.004).rgb-.5;
     // The deepest stippling catches a little tarnish. Broad colour
     // variation runs across the whole casting, independent of the UV cuts.
     vec3 patina=texture2D(stipple,lathe*.0047+.0021*oxide.xy).rgb;
     float worn=smoothstep(.231,.89,.49*patina.r+.193*oxide.x+.22*old.g+.281*foil.g);
     float hue=old.b/max(.04,old.r);
     float silver=${wing?'smoothstep(.52,.8,hue)*smoothstep(.12,.451,old.r)':'0.'};
     float relief=${keeper?'smoothstep(.194,.41,hue)*smoothstep(.29,.562,old.r)':'0.'};
     vec3 amber=${keeper?'vec3(.783,.466,.103)':'vec3(.847,.493,.133)'};
     amber=mix(amber,vec3(.938,.72,.393),relief);
     vec3 metalTone=mix(amber,vec3(.963,.894,.746),silver);
     diffuseColor.rgb=metalTone*(.839+.176*old.r+.071*oxide.g+.074*grains.r+.129*holes.g)*mix(vec3(1.),foil/vec3(.946,.738,.32),.745);
     ${key==='god'?`
       diffuseColor.rgb*=mix(vec3(.591,.619,.772),vec3(.811,.859,1.021),worn);
       diffuseColor.rgb*=1.-.23*smoothstep(.309,.533,holes.g+patina.g*.086);
     `:''}
   `).replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     roughnessFactor=clamp(roughnessFactor+${key==='god'?'.062*(.62-worn)+.081*holes.x+.049*oxide.x+.046*grains.g+.588*(imperfections.b-.282)':'.117*holes.x+.117*oxide.x+.071*grains.g+.83*(imperfections.b-.282)'},.14,.72);
     metalnessFactor*=1.-.659*silver;
     vec2 nick=imperfections.xy-vec2(.502,.498);
     normal=normalize(normal+mat3(viewMatrix)*(${key==='god'?'.014*holes+.01*grains+vec3(nick.x,nick.y,nick.x-nick.y)*1.62':'.061*holes+.03*grains+vec3(nick.x,nick.y,nick.x-nick.y)*3.8'}));
   `);
 };
 return m;
}
export function inlay(parent,key){
 const iris=std(0xa4b161,.29,.25),onyx=std(0x17150e,.084,.14);
 const glint=plain(0xfffef9);glint.color.setScalar(1.91);
 const gold=std(0xe1ba70,.206,.81),mouth=std(0x50311b,.452,.26);
 const socket=node(parent);
 if(key==='god')socket.rotation.x=-.134;
 function eye(x,y,z,turn,pitch,w,depth){
   const q=node(socket,x,y,z,turn);
   q.rotation.x=pitch;
   ball(q,iris,0,0,0,w,.952*w,depth,36);
   const lip=ring(q,gold,0,0,0,w,.036*w,TAU,48);lip.scale.y=.952;
   ball(q,onyx,0,0,.745*depth,w*.644,w*.631,depth*.51,34);
   ball(q,glint,-w*.201,w*.291,1.196*depth,w*.104,w*.081,w*.035);
 }
 if(key==='frog'){
    for(const s of [-1,1])eye(.179*s+.004,2.683,.245,.61*s,-.393,.093,.042);
    sweep(socket,mouth,[[-.123,2.532,.332],[-.07,2.531,.347],[.003,2.53,.356],[.079,2.531,.347],[.127,2.532,.33]],.008,27,8);
 }else if(key==='god'){
    for(const s of [-1,1])eye(.198*s-.036,3.657,.804,.553*s,-.287,.111,.051);
    sweep(socket,mouth,[[-.173,3.577,.839],[-.105,3.574,.868],[-.037,3.573,.88],[.033,3.574,.873],[.101,3.577,.849]],.011,24,8);
 }else{
    eye(-.157,2.51,.335,-.338,-.353,.149,.099);
    eye(.357,2.588,.336,.401,-.314,.145,.101);
 }
}
