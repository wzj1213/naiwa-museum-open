import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import finishes from './finishes.json' with {type:'json'};
import {asset,canvas,discardTile,readImage} from './base.js';
export const PI=Math.PI, TAU=2*PI, V=(x,y,z)=>new T.Vector3(x,y,z);
export const materials={}, maps={};
const repeated=new Map();
export function replaceMap(key,img){
 const tex=maps[key];
 // The border sections share an image but use independent UV repeats.
 const group=[tex,...(repeated.get(key)||[])];
 for(const q of group)q.dispose();
 tex.image=img;
 for(const q of group)q.needsUpdate=true;
}
const geometries=new Map();
export function geo(id,make){ if(!geometries.has(id))geometries.set(id,make());return geometries.get(id); }
export function node(p,x=0,y=0,z=0,turn=0){
 const obj=new T.Group();obj.position.set(x,y,z);obj.rotation.y=turn;p.add(obj);return obj;
}
export function mesh(p,g,m,x=0,y=0,z=0){
 const obj=new T.Mesh(g,m);
 obj.position.set(x,y,z);
 obj.receiveShadow=!m.isMeshBasicMaterial&&m.userData.receive!==false;
 obj.castShadow=!!m.userData.cast;
 p.add(obj);
 return obj;
}
export function box(p,m,x,y,z,w,h,d){
 const o=mesh(p,geo('cube',()=>new T.BoxGeometry()),m,x,y,z);o.scale.set(w,h,d);return o;
}
export function plane(p,m,x,y,z,w,h){
 const o=mesh(p,geo('quad',()=>new T.PlaneGeometry()),m,x,y,z);o.scale.set(w,h,1);return o;
}
export function circle(p,m,x,y,z,r,n=72){
 const o=mesh(p,geo('disc'+n,()=>new T.CircleGeometry(1,n)),m,x,y,z);o.scale.set(r,r,1);return o;
}
export function ball(p,m,x,y,z,w,h=w,d=w,n=16) {
 const o=mesh(p,geo('ball'+n,()=>new T.SphereGeometry(1,n,Math.max(6,n/2))),m,x,y,z);o.scale.set(w,h,d);return o;
}
export function cyl(p,m,x,y,z,top,bottom,h,n=32,open=false){
 const r=Math.max(top,bottom);
 const o=mesh(p,geo('cyl'+[top/r,bottom/r,n,open],()=>new T.CylinderGeometry(top/r,bottom/r,1,n,1,open)),m,x,y,z);
 o.scale.set(r,h,r);return o;
}
export function ring(p,m,x,y,z,r,t,arc=TAU,n=48){
 const o=mesh(p,geo('torus'+[r,t,arc,n],()=>new T.TorusGeometry(r,t,6,n,arc)),m,x,y,z);return o;
}
export function line(p,m,start,end,r,n=8,r2=r){
 const v=end.clone().sub(start), mid=start.clone().lerp(end,.5);
 const o=cyl(p,m,mid.x,mid.y,mid.z,r2,r,v.length(),n);
 o.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());return o;
}
export function sweep(p,m,pts,r,n=20,sides=8){
 const path=new T.CatmullRomCurve3(pts.map(a=>Array.isArray(a)?V(...a):a));
 return mesh(p,new T.TubeGeometry(path,n,r,sides,false),m);
}
// Mesh for a two-parameter surface. The callback also provides its baked contact shading.
export function patch(nx,ny,fn,flip=false){
 const pos=[],uv=[],colors=[],idx=[];
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   const u=i/nx,v=j/ny;
   const [x,y,z,c=1,s=u,t=v]=fn(u,v);
   pos.push(x,y,z);uv.push(s,t);colors.push(c,c,c);
   if(i<nx&&j<ny){
     const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;
     if(flip)idx.push(a,c,b,b,c,d);else idx.push(a,b,c,b,d,c);
   }
 }
 const g=new T.BufferGeometry();
 for(const [name,x,n] of [['position',pos,3],['uv',uv,2],['color',colors,3]])g.setAttribute(name,new T.Float32BufferAttribute(x,n));
 g.setIndex(idx);g.computeVertexNormals();return g;
}
export function paintTex(canvas,repeat=false){
 const tex=new T.CanvasTexture(canvas);
 tex.colorSpace=T.SRGBColorSpace;
 if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.anisotropy=4;return tex;
}
export function plain(color,opts={}){
 return new T.MeshBasicMaterial({color,toneMapped:false,...opts});
}
export function std(color,roughness=.65,metalness=0,opts={}){
 return new T.MeshStandardMaterial({color,roughness,metalness,...opts});
}
export function repeat(name,x,y=1){
 const tex=maps[name].clone();
 if(!repeated.has(name))repeated.set(name,[]);
 repeated.get(name).push(tex);tex.repeat.set(x,y);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.needsUpdate=true;return tex;
}
function gradientMaterial(stops,color){
 const c=canvas(128,128),ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
 for(const [v,a] of stops)g.addColorStop(v,'rgba(255,255,255,'+a+')');
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
 return plain(color,{map:paintTex(c),transparent:true,depthWrite:false,side:T.DoubleSide});
}
export function shadow(p,x,y,z,w,d,material=materials.occlusion){
 const o=plane(p,material,x,y,z,w,d);o.rotation.x=-PI/2;o.renderOrder=1;return o;
}
export async function loadMaterials(ids,small=false,packs){
 const surfaces=Object.keys(finishes).flatMap(k=>[k,k+'Surface']);
 await Promise.all(['zenith','court','fresco','canticle','rose','ivory','strip',...surfaces,...ids].map(async name=>{
  await packs?.get(name);
  let src;
  for(let i=0;i<3;i++){
    const url=asset(name,true);
    try{src=await readImage(url);break}
    catch(error){
      if(i===2)throw error;
      if(url.startsWith('blob:')||i===1)discardTile(name,url);
      if(url.startsWith('blob:'))continue;
      await new Promise(done=>setTimeout(done,480+i*820+Math.random()*510));
    }
  }
  // The walking scene never needs a full-resolution archive scan. Only
  // resample GPU textures here. The loupe opens the original local artwork.
  const map=new T.Texture(src);
  map.needsUpdate=true;
  map.userData.originalSize=Math.max(src.width,src.height);
  const isData=name.endsWith('Surface')||name==='court';
  const limit=surfaces.includes(name)?(small?640:1024):ids.includes(name)?(small?1080:2048):small?1254:2600;
  const ratio=limit/Math.max(src.width,src.height);
  if(ratio<.993){
    const tile=canvas(Math.round(src.width*ratio),Math.round(src.height*ratio));
    const ctx=tile.getContext('2d',{alpha:false});ctx.imageSmoothingQuality='high';
    ctx.drawImage(src,0,0,tile.width,tile.height);
    map.image=tile;
  }
  map.anisotropy=isData?2:4;map.colorSpace=isData?T.NoColorSpace:T.SRGBColorSpace;
  if(surfaces.includes(name)||name==='ivory'||name==='fresco'||name==='strip'){map.wrapS=map.wrapT=T.RepeatWrapping}
  if(name==='zenith'||name==='court')map.wrapS=T.RepeatWrapping;
  maps[name]=map;
 }));
 const marble=maps.ivory;
 Object.assign(materials,{
   frame:new T.MeshPhysicalMaterial({color:0xffffff,map:maps.walnut,vertexColors:true,roughness:.306,metalness:.016,clearcoat:.43,clearcoatRoughness:.22}),
   stucco:std(0xfffaf2,.794,0,{map:maps.plaster,vertexColors:true,side:T.DoubleSide}),
   courses:std(0xf2deca,.763),
   sandstone:std(0xf1e2cd,.72),
   soffit:std(0xc3ac8b,.74),
   dressed:std(0xf4e6d4,.706,0,{vertexColors:true,side:T.DoubleSide}),
   copper:std(0xffffff,.412,.694,{map:maps.copper,side:T.DoubleSide}),
   roofRib:std(0x585a5d,.393,.633),
   paving:std(0xbeb19e,.78,0),
   wall:std(0xfff9ef,.575,0,{map:maps.travertine}),
   warm:std(0xfff2df,.74,0,{map:marble}),
   bronze:std(0x6f5439,.33,.77),
   white:std(0xfffaf1,.49,0,{map:marble}),
   stone:std(0xfff1dc,.54,0,{map:marble}),
   model:std(0xfffbf5,.276,.011,{map:marble,vertexColors:true,side:T.DoubleSide}),
   quill:std(0xfff8ef,.338,.01,{map:marble,vertexColors:true,side:T.DoubleSide}),
   silk:std(0xfff2e0,.342,.01,{map:marble,vertexColors:true,side:T.DoubleSide}),
   ledge:std(0xf1dfc7,.55,.01,{map:marble}),
   shell:std(0xfff8ed,.53,.01,{map:marble,vertexColors:true,side:T.DoubleSide}),
   sun:std(0xfff2d4,.44,0,{map:marble}),
   gold:std(0xf1c47f,.265,.76),
   yellow:std(0xffc757,.26,.58,{emissive:0x7f4003,emissiveIntensity:.25}),
   brass:std(0xc0883e,.39,.67),
   dark:std(0x795529,.52,.38),
   marbleRose:std(0xfff6e7,.41,.14,{map:maps.strip,bumpMap:maps.strip,bumpScale:.033,emissive:0xffeed6,emissiveMap:maps.strip,emissiveIntensity:.125}),
   lapis:std(0x18405a,.298,.31,{map:maps.ivory}),
   blue:std(0xd7e2e3,.68,.02,{map:marble}),
   rose:std(0xead9ce,.6,.02,{map:marble}),
   mural:std(0xffffff,.82,0,{map:maps.fresco,side:T.DoubleSide,emissiveMap:maps.fresco,emissive:0xfff9eb,emissiveIntensity:.28}),
   glass:plain(0xffffff,{map:maps.rose,side:T.DoubleSide}),
   candle:plain(0xfffced),
   lampGlass:std(0xaaa185,.283,.46,{emissive:0xffad4c,emissiveIntensity:.11,side:T.DoubleSide}),
   lampGlow:gradientMaterial([[0,.875],[.31,.28],[1,0]],0xffca7d),
   wood:std(0x573622,.406,.04),
   velvet:std(0x966042,.53,0,{map:maps.hide}),
   occlusion:gradientMaterial([[0,.60],[.36,.41],[.68,.12],[1,0]],0x554b40),
   contact:gradientMaterial([[0,.72],[.6,.52],[.92,.1],[1,0]],0x433e36),
   shine:gradientMaterial([[0,.95],[.15,.5],[.35,.16],[1,0]],0xffd87c),
   light:gradientMaterial([[0,.51],[.41,.34],[.8,.04],[1,0]],0xfff1c2),
 });
 const types={courses:['courses'],dressed:['sandstone','soffit','dressed'],copper:['copper'],paving:['paving'],frame:['frame'],stucco:['stucco'],sculpture:['model','quill','silk','sun'],trim:['white','stone','ledge','shell'],wall:['wall','warm','rose','blue'],brass:['gold','brass','bronze','dark'],seat:['velvet'],lumber:['wood']};
 for(const [finish,list] of Object.entries(types))for(const key of list)materials[key].userData.finish=finish;
 for(const m of ['courses','sandstone','soffit','dressed','copper','roofRib','paving']){
   const mat=materials[m];
   mat.userData.exterior=true;
   mat.userData.cast=m!=='paving';
 }
 for(const m of ['model','quill','silk','sun','gold','wood','velvet'])materials[m].userData.cast=true;
 for(const m of ['shine','light','lampGlow']) materials[m].blending=T.AdditiveBlending;
}
// Batch the stationary masonry once. Keep the batches spatially small enough for frustum culling.
export async function bake(scene,root,onProgress){
 root.updateWorldMatrix(true,true);
 const buckets=new Map();
 root.traverse(obj=>{
   if(!obj.isMesh)return;
   const m=obj.material,e=obj.matrixWorld.elements,x=e[12],z=e[14];
   // Nearby flower centres are measured in millimetres. Keep their
   // batches local, so a planter across the court can sleep independently.
   const zone=m.transparent?'t':m.userData.pollen?
     Math.floor(x/5+.5)+'/'+Math.floor(z/5+.5):Math.floor((x+10)/20)+'/'+Math.floor((z+9)/18);
   const key=zone+':'+m.id+':'+obj.castShadow+':'+obj.receiveShadow+':'+obj.renderOrder;
   if(!buckets.has(key))buckets.set(key,[]);
   buckets.get(key).push(obj);
 });
 let slice=performance.now(),index=0;
 for(const objs of buckets.values()){
  if(onProgress&&performance.now()-slice>32){
    await onProgress(index/buckets.size);
    slice=performance.now();
  }
  index++;
  const first=objs[0],byShape=new Map();
  for(const m of objs){const g=m.geometry;if(!byShape.has(g))byShape.set(g,[]);byShape.get(g).push(m)}
  function add(o){
    o.receiveShadow=first.receiveShadow;o.castShadow=first.castShadow;o.renderOrder=first.renderOrder;
    o.matrixAutoUpdate=false;scene.add(o);return o;
  }
  const members=[];
  for(const [g,set] of byShape){
   if(set.length>=5 || g.userData.distant || (g.attributes.position.count>750&&set.length>=2)){
    const im=new T.InstancedMesh(g,first.material,set.length);
    // Only fixed architectural batches can be compacted after the sun
    // shadow pass. Sculptures are also cloned for the independent viewer.
    if(scene.isScene&&!first.material.userData.pollen&&set.length<1024&&
      set.length*(g.index?.count??g.attributes.position.count)>=12000){
      im.userData.cullInstances=true;
      im.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    set.forEach((m,i)=>im.setMatrixAt(i,m.matrixWorld));im.computeBoundingSphere();add(im);
   }else members.push(...set);
  }
  if(members.length===1){
    const m=members[0],o=new T.Mesh(m.geometry,m.material);
    o.matrix.copy(m.matrixWorld);add(o);
  }else if(members.length){
    const pieces=members.map(m=>{
      const g=m.geometry.clone();g.applyMatrix4(m.matrixWorld);
      if(!first.material.vertexColors)g.deleteAttribute('color');
      if(!g.attributes.normal)g.computeVertexNormals();
      if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
      return g;
    });
    const buffer=mergeGeometries(pieces,false);
    if(buffer)add(new T.Mesh(buffer,first.material));
    else throw Error('Could not batch masonry');
    for(const g of pieces)g.dispose();
  }
 }
 root.clear();
}
