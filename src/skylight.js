// Horizontal displacement of a sun ray per metre of height. The reprojected
// disc peaks at 43.02° elevation, centred on the NW clerestory.
export const slope=.7577;
export const skyDirection=`
 const vec2 lightSlope=vec2(${slope});
 const vec3 sunlight=normalize(vec3(-${slope},1.,-${slope}));
`;

// Linear sky energy is shared by direct views, reflective glass, the gilt
// fountain and its water. Only the sky has infinite depth. The hills,
// buildings, plants and courtyard are separate pieces of geometry.
export const skyLight=`
 uniform sampler2D firmament;
 vec3 skyRadiance(vec3 ray,float lod,float t){
   float solar=length(ray-sunlight);
   // Shear the upper cloud layer gently, keeping the sun fixed in the sky.
   vec2 wind=vec2(.039*sin(t*.013),.024*sin(t*.017));
   vec3 r=normalize(ray+vec3(wind.x,0.,wind.y)*smoothstep(.03,.65,solar)*max(0.,ray.y));
   float u=.60022+(atan(r.x,r.z)+2.35619449)*.159154943-.121*smoothstep(.211,1.52,solar);
   float v=asin(clamp(r.y,0.,1.))*.636619772;
   vec3 x=textureLod(firmament,vec2(u,v),lod).rgb;
   vec3 light=1.34*x/max(vec3(.058),1.-x);
   // Keep the steep blue atmospheric gradient under the transparent
   // cirrus but let the brighter clouds pick up neutral sunlight.
   vec3 high=light*mix(vec3(2.19,2.39,3.27),vec3(1.86,1.81,1.794),smoothstep(.19,.72,light.g));
   // Separate the blue sky from broad, nearly neutral ice haze. Preserve
   // the curls and the high-contrast silver lining of the cloud.
   float height=max(.0,ray.y);
   float side=smoothstep(.21,1.09,solar);
   vec3 clear=mix(vec3(.197,.409,.889),vec3(.091,.246,.568),smoothstep(.29,.872,height));
   float vapor=smoothstep(.569,1.409,light.g)+.105;
   high=mix(high,clear+max(vec3(0.),high-clear)*min(1.,vapor+smoothstep(.06,.42,light.g-.091)*.086),.964*side);
   if(lod<1.53){
     vec3 avg=textureLod(firmament,vec2(u,v),4.32).rgb;
     vec3 soft=1.34*avg/max(vec3(.058),1.-avg);
     vec3 cirrus=clamp(light-soft,vec3(-.021),vec3(.076));
     high+=cirrus*vec3(1.05,1.03,.974)*side*(1.-smoothstep(.57,1.53,lod));
   }
   // Preserve tonal detail in the backlit veil near the solar disc.
   float limit=1.+1.2*side;
   high/=vec3(1.)+max(vec3(0.),high-limit)*(.323-.194*side);
   return high+vec3(1.26,.983,.68)*(.46*exp(-solar*5.)+2.7*exp(-solar*48.));
 }
`;
