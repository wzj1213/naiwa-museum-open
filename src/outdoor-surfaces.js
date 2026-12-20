// The dry face of the building has different tooling and wear from the
// polished marble inside. The sampled mineral surface is in metres.
export const limestone=courses=>`
 vec3 localN=abs((vec4(vNormal,0.)*viewMatrix).xyz);
 vec2 metres=localN.y>max(localN.x,localN.z)?place.xz:
            localN.x>localN.z?place.zy:place.xy;
 vec2 chart=metres*.427;
 vec2 grainP=vec2(place.x-.84*place.z,place.y+.19*place.z);
 vec3 grit=texture2D(specks,grainP*1.127).rgb-.5;
 float banding=texture2D(specks,grainP*.0045).r-.50;
 float streak=texture2D(specks,grainP*vec2(.082,.0056)+.003*banding).r-.5;
 vec2 offsetTile=vec2(.0);
 vec2 chamfer=vec2(0.);
 float joint=0.;
 float bed=1.;
 ${courses?`
   // Staggered courses. Derivatives are measured before the tile offsets
   // change, keeping the mortar and adjacent stone sharp at oblique angles.
   float bedY=(metres.y-.323)/.535;
   vec2 units=vec2(metres.x/1.137+floor(bedY)*.539,bedY);
   vec2 serial=floor(units);
   float stamp=fract(dot(fract(serial*vec2(.1743,.341)),vec2(3.66,7.53)));
   offsetTile=fract(serial*vec2(.513,.216)+stamp);
   vec2 inside=fract(units)-.5;
   vec2 edge=(.5-abs(inside))*vec2(1.137,.535);
   vec2 aa=.55*max(vec2(.001),fwidth(metres));
   vec2 groove=1.-smoothstep(.006-aa,.006+aa,edge-.0038*grit.y);
   vec2 cut=1.-smoothstep(.003-aa,.026+aa,edge-.006*grit.x);
   groove*=min(vec2(1.),.011/aa);
   cut*=min(vec2(1.),.028/aa);
   joint=max(groove.x,groove.y);
   chamfer=sign(inside)*cut*(.148+.051*banding);
   bed*=.95+.113*stamp-.247*joint-.072*max(cut.x,cut.y);
 ` : `
   float lip=pow(1.-localN.y,4.);
   bed*=1.+.047*streak-.046*lip;
 `}
 vec3 rock=textureGrad(albedoTile,chart+offsetTile,dFdx(chart),dFdy(chart)).rgb;
 vec3 reliefData=textureGrad(reliefTile,chart+offsetTile,dFdx(chart),dFdy(chart)).rgb;
 vec3 base=rock/vec3(.562,.377,.217);
 float n=dot(base,vec3(.32,.56,.12));
 float nearSoil=1.-smoothstep(.04,1.28+streak*.46,place.y);
 float shadowLine=exp(-abs(place.y-8.66)*2.44)+exp(-abs(place.y-6.82)*4.93);
 float damp=nearSoil*(.111+.32*streak)+shadowLine*(.117+.194*streak);
 float streaks=smoothstep(.12,.61,streak+banding*.315);
 float iron=smoothstep(.136,.536,.936-n+.08*banding);
 diffuseColor.rgb*=mix(vec3(1.),mix(vec3(n),base,.313),1.051);
 diffuseColor.rgb*=vec3(1.)-iron*vec3(.188,.224,.271);
 diffuseColor.rgb*=bed*(1.+.122*banding-.122*streaks+.095*grit.b-damp);
 vec2 tilt=(reliefData.xy-vec2(.574))*1.62+.046*grit.xy+chamfer;
 float flake=.705*(reliefData.b-.881)+.072*grit.z+.074*joint;
`;

export const paving=`
 vec2 chart=place.xz*.326+vec2(.16,.421);
 vec3 paving=texture2D(albedoTile,chart).rgb;
 vec3 reliefData=texture2D(reliefTile,chart).rgb;
 vec3 zone=texture2D(specks,place.xz*.0029).rgb-.5;
 vec3 grain=texture2D(specks,place.xz*.818).rgb-.5;
 vec3 rock=paving/vec3(.129,.095,.071);
 vec3 mineral=mix(vec3(dot(rock,vec3(.25,.66,.09))),rock,.35);
 diffuseColor.rgb*=clamp(mineral,vec3(.107),vec3(1.694))*(1.+.155*zone.r+.102*grain.g);
 vec2 q=place.xz-vec2(0.,-22.08);
 float pool=length(q);
 float damp=exp(-1.873*max(.0,pool-3.47))*(.64+.36*zone.b);
 float edge=min(29.-abs(place.x),min(30.+place.z,-12.-place.z));
 float arcade=1.-smoothstep(.0,.84,edge);
 diffuseColor.rgb*=1.-.37*damp-.235*arcade;
 // Two narrow bands of darker limestone follow the lip of the fountain.
 float aa=max(.001,fwidth(pool));
 float band=1.-smoothstep(.16-aa,.16+aa,abs(pool-3.889));
 float bead=1.-smoothstep(.021-aa,.021+aa,abs(pool-4.147));
 diffuseColor.rgb*=1.-.442*band-.56*bead;
 vec2 tilt=(reliefData.xy-vec2(.50))*.986+.023*grain.xy;
 float flake=(reliefData.b-.9)+.089*zone.r+.06*grain.g-.316*damp;
`;

// Long strips with a satin finish and raised standing seams. More
// oxidation settles below the drips and at the edges of each strip.
export const copper=`
 vec2 sheet=vMapUv;
 vec2 chart=sheet*vec2(15.,4.03);
 float row=sheet.x*64.;
 float id=floor(row);
 float stamp=fract(.139*id+.74*fract(id*.6821));
 float off=fract(row)-.5;
 float dist=(.5-abs(off))*.846;
 float aa=.423*max(.0001,fwidth(row));
 float seam=(1.-smoothstep(.006-aa,.015+aa,dist))*min(1.,.028/aa);
 float edge=(1.-smoothstep(.016-aa,.047+aa,dist))*min(1.,.06/aa);
 vec2 shift=fract(vec2(.731,.815)*id+.217*stamp);
 vec3 patina=textureGrad(albedoTile,chart+shift,dFdx(chart),dFdy(chart)).rgb;
 vec3 reliefData=textureGrad(reliefTile,chart+shift,dFdx(chart),dFdy(chart)).rgb;
 vec3 salt=texture2D(specks,sheet*vec2(2.93,.128)).rgb-.5;
 float green=1.-smoothstep(.22,.966,patina.r+.09*salt.g-.164*stamp);
 vec3 oxide=mix(vec3(.219,.249,.297),vec3(.148,.191,.221),green);
 float gradient=(.931+.163*stamp+.067*salt.b)*(1.-.523*seam-.123*edge);
 gradient*=.83+.17*smoothstep(.0,.08,sheet.y);
 diffuseColor.rgb*=oxide*gradient;
 vec2 tilt=(reliefData.xy-.5)*2.747+.013*salt.xy;
 tilt.x+=sign(off)*edge*.131;
 float flake=(reliefData.b-.336)*1.436+.087*green+.031*salt.y;
`;
