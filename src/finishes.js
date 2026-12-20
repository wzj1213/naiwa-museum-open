import * as T from 'three';
import {limestone,paving,copper} from './outdoor-surfaces.js';

// One tile of linear noise for the mineral grains, leather and brushed metal.
// Unlike screen noise this stays attached to the surface as the visitor moves.
let grain;
export function minerals(){
 if(grain)return grain;
 const n=256, data=new Uint8Array(n*n*4);
 let seed=2582481;
 for(let i=0;i<data.length;i++){
   seed=(Math.imul(1664525,seed)+1013904223)>>>0;
   data[i]=seed>>>24;
 }
 grain=new T.DataTexture(data,n,n);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;
 grain.generateMipmaps=true;grain.minFilter=T.LinearMipmapLinearFilter;
 grain.magFilter=T.LinearFilter;grain.anisotropy=2;
 grain.needsUpdate=true;
 return grain;
}
// Tiling is specified in metres. The two channels of the sampled normal
// are transferred into view space with the derivatives of the actual UV
// chart. This works on mirrored jambs and on each mitred frame section.
const surfaceGLSL=`
uniform sampler2D specks, albedoTile, reliefTile;
vec3 tangentSlope(vec3 n, vec3 p, vec2 uvChart, vec2 slope){
 vec3 q0=dFdx(p),q1=dFdy(p);
 vec2 st0=dFdx(uvChart),st1=dFdy(uvChart);
 vec3 a=cross(q1,n),b=cross(n,q0);
 vec3 t=a*st0.x+b*st1.x;
 vec3 s=a*st0.y+b*st1.y;
 float scale=inversesqrt(max(1.e-18,max(dot(t,t),dot(s,s))));
 return (t*slope.x+s*slope.y)*scale;
}
`;
const block=wall=>`
 // Keep the grain at the same scale on each part, including the arch spandrels.
 ${wall?`vec3 planeN=abs((vec4(vNormal,0.)*viewMatrix).xyz);
 vec2 metres=vec2(planeN.x>planeN.z?place.z:place.x,place.y);
 vec2 scaleBlock=vec2(3.25,1.652);
 vec2 coords=(metres-vec2(1.0,.318))/scaleBlock;`:
 `vec2 metres=place.xz;
 vec2 scaleBlock=vec2(2.28,1.60);
 vec2 coords=(metres+vec2(.94,2.49))/scaleBlock;`}
 vec2 blockId=floor(coords);
 float tintId=fract(dot(blockId,vec2(.739861,.476031)));
 vec2 key=fract(blockId*vec2(.4317,.781)+tintId*.45);
 vec2 panelUv=metres*${wall?'.364':'.308'};
 vec2 slab=fract(coords);
 vec2 edge=min(slab,1.-slab)*scaleBlock;
 vec2 sizePx=max(vec2(.0003),fwidth(metres));
 vec2 penumbra=.55*sizePx;
 vec2 groove=1.-smoothstep(vec2(.0021)-penumbra,vec2(.0021)+penumbra,edge);
 groove*=min(vec2(1.),.009/sizePx);
 float seam=max(groove.x,groove.y);
 vec2 lip=1.-smoothstep(vec2(.001),vec2(.009)+penumbra,edge);
 lip*=min(vec2(1.),.015/sizePx);
 vec2 chart=panelUv;
 vec3 tile=textureGrad(albedoTile,panelUv+key,dFdx(panelUv),dFdy(panelUv)).rgb;
 vec3 reliefData=textureGrad(reliefTile,panelUv+key,dFdx(panelUv),dFdy(panelUv)).rgb;
 vec3 speckle=texture2D(specks,metres*1.28).rgb-.5;
 ${wall?`
 // Travertine is cut along the bedding plane. Leave the stone pale enough
 // that the wall bays can keep their individual warm and cool tints.
 vec3 calcite=tile/vec3(.74,.598,.413);
 float veins=dot(calcite,vec3(.29,.55,.16));
 diffuseColor.rgb*=max(vec3(.55),vec3(1.)+.523*(calcite-1.)+.079*(veins-1.));
 float under=.122*exp(-4.1*abs(place.y-.27))+.146*exp(-3.2*abs(place.y-8.56));
 diffuseColor.rgb*=1.-under;
 vec2 tilt=(reliefData.xy-vec2(.502,.498))*4.75+speckle.xy*.047;
 float flake=(reliefData.b-.035)*2.95+.081*speckle.z+.14*seam;
 `:`
 vec3 cutStone=tile/vec3(.835,.871,.889);
 diffuseColor.rgb*=mix(vec3(1.),cutStone,1.138);
 // Thin strips of contrasting stone and bronze, flush with the tiles.
 vec2 chamber=abs(mod(place.xz-vec2(0.,30.),24.)-12.);
 float border=max(chamber.x,chamber.y);
 float px=max(fwidth(border),.001);
 if(place.z>30.&&border>9.25&&border<10.39){
   float outside=1.-smoothstep(.072-px*.5,.072+px*.5,abs(border-9.89));
   float pin=(1.-smoothstep(.013-px*.5,.013+px*.5,abs(border-9.65)))*min(1.,.03/px);
   vec3 tracery=mix(vec3(.66,.581,.493),vec3(.484,.583,.621),step(24.,place.x));
   diffuseColor.rgb*=mix(vec3(1.),tracery,outside);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.736,.485,.238),pin);
 }
 vec2 tilt=(reliefData.xy-vec2(.502,.498))*.78+speckle.xy*.018;
 float flake=(reliefData.b-.231)*.57+.043*speckle.z+.18*seam;
 `}
 diffuseColor.rgb*=1.+(tintId-.5)*.052+.08*speckle.z-seam*${wall?'.301':'.489'}+dot(lip,vec2(.067));
 tilt+=sign(slab-.5)*lip*${wall?'.108':'.154'};
`;
const frame=`
 vec2 chart=vMapUv;
 vec3 tree=texture2D(albedoTile,chart).rgb;
 vec3 reliefData=texture2D(reliefTile,chart).rgb;
 vec3 grain=texture2D(specks,chart*vec2(.312,3.4)).rgb-.5;
 vec3 stain=pow(max(tree,vec3(.001)),vec3(1.61,1.68,1.64))*vec3(.722,.539,.388);
 diffuseColor.rgb*=stain*(1.+grain.g*.1);
 float flake=(reliefData.b-.706)*1.8+.098*grain.r;
 vec2 tilt=(reliefData.xy-vec2(.494))*5.4+.018*grain.xy;
`;
const brass=`
 vec2 chart=vec2(place.x-.59*place.z,place.y+.5*place.z)*2.43;
 vec3 patina=texture2D(albedoTile,chart).rgb;
 vec3 reliefData=texture2D(reliefTile,chart).rgb;
 vec3 grain=texture2D(specks,chart*vec2(.14,.85)).rgb-.5;
 diffuseColor.rgb*=mix(vec3(1.),patina/vec3(.943,.738,.32),.894)*(1.+.055*grain.x);
 float flake=.827*(reliefData.b-.282)+.107*grain.y;
 vec2 tilt=(reliefData.xy-vec2(.502,.498))*7.26+.04*grain.xy;
`;
const seat=`
 vec2 chart=vec2(place.x+.72*place.y,place.z-.84*place.y)*1.73;
 vec3 hide=texture2D(albedoTile,chart).rgb;
 vec3 reliefData=texture2D(reliefTile,chart).rgb;
 diffuseColor.rgb*=.41+.59*min(vec3(2.),hide/vec3(.084,.028,.006));
 float flake=.47*(reliefData.b-.663);
 vec2 tilt=(reliefData.xy-vec2(.494,.49))*.82;
 // A pressed seam with a waxed linen saddle stitch. Filter the thread
 // and the stitch spacing separately to avoid crawling at a distance.
 vec2 margin=(1.-abs(vMapUv))*vec2(1.49,.3825);
 float across=min(margin.x,margin.y)-.089;
 float threadS=max(margin.x,margin.y)*73.;
 float aa=max(.0002,fwidth(across));
 float threadK=(1.-smoothstep(.00036,.00115+aa,abs(across)))*min(1.,.0035/aa);
 float inset=(1.-smoothstep(.0014,.0058+aa,abs(across)))*min(1.,.008/aa);
 float phaseK=1.-smoothstep(.19,.835,fwidth(threadS));
 float needle=mix(.66,smoothstep(-.78,-.19,sin(threadS*6.283185)),phaseK);
 float thread=needle*threadK*smoothstep(.522,.562,place.y);
 diffuseColor.rgb*=1.-.42*inset;
 diffuseColor.rgb+=vec3(.253,.098,.034)*thread;
 flake+=.06*thread;

`;
const lumber=`
 vec2 chart=vec2(place.x+.976*place.z,place.y+.085*place.x-.14*place.z)*vec2(.778,1.753);
 vec3 grain=texture2D(albedoTile,chart).rgb;
 vec3 reliefData=texture2D(reliefTile,chart).rgb;
 diffuseColor.rgb*=pow(grain/vec3(.34,.201,.119),vec3(1.55));
 float flake=(reliefData.b-.557)*1.274;
 vec2 tilt=(reliefData.xy-vec2(.498,.494))*4.12;
`;
const stucco=`
 vec2 chart=vec2(place.x+.41*place.y,place.z-.51*place.y)*.463;
 vec3 plaster=texture2D(albedoTile,chart).rgb;
 vec3 reliefData=texture2D(reliefTile,chart).rgb;
 diffuseColor.rgb*=mix(vec3(1.),plaster/vec3(.27,.243,.196),.41);
 float flake=1.129*(reliefData.b-.906);
 vec2 tilt=(reliefData.xy-vec2(.506,.506))*1.13;
`;
const stone=figure=>`
 // Three corresponding projections keep seams off the face, hands,
 // wing feathers and the stone returns above each opening.
 vec3 d=abs(normalize((vec4(vNormal,0.)*viewMatrix).xyz));
 vec3 w=pow(d,vec3(3.3));w/=max(.0001,w.x+w.y+w.z);
 vec3 rockP=place*${figure?'.48':'.364'};
 vec2 a=rockP.zy,b=rockP.xz,c=rockP.xy;
 vec3 marble=w.x*texture2D(albedoTile,a).rgb+w.y*texture2D(albedoTile,b).rgb+w.z*texture2D(albedoTile,c).rgb;
 vec3 reliefX=texture2D(reliefTile,a).rgb,reliefY=texture2D(reliefTile,b).rgb,reliefZ=texture2D(reliefTile,c).rgb;
 vec3 fleck=texture2D(specks,place.xy*1.564+place.z*vec2(-.78,.54)).rgb-.5;
 vec3 roughnessLayer=vec3(reliefX.b,reliefY.b,reliefZ.b);
 vec2 nX=reliefX.rg-vec2(.502,.498),nY=reliefY.rg-vec2(.502,.498),nZ=reliefZ.rg-vec2(.502,.498);
 vec3 slope=w.x*vec3(0.,nX.y,nX.x)+w.y*vec3(nY.x,0.,nY.y)+w.z*vec3(nZ,0.);
 vec3 deltaN=${figure?'1.09':'1.69'}*slope+.031*fleck;
 vec3 vein=texture2D(map,place.xy*.311+place.z*vec2(-.182,.254)).rgb;
 float seam=smoothstep(.01,.343,.995-vein.g);
 vec3 ivory=marble/vec3(.746,.724,.682);
 float flake=.678*(dot(roughnessLayer,w)-.173)+.119*fleck.g+.044*seam;
 ${figure?`
 diffuseColor.rgb*=mix(vec3(1.045,1.039,1.027),ivory*1.032,.756)*mix(vec3(1.),vec3(.765,.588,.406),seam);
 diffuseColor.rgb*=1.+.099*fleck.b;
 `:`
 diffuseColor.rgb*=mix(vec3(1.),ivory,.78)*mix(vec3(1.),vein,.663);
 diffuseColor.rgb*=1.+.11*fleck.b;
 `}
`;
const bark=`
 vec2 m=vec2(place.x-.86*place.z,place.y);
 vec3 bend=texture2D(specks,m*vec2(.038,.015)).rgb-.5;
 vec3 fibre=texture2D(specks,m*vec2(.375,.065)+.008*bend.xy).rgb-.5;
 vec3 stria=texture2D(specks,m*vec2(1.78,.412)+.013*fibre.xy).rgb-.5;
 diffuseColor.rgb*=(1.+.86*stria.y+.81*fibre.x+.58*bend.g);
 float flake=.205*stria.z+.10*fibre.x;
 vec3 deltaN=.48*stria+.28*fibre;
`;
const finishes={courses:limestone(true),dressed:limestone(false),paving,copper,trim:stone(false),sculpture:stone(true),brass,seat,lumber,bark,frame,stucco,wall:block(true),floor:block(false)};
const tiles={courses:'ashlar',dressed:'ashlar',paving:'terrace',copper:'copper',trim:'statuario',sculpture:'statuario',brass:'gild',seat:'hide',lumber:'sawn',frame:'walnut',stucco:'plaster',wall:'travertine',floor:'pavestone'};
export function textureSurface(s,finish,maps){
 if(!finish)return;
 s.uniforms.specks={value:minerals()};
 const tile=tiles[finish];
 if(tile){
    s.uniforms.albedoTile={value:maps[tile]};
    s.uniforms.reliefTile={value:maps[tile+'Surface']};
 }
 const projected=finish==='sculpture'||finish==='trim'||finish==='bark';
 s.fragmentShader=surfaceGLSL+s.fragmentShader
   .replace('#include <map_fragment>',finishes[finish])
   .replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     ${finish==='copper'?'metalnessFactor*=1.-.263*green;':''}
     roughnessFactor=clamp(roughnessFactor+flake,.114,.985);
     normal=normalize(normal+${projected?'mat3(viewMatrix)*deltaN':'tangentSlope(normal,-vViewPosition,chart,tilt)'});
   `);
}
