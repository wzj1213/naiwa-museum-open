import * as T from 'three';
import {laughBeat} from './gestures.js';
import {pivots,fingers} from './fingers.js';
import {HIP,CHEST,HEAD,HALO,CAPE,limb,JOINTS,DIGITS,laughGeometry} from './visitor-geometry.js';
const {sin,cos,abs}=Math;
const step=T.MathUtils.smoothstep;
const lerp=T.MathUtils.lerp;
const knuckles=fingers.map(([,,,s])=>new T.Vector3(1,-s,0).normalize());
const spread=[-.201,-.054,.137,.358];
const cradle=[.326,.284,.31,.433];
const prayerSpread=fingers.map(([,,,s])=>Math.atan(s));

// The uniform palette is in actor space. Curved limbs use short sections
// normal to their centreline. Fingers, toes and feather roots retain their
// own rigid transforms. Nothing here creates geometry during a frame.
export function visitorRig(){
 const joints=Array.from({length:JOINTS},()=>new T.Matrix4());
 const expression=new T.Vector4(),smile=new T.Vector2();
 const v=()=>new T.Vector3();
 const arm=[v(),v(),v(),v(),v()],curve=Array.from({length:7},v);
 const leg=Array.from({length:6},v),knee=v();
 const x=v(),y=v(),z=v(),origin=v(),target=v();
 const angles=new T.Euler(),move=new T.Matrix4();
 function turn(index,parent,px,py,pz,rx,ry,rz,restore=false){
   const m=joints[index].makeRotationFromEuler(angles.set(rx,ry,rz,'ZXY')).setPosition(px,py,pz);
   if(restore)m.multiply(move.makeTranslation(-px,-py,-pz));
   if(parent>=0)m.premultiply(joints[parent]);
   return m;
 }
 function shape(first,points,frame){
   const last=points.length-1;
   for(let k=0;k<=last;k++){
     y.subVectors(points[Math.min(last,k+1)],points[Math.max(0,k-1)]).normalize();
     if(!k){
       // Start the transported frame in chest space. Turning on a bench
       // must not spin the bracelet relative to the wrist or the camera.
       if(frame){
         x.setFromMatrixColumn(frame,0);
         if(abs(x.dot(y))>=.8)x.setFromMatrixColumn(frame,2);
       }else x.set(abs(y.x)<.8?1:0,0,abs(y.x)<.8?0:1);
     }
     z.crossVectors(x,y).normalize();
     x.crossVectors(y,z).normalize();
     joints[first+k].makeBasis(x,y,z).setPosition(points[k]);
   }
 }
 function flex(index,parent,point,axis,radians,spread=0){
   const m=joints[index].makeRotationAxis(axis,radians);
   if(spread)m.premultiply(move.makeRotationZ(spread));
   m.setPosition(...point);
   m.multiply(move.makeTranslation(-point[0],-point[1],-point[2]));
   if(parent>=0)m.premultiply(joints[parent]);
 }
 // Bend in palm space before applying each wrist. The two outer
 // fingers close in sequence, then the thumbs hook into the gap.
 let lastBend,lastHello,lastSign,lastGrip,lastLaugh;
 function articulate(bend,hello,sign,laugh,beat){
   bend=step(bend,0,.625);
   const open=Math.max(bend,hello),grip=laugh*beat;
   if(lastBend===bend&&lastHello===hello&&lastSign===sign&&lastGrip===grip&&lastLaugh===laugh)return;
   lastBend=bend;lastHello=hello;lastSign=sign;lastGrip=grip;lastLaugh=laugh;
   const relaxed=(1-open)*(1-step(sign,0,.51))*(1-laugh);
   for(let i=0;i<5;i++){
     const base=DIGITS+i*3;
     const [a,b,c]=pivots[i];
     if(i===4){
       const oppose=step(sign,.204,.97);
       const turnIn=.052*relaxed-.224*hello-.428*bend-.62*laugh+.025*grip;
       turn(base,-1,...a,-.054+.164*oppose,turnIn-.14*oppose,-.035*relaxed-.131*laugh+.13*oppose,true);
       turn(base+1,base,...b,.23*oppose,.203*relaxed+.276*laugh-.351*bend+.23*oppose,-.99*oppose,true);
       turn(base+2,base+1,...c,.27*oppose,.111*relaxed+.257*laugh-.098*bend+.27*oppose,-.92*oppose,true);
     }else{
       const curl=i<2?0:step(sign,i===3?.016:.055,i===3?.717:.838);
       const align=i<2?sign:curl;
       // Let the little finger lead the natural curl. The index stays
       // loose in a wave, then straightens beside the middle finger.
       const root=(.143+.049*i)*relaxed+cradle[i]*laugh+.021*grip+.086*bend+.037*hello+
         (i===0?.087:i===1?.049:i===2?1.138:1.151)*align;
       const mid=(.237+.057*i)*relaxed+.125*laugh+.01*grip+.052*bend+.052*hello+
         (i===0?.045:i===1?.058:i===2?1.441:1.348)*align;
       const tip=(.134+.023*i)*relaxed+.103*laugh+.008*grip+.036*bend+.03*hello+
         (i===0?-.049:i===1?-.066:i===2?.735:.798)*align;
       const splay=spread[i]*align+prayerSpread[i]*(.931*bend+.584*relaxed+.535*laugh+.052*grip+.27*hello);
       flex(base,-1,a,knuckles[i],root,splay);
       flex(base+1,base,b,knuckles[i],mid);
       flex(base+2,base+1,c,knuckles[i],tip);
     }
   }
 }
 // A laugh uses the very same arm solver and belly deformation as a
 // visible visitor. View projection happens later, outside the rig.
 const self={id:1,pitch:0,turning:0,bend:0,hi:0,air:0,seat:0,duck:0,stride:0,phase:0};
 function hands(bend,hello,t,aspect,sign=0,laugh=0,k=1,elbows=0){
   if(laugh){
     self.t=self.active=t;self.k=k;self.laugh=laugh;
     pose(self,elbows);
     return;
   }
   smile.set(0,0);
   articulate(bend,hello,sign,0,0);
   for(let i=0;i<2;i++){
     if(!i&&hello)continue;
     // From behind the hands the upturned wrist is on the left.
     // Swap the two actual sculpts, so the thumb and palm also reverse.
     const base=limb(i),s=(2*i-1)*(sign?-1:1);
     const lateral=Math.min(.417,.305*aspect);
     const reach=.247-.199*bend+hello*(lateral-.247);
     const wrist=curve[6].set(s*reach,-.839+.517*bend+.712*hello,0);
     const wave=hello*(.181+.303*sin(13.*t));
     if(sign)wrist.lerp(target.set(s>0?.098:-.108,-.133+s*.059,0),sign);
     for(let j=0;j<6;j++){
       const f=1.-j/6;
       curve[j].copy(wrist);
       curve[j].x+=s*(.306-.162*hello)*f+.069*f*wave;
       curve[j].y-=(.342+(s>0?.114:-.057)*sign)*f;
       curve[j].z+=.137*f;
       if(sign){
         // Reach the downturned wrist from the side. A straight line
         // from the elbow would run the folded fingers through the cuff.
         const sweep=sign*(s>0?1:.52);
         curve[j].x+=s*.162*sweep*step(f,0,.314);
         curve[j].y+=.542*sweep*f*(1-f);
         curve[j].z-=.061*sweep*sin(Math.PI*f);
       }
     }
     shape(base+1,curve);
     const rx=lerp(-.078-.169*hello,s>0?Math.PI+.071:-.045,sign);
     const ry=lerp(-s*(1.31+.256*bend-.92*hello),-.067*s,sign)+(sign?Math.PI:0);
     turn(base+8,-1,wrist.x,wrist.y,wrist.z,rx,ry,
          s*(.044*bend+.226*(1.-bend))*(1-sign)+wave-(s>0?.063:.128)*sign);
   }
   expression.set(0,0,0,bend-sign);
 }
 function pose({t,id,k,pitch,turning,bend,hi,sign=0,laugh=0,active,air,seat,duck,stride,phase,photographing,folded},elbows=0){
   const breath=k*sin(t*2.14+id*1.893);
   const skip=k*sin(t*2.4+id*2.571);
   const beat=laugh?(k?laughBeat(active):.62):0;
   articulate(bend,hi,sign,laugh,beat);
   // Inhale, throw the head back, double over, then catch a last breath.
   // The jaw leads each syllable. Shoulders and fingers settle afterwards.
   const roll=k*laugh*(step(active,.76,1.47)-step(active,2.16,2.97));
   const heave=laugh*(k?.23+.77*laughBeat(active-.042):.54);
   const chuckle=k*laugh*sin(active*4.32-.59);
   const brace=k*sign*step(active,.26,.59)*(1.-step(active,.59,1.02));
   const stepUp=.049*abs(stride);
   const lower=seat*.347-.113*bend*(1.-seat)-.123*duck+stepUp-.018*heave-.011*sign-.006*brace;
   const lean=lerp(.497,.379,seat)*bend+.232*duck-.068*seat-.047*air-.057*laugh+.196*roll+.034*heave-.014*sign;
   const bow=.288*bend-.114*duck-.079*heave-.227*laugh+.195*roll-.124*sign-.052*brace;
   const sway=.047*stride;
   const tilt=hi*.137-.014*sign+.098*chuckle;
   const look=turning*(1.-bend)*(1.-.8*sign);
   const headAngle=bow-T.MathUtils.clamp(pitch,-.61,.827)*(.42-.19*seat)*(1.-bend-sign-laugh)+.008*breath;
   const armLift=step(bend,.03,.789);
   const prayer=step(bend,.052,.62);

   turn(HIP,-1,0,lower,0,0,0,sway*.31);
   const chest=turn(CHEST,HIP,0,.443,0,lean,look*.228,-sway*.82+tilt*.183,true);
   chest.elements[13]+=.0069*breath;
   turn(HEAD,CHEST,0,.975,.047,headAngle,look*.742,tilt+.014*skip,true);
   turn(HALO,HEAD,0,1.496+.021*skip+.03*bend+.023*heave,.032,-.115+.031*breath,.08*skip,.088+.036*skip);
   turn(CAPE,HIP,0,.796,-.171,.11*air+.079*abs(stride)-.19*bend*(1-seat),.09*stride,sway*.4,true);
   const period=3.83+(id%7)*.269;
   const blink=(t+id*2.071)%period;
   const lids=photographing?0:k*step(blink,.002,.086)*(1.-step(blink,.116,.235));
   expression.set(Math.max(lids*(1-sign),step(bend,.155,.592),laugh),look*.111+.029*skip,(.085*pitch+.021*breath)*(1-sign)-.202*sign,bend-sign);
   smile.set(laugh,laugh*(.51+.49*beat));

   for(let i=0;i<2;i++){
     const s=2*i-1,base=limb(i),w=i===0?hi:0;
     const raising=Math.max(w,armLift,sign,laugh);
     const gait=stride*s*(1-step(raising,0,.202)),back=Math.max(0,gait);
     const hello=.324*k*sin(active*13.)*w;
     const fold=lerp(.327,1.124,seat*(folded?.[i]??1))-(.374*bend+.266*air+w*.151)*(1.-seat*.89);
     const feather=breath*.038+.047*stride+.18*air*sin(phase+1.6)+heave*.211+.098*sign;
     turn(base,CHEST,.218*s,.767,-.237,-.077+.069*breath,s*fold,s*(.061+feather+.148*bend));
     // A rounded arc from shoulder to wrist. The two palms are posed in
     // chest space and share a plane of contact when the hands meet.
     arm[0].set(.28*s,.766,.058);
     arm[2].set(s*(.362-.013*seat+.087*air),.609-.014*seat+.066*air,.111+.081*seat-.064*gait);
     arm[4].set(s*(.391-.157*seat+.167*air-.027*duck+back*(.136-.069*back)),.428+.071*seat+.142*air+.12*duck+.039*abs(stride),.202+.158*seat+.072*air+.117*duck-.135*gait);
     if(armLift){
       arm[2].lerp(target.set(.301*s,.607+.019*seat,.342),armLift);
       arm[4].lerp(target.set(.048*s,.692,.581),armLift);
       arm[4].z+=.41*armLift*(1.-armLift);
     }
     if(w){
       arm[2].lerp(target.set(s*(.512-.18*seat),.811,.228+.084*seat),w);
       arm[4].lerp(target.set(s*(.505+.047*hello-.164*seat),1.028+.019*skip,.316+.171*seat),w);
     }
     if(sign){
       // The shoulders open before the wrists turn. From the front the
       // elbows share a line with the back of the downturned hand. Only
       // the opposite forearm slopes down, to support the raised fingers.
       const raise=step(sign,0,.81);
       arm[0].y+=.019*raise;
       arm[2].lerp(target.set(s*(.468-.033*seat),.775+.013*brace,.298),raise);
       arm[4].lerp(target.set(i?.108:-.098,i?.681:.797,i?.571:.583),sign);
       const arc=4*sign*(1.-sign);
       arm[4].z+=arc*(i?.057:.124)+brace*.032;arm[4].x+=arc*s*.069;
     }
     if(laugh){
       arm[2].lerp(target.set(s*(.39-.015*roll),.605+.041*heave-.026*roll+.027*s*chuckle,.232),laugh);
       // Roll the elbows forward at eye level. Leave both wrists planted,
       // then recover the visitor's exact arm pose as the gaze drops.
       if(elbows)arm[2].lerp(target.set(s*.437,.522+.021*heave+.006*s*chuckle,.458+.01*heave),elbows*laugh);
       arm[4].lerp(target.set(s*(.207+.003*heave),.505+.023*heave+.023*s+.008*chuckle,
         .368-.009*beat+.001*s-.0017*heave),laugh);
       const arc=laugh*(1.-laugh);
       arm[4].z+=.482*arc;arm[4].x+=s*.083*arc;
     }
     arm[1].lerpVectors(arm[0],arm[2],.54);
     arm[1].x+=s*(.016+.013*armLift);
     arm[3].lerpVectors(arm[2],arm[4],.47);
     arm[3].y-=.014*(1.-w);
     if(sign){
       arm[3].y+=(i?.025:.018)*sign;
       arm[3].z+=.034*sign;
     }
     // A rounded elbow rather than a mitered joint. Keep the wrist and
     // shoulder centres fixed while the middle sections roll around the bend.
     curve[0].copy(arm[0]);curve[6].copy(arm[4]);
     curve[1].lerpVectors(arm[0],arm[1],.67);
     curve[2].lerpVectors(arm[1],arm[2],.42);
     curve[3].lerpVectors(arm[1],arm[3],.5).lerp(arm[2],.772);
     curve[4].lerpVectors(arm[3],arm[2],.42);
     curve[5].lerpVectors(arm[4],arm[3],.67);
     if(sign){
       curve[2].x+=s*.01*sign;
       curve[3].x+=s*.012*sign;
       curve[4].z+=.015*sign;
       curve[5].y+=(i?-.007:.009)*sign;
     }
     for(const p of curve)p.applyMatrix4(chest);
     if(seat&&raising<.36){
       // Release the lap constraint gradually, including when a gesture
       // is played backwards to return to a seated, turned pose.
       const lap=seat*(1-step(raising,0,.36));
       target.set(s*.22,.479,.369).applyMatrix4(joints[HIP]);
       curve[6].lerp(target,lap);
       curve[5].lerp(target.lerpVectors(curve[4],curve[6],.51),lap);
     }
     shape(base+1,curve,chest);
     let hx=lerp(2.827-1.222*seat+.209*gait-.683*air-.48*duck,.026,prayer+w);
     let hy=lerp(.932,-1.566,prayer)*(1.-w)+.172*w;
     let hz=lerp(-.264-.223*seat+.81*air,.045,prayer)*(1.-w)-.204*w+hello;
     if(sign){
       hx=lerp(hx,i?.045:Math.PI-.071,sign);
       hy=lerp(hy,.136,sign);
       hz=lerp(hz,i?.128:-.063,sign);
     }
     if(laugh){
       hx=lerp(hx,Math.PI-.358-.009*s-.017*beat-.006*heave,laugh);
       hy=lerp(hy,-.045+.138*s,laugh);
       hz=lerp(hz,-1.502-.117*s+.043*chuckle,laugh);
     }
     origin.copy(curve[6]);
     const palm=turn(base+8,CHEST,0,0,0,hx,s*hy,s*hz);
     palm.setPosition(origin);

     const kick=k*sin(3.01*t+s*1.39+id*.76)*seat*(1.-.83*bend);
     const forward=Math.max(0,gait);
     const ankle=.071+.072*forward+.078*air+seat*.314+.019*kick;
     leg[5].set(s*.157,.361,.009).applyMatrix4(joints[HIP]);
     knee.set(s*(.162+.048*duck),.229+seat*.49-.035*duck+.097*forward+.097*air,
       .058+.395*seat+.098*gait+.088*duck+.078*bend*(1.-seat)+.094*air);
     const foot=leg[0].set(s*(.152+.044*duck),ankle,.007+.472*seat+.027*kick+.172*gait+.114*air*s+.017*bend);
     leg[1].lerpVectors(foot,knee,.426);
     leg[2].lerpVectors(foot,knee,.864).lerp(leg[5],.05);
     leg[3].lerpVectors(leg[5],knee,.821).lerp(foot,.019);
     leg[4].lerpVectors(leg[5],knee,.407);
     shape(base+9,leg);
     turn(base+9,-1,foot.x,foot.y,foot.z,.411*seat+.086*kick-.227*forward+.225*air*s,
       s*(.157+.066*duck),.033*air*s);
     for(let j=1;j<6;j++)joints[base+9+j].multiply(move.makeTranslation(0,-.057-.089*j,0));
   }
 }
 return {joints,expression,smile,pose,hands};
}

