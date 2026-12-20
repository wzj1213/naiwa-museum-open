// Neutral right palm, metres from the wrist. Each finger fans out from
// its metacarpal. The same rest axes drive the offline sculpt and the
// skin weights, including the left palm after mirroring.
export const fingers=[
 // x,     y,   length, slope, base radius
 [-.054,.094,.109,-.242,.0186],
 [-.017,.100,.118,-.065,.0192],
 [ .021,.094,.106, .111,.0180],
 [ .055,.083,.087, .306,.0159]
];
export const thumb=[[-.046,.027,.014],[-.080,.050,.037],[-.101,.070,.053],[-.110,.096,.070]];
export const hinges=[.0,.436,.741];
// Relative to the sculpt. The sign grows out of the wrist, keeping
// the same narrow joint inside the bracelet as the resting hand.
export const handSize={rest:.89,sign:1.18,throat:-.012,palm:.065};
export function centre(f,t){
 const [x,y,h,s]=fingers[f];
 return [x+s*h*t,y+h*t,.003*t*t];
}
// The axis lies just on the pad side of a joint. This leaves room for
// the skin on the inside of a knuckle to compress as the hand closes.
export const pivots=[...fingers.map((_,f)=>hinges.map((t,i)=>{
 const p=centre(f,t);
 if(f>=2)p[2]+=[.0045,.0078,.004][i];
 return p;
})),[[-.046,.027,.024],thumb[1],thumb[2]]];

const smooth=(a,b,x)=>{
 const v=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return v*v*(3-2*v);
};
// Return local coordinates for the pads and interphalangeal folds as
// well as a pair of adjacent bones. The wrist anchors the whole palm.
export function weights(x,y,z){
 const thenar=-.71*x+.78*z-.44*y;
 const isThumb=thenar>.016&&x<0&&y<.125;
 let f,t,u,web=1;
 if(isThumb){
   f=4;
   t=((-.046-x)*.064+(y-.027)*.069+(z-.014)*.056)/.011993;
   u=((y-.027)*.718+(x+.046)*.681-.011*t*t)/.022;
 }else{
   const v=x/(1+4.93*Math.max(0,y-.09));
   f=v<-.0355?0:v<.002?1:v<.0385?2:3;
   const [cx,cy,h,s,r]=fingers[f];
   t=(y-cy)/h;u=(x-cx-s*h*t)/r;
   // Beside the straight middle finger, blend the shared web to the
   // palm before the ring finger swings out of the plane.
   if(f===2&&y<.11&&v<.017)web=1-(1-smooth(.091,.11,y))*(1-smooth(.002,.017,v))*(1-smooth(-.005,.009,z));
 }
 const j=t<.237?0:t<.606?1:2;
 const pivot=isThumb?[.088,.439,.748][j]:hinges[j];
 const span=j===0?(isThumb?.245:.216):.148;
 // Linear centre, rounded ends. A steep gradient here would invert
 // the triangle winding at the inside of the proximal joint.
 const f0=Math.max(0,Math.min(1,.5+(t-pivot)/(2*span)));
 const w=f0+.18*f0*(1-f0)*(2*f0-1);
 if(isThumb){
   const q=(j+w)*smooth(.016,.073,thenar)*smooth(-.031,.014,y)*smooth(0,.024,-x);
   const seg=Math.min(2,Math.floor(q));
   return {finger:f,j:seg,w:q-seg,u,t};
 }
 return {finger:f,j,w:w*web,u,t};
}
