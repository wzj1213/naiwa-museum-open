import * as T from 'three';
import {cos,sin,tau,PI,min,sqrt,rand,mix} from './land.js';

// A specimen is described in units of crown radius and full tree height.
// Fronds, limbs and the broken surface of the crown are actual triangles.
// Atlas-free instancing keeps their silhouettes and shadows in register.
const leafVertex=`
 attribute vec3 dye;
 attribute float flexibility;
 varying vec3 site,pigment,N;
 varying float wood;
 uniform float elapsed;
 void main(){
   mat3 axes=mat3(instanceMatrix);
   vec3 scale=vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
   N=normalize(axes*(normal/scale));
   vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
   float k=clamp(position.y,0.,1.);
   float flex=max(flexibility,0.)*min(1.,.42*sqrt(scale.y));
   float gust=sin(dot(p.xz,vec2(.235,.523))+.919*elapsed)+.53*sin(1.912*elapsed+dot(p.xz,vec2(.72,-.93)));
   p.xz+=k*k*gust*(.018+.024*flex)*vec2(1.,-.28);
   p.y+=flex*.012*cos(2.23*elapsed+dot(p.xz,vec2(3.3,2.57)));
   wood=step(flexibility,-.5)-step(1.5,flexibility);
   pigment=dye*instanceColor;
   site=p;
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`;
const leafFragment=`
 varying vec3 site,pigment,N;
 varying float wood;
 uniform highp sampler3D tissue;
 vec3 renderView(){
   vec3 n=normalize(N);
   vec3 V=normalize(cameraPosition-site);
   float depth=distance(cameraPosition,site);
   float sun=dot(n,sunlight);
   float light=daylight(site)*(.206+.794*directSun(site+n*.138));
   vec3 base=pigment;
   float transmission=.0;
   float rim=.0;
   if(wood<-.5){
     transmission=.189;
   }else if(wood>.5){
     vec3 ridges=texture(tissue,site*vec3(.339,.054,.339)).rgb;
     base*=.33+.736*ridges.x+.63*ridges.y+.23*ridges.z;
   }else{
     // Isotropic 3D noise gives the outer shoots a perforated silhouette
     // with no texture poles, even looking exactly along a trunk or branch.
     vec3 clump=texture(tissue,site*.0476).rgb;
     vec3 tuft=texture(tissue,(site.zyx*vec3(.139,-.177,.142))).rgb;
     vec3 bud=texture(tissue,site*.559).rgb;
     float farTree=smoothstep(25.,133.,depth);
     vec3 rough=texture(tissue,site*.08211).rgb;
     float speck=mix(.198*tuft.r+.147*clump.g+.418*bud.g+.237*bud.r,
          .283*rough.r+.426*rough.g+.291*clump.x,farTree);
     speck=.5+(speck-.5)*(1.+.496*farTree);
     float shell=abs(dot(n,V));
     float gate=.552+.205*smoothstep(.104,.64,-dot(n,V))-.394*shell;
     if(speck<gate)discard;
     float top=clamp(.5+.5*n.y,.0,1.);
     float fleck=smoothstep(.507,.748,speck);
     sun+=2.21*(speck-.492)+.705*(bud.x+tuft.z-1.)+.43*(clump.x-.492)+.159*farTree;
     base*=.133+.673*speck+.152*top+.743*fleck+.21*tuft.g;
     float bright=fleck*top*top;
     transmission=.054+.278*max(.0,-dot(V,sunlight))+.571*bright;
     rim=pow(1.-abs(clamp(dot(n,V),-1.,1.)),4.)*(.014+.35*bright);
   }
   vec3 skylight=vec3(.147,.223,.382)*(.607+.54*max(.0,n.y));
   vec3 key=vec3(1.284,1.218,.947)*(clamp(sun,.0,1.)+transmission)*light;
   vec3 day=base*(skylight+key)+vec3(.384,.543,.186)*rim*light*max(.0,sun);
   vec3 night=vec3(.006,.014,.024)+base*vec3(.165,.285,.494)*(.534+max(.0,sun));
   return perspectiveAir(mix(day,night,dusk),site);
 }`;

