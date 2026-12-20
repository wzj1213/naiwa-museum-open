// One linear HDR probe per light state, stored in a shared atlas.
// The axis-aligned box corrects parallax against the arcades, plaza and
// sky. Local normals scatter this lookup over different mip levels.
export const courtLight=`
 uniform sampler2D court;
 vec3 courtView(vec3 p,vec3 direction,float blur,float night){
   vec3 delta=p-vec3(0.,3.629,-22.08);
   vec3 side=mix(vec3(-18.3,-3.186,-6.65),vec3(18.3,14.,7.58),step(vec3(0.),direction));
   vec3 t=(side-delta)/mix(min(vec3(-.0001),direction),max(vec3(.0001),direction),step(vec3(0.),direction));
   float reach=clamp(min(t.x,min(t.y,t.z)),.01,24.);
   vec3 r=normalize(direction*reach+delta);
   float u=atan(r.x,r.z)*.159154943+.5;
   float v=clamp(asin(r.y)*.159154943,-.21,.21);
   vec3 day=textureLod(court,vec2(u,.75+v),blur).rgb;
   vec3 dusk=textureLod(court,vec2(u,.25+v),blur).rgb;
   return .662*mix(day/max(vec3(.04),1.-day),dusk/max(vec3(.04),1.-dusk),night);
 }
`;
export const metalReflection=statue=>`
 vec3 reflection=reflect(-V,N);
 float level=clamp(roughnessFactor*10.1-.177,1.,5.132);
 vec3 reflected=courtView(place,reflection,level,night);
 ${statue?`
   // The brushed casting carries a broad reflection of the loggia.
   // The finer polished armillary rings retain sharper reflected edges.
   vec3 broad=courtView(place,reflection,level+2.63,night);
   reflected=mix(reflected,broad,.825);
   vec3 tint=vec3(dot(reflected,vec3(.268,.604,.128)));
   reflected=mix(reflected,tint,.712-.373*night);
 `:''}
 float grazing=pow(1.-clamp(dot(V,N),0.,1.),4.);
 vec3 f0=mix(.897*diffuseColor.rgb,vec3(1.),grazing*.583);
 vec3 daylight=vec3(1.187,1.086,.957);
 vec3 glaze=f0*reflected*mix(daylight,vec3(1.63,1.51,1.27),night);
 vec3 glint=reflectedLight.directSpecular;
 vec3 dull=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
 float down=1.-smoothstep(-.73,.06,reflection.y);
 float underside=smoothstep(-.876,.389,N.y);
 float low=smoothstep(.62,2.8,place.y);
 // Water bounce, sky and window reflections are in the captured probe.
 // The bright solar disc and pin lights are evaluated at the true normal.
 vec3 key=glint/(1.+glint*.145);
 vec3 leaf=glaze*(1.021-.408*down)*(.665+.343*underside);
 leaf+=dull*.984+key*.657+totalEmissiveRadiance;
 leaf+=diffuseColor.rgb*(.038+.037*underside)*(1.-.82*night);
 vec3 lantern=normalize(vec3(0.,3.63,-23.68)-place);
 float rim=pow(clamp(dot(reflection,lantern)*.67+.33,.0,1.),8.);
 leaf+=vec3(1.52,.792,.263)*night*(.316*rim+.164*grazing+.027*low);
 ${statue?`
   float facing=clamp(dot(N,sunlight),.0,1.);
   float rimSun=clamp(dot(normalize(sunlight+V),N),0.,1.);
   float polish=mix(1340.,95.,smoothstep(.152,.51,roughnessFactor));
   float centre=pow(rimSun,polish);
   vec3 glimmer=glint/(1.+glint*.064);
   vec3 hot=glimmer*(.704+2.063*centre);
   vec3 gold=diffuseColor.rgb;
   vec3 satin=mix(1.,.791,down)*glaze*(.323+.038*underside);
   satin+=.554*dull+gold*(.038+.019*underside+.048*facing);
   // One sharp lobe within a broad, softly roughened band.
   satin+=hot+vec3(1.034,.884,.63)*pow(rimSun,71.)*.274*facing;
   satin+=gold*vec3(1.,.781,.45)*.115*exp(-11.*abs(reflection.y+.325))*(1.-underside);
   // Unoccluded sky fraction on the sealed bronze shell. Darken
   // only the sheltered pockets between the digits, limbs and torso.
   float visibility=clamp(vMapUv.x,0.,1.);
   // Diffuse reflected daylight from the south gallery opens up the
   // unlit face when looking across the fountain into the sun.
   satin+=gold*vec3(1.,.926,.879)*.131*max(0.,N.z)*(1.-facing);
   leaf=mix(satin,leaf,night)*(.185+.815*visibility);
 `:''}
 outgoingLight=leaf;
 #include <opaque_fragment>
`;