// Look down the visitor's own chest. Keep the lens under player control
// and frame the wrists relative to the lower frustum plane. Aligning to
// this plane keeps fingertips out of sight at eye level even when zooming.
export function laughView(root,rig){
 const chest=new T.Matrix4(),anchor=new T.Vector3();
 const depth=.272,span=.235;
 return function project(camera,t,laugh,k){
   const pitch=camera.rotation.x;
   root.visible=pitch<.43;
   if(!root.visible)return;
   const glance=step(-pitch,.075,1.33);
   root.geometry=laughGeometry(glance>0);
   rig.hands(0,0,t,camera.aspect,0,laugh,k,1-glance);

   const half=Math.atan(Math.tan(camera.fov*Math.PI/360)/camera.zoom);
   const fit=Math.min(1,camera.aspect/1.58);
   const release=1-laugh;
   // Place the front of the belly below the bottom edge by the reach of
   // the longest finger, including the arc as the hands close or part.
   const margin=.103+.096*step(pitch,.217,.43)+.315*release;
   const level=-margin*fit/span;
   const down=.34+.32*fit-(1.18+.57*fit)*release;
   const height=depth*Math.tan(half);
   root.scale.setScalar(depth*Math.sin(half)*fit/span);
   root.rotation.set(2.22+.47*glance-half,Math.PI,0);
   anchor.set(0,.52,.375).multiplyScalar(root.scale.x).applyQuaternion(root.quaternion);
   root.position.set(0,height*(lerp(level,down,glance)-1),-depth).sub(anchor);
   root.updateMatrix();
   root.matrix.multiply(chest.copy(rig.joints[CHEST]).invert());
 };
}