function builder(random){
 const positions=[],directions=[],dyes=[],bend=[],indices=[];
 const shades=new Map();
 function vertex(x,y,z,nx,ny,nz,colour,level,flex=0){
   positions.push(x,y,z);directions.push(nx,ny,nz);
   if(!shades.has(colour))shades.set(colour,new T.Color(colour));
   const c=shades.get(colour);dyes.push(c.r*level,c.g*level,c.b*level);
   return bend.push(flex)-1;
 }
 function bands(n,start,rows){
   for(let i=0;i<rows;i++){
     for(let j=0;j<n;j++){
       const a=start+i*n+j,b=start+i*n+(j+1)%n;
       indices.push(a,a+n,b,b,a+n,b+n);
     }
   }
 }
 function limb(a,b,r,s,colour=0x765037,n=6,level=1,ratio=.483){
   const axis=new T.Vector3(b[0]-a[0],(b[1]-a[1])/ratio,b[2]-a[2]).normalize();
   const u=new T.Vector3(0,0,1).cross(axis).normalize(),v=axis.clone().cross(u);
   const start=bend.length;
   for(const p of [a,b]){
     const radius=p===a?r:s;
     for(let j=0;j<n;j++){
       const angle=tau*j/n;
       const nx=u.x*cos(angle)+v.x*sin(angle),ny=u.y*cos(angle)+v.y*sin(angle),nz=u.z*cos(angle)+v.z*sin(angle);
       vertex(p[0]+nx*radius,p[1]+ny*radius*ratio,p[2]+nz*radius,nx,ny/ratio,nz,colour,level*(.82+.33*random()),-1);
     }
   }
   bands(n,start,1);
 }
 // A tuft sits on a loosely packed ellipsoid. The stem and the tips
 // have different normals so the outer leaves pick up glancing light.
 function crown(x,y,z,w,h,d,colour,k,n,rows,count,ruffle=.184){
   const start=bend.length,tilt=(random()-.5)*.32;
   for(let j=0;j<=rows;j++){
     const b=PI*(j/rows-.5),width=cos(b),up=sin(b);
     for(let i=0;i<n;i++){
       const a=tau*(i+.169*random()+.126*j)/n;
       const rx=width*cos(a),rz=width*sin(a);
       const l=1+ruffle*(2*random()-1)*min(1,1.4*width);
       const light=k*(.721+.327*up)*(.817+.402*random());
       vertex(x+w*(rx*l+tilt*up),y+h*up*l,z+d*rz*l,rx/w,up/h,rz/d,colour,light,.39);
     }
   }
   bands(n,start,rows);
   for(let i=0;i<count;i++){
     const a=tau*random(),up=random()*1.79-.792,rr=sqrt(1-up*up);
     const rx=rr*cos(a),rz=rr*sin(a);
     const l=.926+random()*.212;
     const u=x+w*(rx*l+tilt*up),v=y+h*up*l,t=z+d*rz*l;
     const rad=(.051+.129*random())/(1+count*.00185);
     const nk=k*(.751+.328*up)*(.61+.872*random());
     const nY=(up+.674*(random()-.25))/h;
     const nX=(rx+.52*(random()-.5))/w,nZ=(rz+.58*(random()-.5))/d;
     for(let j=0;j<(i%3?1:2);j++){
       const t0=a+(random()-.5)*2.43,bx=cos(t0),bz=sin(t0);
       const A=bend.length,gx=(bx*.36+rx)*rad,gz=(bz*.36+rz)*rad;
       const gy=(.324+.759*random()+.28*up)*rad;
       vertex(u+bz*rad*w*.53,v,t-bx*rad*d*.53,nX,nY,nZ,colour,nk*.779,.41);
       vertex(u-bz*rad*w*.53,v-.026*h,t+bx*rad*d*.53,nX,nY,nZ,colour,nk*.774,.41);
       vertex(u+gx*w,v+gy*h,t+gz*d,nX,nY+.76/h,nZ,colour,nk*1.31,1);
       indices.push(A,A+1,A+2);
     }
   }
 }
 function geometry(){
   const g=new T.BufferGeometry();
   for(const [name,array,itemSize] of [['position',positions,3],['normal',directions,3],['dye',dyes,3],['flexibility',bend,1]]){
     g.setAttribute(name,new T.Float32BufferAttribute(array,itemSize));
   }
   g.setIndex(indices);g.computeBoundingSphere();
   return g;
 }
 return {limb,crown,geometry,vertex,indices};
}

function understory(tree,r,kind,low){
 const {crown,vertex,indices}=tree;
 const herb=kind==='lavender',brush=herb||kind==='laurel',wild=kind==='seed';
 if(brush)crown(0,.356,0,.749,.461,.73,herb?0x576140:0x425b22,.936,7,5,21);
 const length=brush?(low?33:65):(low?8:13);
 const colours=herb?[0x7e9066,0x9ea573,0x70815b]:brush?[0x73812f,0x687831,0x9caa54]:[0xa7a84d,0x8e9633,0x9ea042];
 for(let j=0;j<length;j++){
   const a=j*2.4,w=sqrt(r())*.916;
   const x=cos(a)*w,z=sin(a)*w;
   const h=(.58+.428*r())*(1-.394*w*w);
   for(let k=0;k<(brush?2:1);k++){
     const v=a+r()*1.8,s=.052+.071*r(),dx=cos(v),dz=sin(v);
     const length=.203+.27*r(),tx=x+dx*length,tz=z+dz*length;
     const col=colours[Math.floor(3*r())],tone=.519+.416*r();
     const y=brush?.184:-.195;
     const bx=x+dx*length*.35,bz=z+dz*length*.35;
     const nx=dx,ny=.327+.471*r(),nz=dz;
     let start=vertex(x,y,z,nx,.241,nz,col,tone*.38,1.68);
     vertex(bx-dz*s,h*.54,bz+dx*s,nx,ny,nz,col,tone,1.71);
     vertex(bx+dz*s,h*.54,bz-dx*s,nx,ny,nz,col,tone,1.71);
     vertex(tx,h,tz,nx,1,nz,col,1.27*tone,1.94);
     indices.push(start,start+1,start+2,start+1,start+3,start+2);
     if(k===0&&((herb&&r()>.26)||(wild&&r()>.814))){
       const flower=herb?(r()>.38?0xa487bb:0x8254a0):(r()>.21?0xffeac1:0xd4762b);
       const size=herb?.048:.059;
       start=vertex(tx,h-.035,tz,dx,.47,dz,flower,.75,1.94);
       vertex(tx-size*dz,h+.11,tz+size*dx,dx,1,dz,flower,1,1.94);
       vertex(tx+size*dz,h+.11,tz-size*dx,dx,1,dz,flower,1.15,1.94);
       vertex(tx+.029*dx,h+(herb?.296:.181),tz+.029*dz,dx,.963,dz,flower,1.38,1.94);
       indices.push(start,start+1,start+2,start+1,start+3,start+2);
     }
   }
 }
}

function parasol(tree,r,low){
 const {limb,crown}=tree;
 const palette=[0x485f21,0x667021,0x708129,0x738331,0x496521,0x485d22];
 const bark=0x83533a;
 const at=(a,s,y)=>[cos(a)*s,y,sin(a)*s];
 const base=[0,-.107,0],lower=[.012,.151,.023],elbow=[.019,.364,-.032];
 limb(base,lower,.074,.056,bark,11);limb(lower,elbow,.056,.049,bark,10);
 limb(elbow,[.04,.65,0],.05,.028,bark,9);
 const count=9+Math.floor(r()*3);
 for(let i=0;i<count;i++){
   const a=i*2.39996+.275*r(),s=.566+.267*r();
   const b=at(a-.22,.116+i*.008,.465+.018*i);
   const c=at(a+.281*r(),s*.613,.522+.202*r());
   limb([.029,.39+.014*i,-.024],b,.033,.029,bark,7,.875);
   limb(b,c,.03,.022,bark,7,.873);
   for(let j=0;j<4;j++){
     const dir=a+(j-1.5)*.171+.131*r();
     const rad=j===0?s*.424+(.14*r()):s*(.872+.24*r());
     const top=.942-.215*rad*rad+.127*(r()-.5);
     const end=at(dir,rad,top);
     const knee=at(dir+.049,rad*.784,mix(top,c[1],.411)-.046*r());
     limb(c,knee,.019,.0097,bark,5,.65);
     limb(knee,end,.0104,.004,bark,4,.619);
     const w=.161+.139*r(),h=.054+r()*.044;
     const leaf=palette[Math.floor(r()*palette.length)];
     crown(...end,w,h,w*(.74+.323*r()),leaf,.868+r()*.28,9,5,low?74:247,.227);
     const side=at(dir-.113,rad+.137,top-.085+.076*r());
     limb(knee,side,.006,.002,bark,4,.696);
     crown(...side,w*.648,h*.61,w*.653,leaf,.672+.32*r(),6,4,low?29:99,.262);
   }
 }
 crown(0,.958,0,.441,.083,.45,0x84922b,1,10,6,low?64:203);
}

function spindle(tree,r,low){
 const {limb,crown}=tree;
 limb([0,-.142,0],[.06,.611,.071],.157,.076,0x6a5035,5,.76,.134);
 crown(0,.482,0,.861,.396,.92,0x274727,.881,9,8,low?26:73);
 for(let j=0;j<17;j++){
   const a=j*2.39996,q=j/16,k=.785-.609*q*q;
   crown(k*.562*cos(a),.232+.686*q,.647*k*sin(a),k,.11+.098*r(),k,
         j%3?0x415d27:0x506635,.67+.24*r()+.167*q,5,3,low?13:31,.16);
 }
}
function oak(tree,r,kind,low){
 const {limb,crown}=tree;
 const x=kind==='olive';
 limb([.01,-.239,0],[-.077,.407,.08],.131,.059,0x63402d,6,.93);
 const colours=x?[0x79865b,0x657647,0x5c7347]:[0x596d2c,0x415824,0x657534];
 for(let j=0;j<9;j++){
   const a=2.4*j,w=.411+r()*.32,h=(x?.167:.216)+.11*r();
   const p=[cos(a)*w,.435+.236*r()+.162*j/9,sin(a)*w];
   if(j%2===0)limb([-.017,.219,.067],p,.041,.015,0x695341,4,.76);
   crown(...p,.372+r()*.316,h,.477+r()*.128,colours[j%3],.736+.41*r(),6,4,low?17:44,.263);
 }
 crown(0,x?.691:.797,0,.718,.251,.674,colours[0],1,7,4,low?21:54);
}

export function orchard(root,env,low){
 const rnd=rand(519481938),span=64;
 const sample=new Uint8Array(span**3*4);
 for(let i=0;i<sample.length;i++)sample[i]=rnd()*256;
 const map=new T.Data3DTexture(sample,span,span,span);
 map.wrapR=map.wrapS=map.wrapT=T.RepeatWrapping;
 map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
 map.needsUpdate=true;
 const shaded=env.material(leafVertex,leafFragment,{}, {tissue:{value:map}});
 const forms=new Map();
 function specimen(kind){
   if(forms.has(kind))return forms.get(kind);
   const r=rand(672919+kind.charCodeAt(1)*37+kind.charCodeAt(2)*93);
   const tree=builder(r);
   if(['lavender','laurel','grass','seed'].includes(kind))understory(tree,r,kind,low);
   else if(kind==='pine')parasol(tree,r,low);
   else if(kind==='cypress')spindle(tree,r,low);
   else if(kind==='oak'||kind==='olive')oak(tree,r,kind,low);
   else if(kind==='brush'){
     tree.crown(0,.44,0,1,.649,.985,0x526627,.913,4,3,0,.206);
   }else if(kind==='column'){
     tree.limb([0,-.211,0],[.063,.599,.076],.158,.091,0x60452c,4,.83,.134);
     tree.crown(0,.442,0,.902,.383,.974,0x34542c,.902,8,7,33,.184);
     for(let i=0;i<5;i++){
       const a=2.41*i,t=i/5;
       tree.crown((.446-t*.431)*cos(a),.347+.608*t,(.43-.51*t)*sin(a),.731-.503*t,.191,.734-.496*t,0x425e2e,.91+.171*t,5,3,5,.162);
     }
   }else if(kind==='canopy'){
     tree.limb([0,-.273,0],[.049,.64,-.054],.127,.065,0x62442d,4,.989);
     for(let j=0;j<5;j++){
       const a=j*2.4;
       tree.crown(j===0?0:.537*cos(a),j===0?.741:.483+r()*.16,j===0?0:.544*sin(a),
          .473+r()*.217,.267+r()*.096,.561,j%2?0x78873c:0x51632c,.761+r()*.346,5,3,low?5:14,.216);
     }
   }else{
     tree.limb([0,-.319,0],[.062,.61,0],.144,.08,0x745036,3,.969);
     tree.crown(0,.523,0,.976,.437,.904,0x607332,1,6,4,6,.22);
     for(let j=0;j<2;j++){
       const a=2.41*j;
       tree.crown(.599*cos(a),.46+.14*j,.643*sin(a),.606,.29,.613,0x657632,.852,4,3,0,.169);
     }
   }
   const geo=tree.geometry();forms.set(kind,geo);return geo;
 }
 const matrix=new T.Matrix4(),vec=new T.Vector3(),c=new T.Color();
 const cache=new Map();
 function plant(kind,x,y,v,w,h,angle,brightness=1,warmth=0){
   // Spatially split the high-count species for bounding/frustum tests.
   const azimuth=Math.atan2(x,v+8);
   const region=Math.floor(azimuth*(kind==='wood'||kind==='canopy'?6:4)/PI)+(y< -34?'f':'n');
   const name=kind+'_'+region;
   if(!cache.has(name))cache.set(name,{kind,items:[]});
   cache.get(name).items.push([x,y,-30-v,w,h,angle,brightness,warmth]);
 }
 function flush(){
   for(const [name,{kind,items}] of cache){
     const g=specimen(kind);
     const mesh=new T.InstancedMesh(g,shaded,items.length);
     for(let i=0;i<items.length;i++){
       const [x,y,z,w,h,a,k,t]=items[i];
       matrix.makeRotationY(a).scale(vec.set(w,h,w)).setPosition(x,y,z);
       mesh.setMatrixAt(i,matrix);
       mesh.setColorAt(i,c.setRGB(k*(1+t),k,k*(1-.69*t)));
     }
     mesh.computeBoundingBox();mesh.computeBoundingSphere();
     mesh.boundingBox.expandByScalar(.23);
     if(items.length>1){
       mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
       mesh.instanceColor.setUsage(T.DynamicDrawUsage);
     }
     mesh.name=name;mesh.renderOrder=186;root.add(mesh);
   }
   cache.clear();
 }
 return {plant,flush};
}
