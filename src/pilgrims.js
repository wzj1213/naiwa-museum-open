import {floorAt} from './upper.js';
import * as T from 'three';
import {visitorGeometry,gestureGeometry,HALO} from './visitor-geometry.js';
import {sharedHalo} from './visitor-halo.js';
import {haloSeconds} from './homage.js';
import {footprint} from './visitor-shadow.js';
import {visitorRig,laughView} from './visitor-rig.js';
import {visitorMaterial} from './visitor-finish.js';
import {avatarName,memberNo,WAVE,SIGN,LAUGH,isBow,actionTime} from './protocol.js';
import {signTime,laughTime} from './gestures.js';
import {seats} from './rooms.js';
import {canvas,clamp,reduce} from './base.js';
import {PI,materials as M} from './fabric.js';

const {sin,cos}=Math;
export const cloaks=['#156174','#99364a','#3e5387','#4c725e','#764865','#b15b2c'];
export const cloth=id=>cloaks[(id+4)%cloaks.length];
const shadow=new T.PlaneGeometry(1.27,1.27),empty=new T.BufferGeometry();
const add=(p,obj,x=0,y=0,z=0)=>{obj.position.set(x,y,z);p.add(obj);return obj};
const joint=(p,...xyz)=>add(p,new T.Group(),...xyz);
const ease=(x,a,b)=>T.MathUtils.smoothstep(x,a,b);
export const bowTime=t=>ease(t,.04,.91)*(1.-ease(t,1.75,2.89));
export const waveTime=t=>ease(t,.02,.39)*(1-ease(t,1.22,1.81));

function segment(p,geometry,x=0,y=0,z=0,material){
 const o=add(p,new T.Mesh(geometry,material),x,y,z);o.receiveShadow=true;return o;
}
function nameplate(id,friend){
 const c=canvas(368,84),ctx=c.getContext('2d');
 ctx.fillStyle=friend?'rgba(51,35,24,.93)':'rgba(31,35,41,.81)';
 ctx.beginPath();ctx.roundRect(2,2,364,80,36);ctx.fill();
 ctx.strokeStyle=friend?'#f7cd7d':'#fff0d466';ctx.lineWidth=3;ctx.stroke();
 ctx.font='500 39px system-ui,sans-serif';ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle='#fffbf1';
 ctx.fillText((friend?'✦ ':'')+avatarName(id)+'  '+memberNo(id),184,43,315);
 const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
 const mat=new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,sizeAttenuation:false});
 const sprite=new T.Sprite(mat);sprite.renderOrder=5;sprite.layers.set(1);
 return sprite;
}
export function pilgrim(root,data,moon){
 const p=joint(root),rig=visitorRig();
 const material=visitorMaterial(cloth(data.id),rig.joints,rig.expression,rig.smile);
 let lod=2;
 const actor=segment(p,empty,0,0,0,material);
 // The floor reflection is filtered and never larger than the main
 // view. Share the animated skeleton, shader and existing distance LODs.
 // Keep the full silhouette for the shutter and the portrait camera.
 const reflection=segment(p,empty,0,0,0,material);
 actor.layers.set(1);reflection.layers.set(2);
 const contact=segment(p,shadow,0,.026,0,M.contact);
 const feet=footprint(p,rig.joints,moon);
 const ground=segment(p,shadow,0,.023,.499,M.occlusion);
 ground.visible=false;ground.rotation.x=-PI/2;ground.scale.set(.785,.59,1);ground.renderOrder=1;
 contact.rotation.x=-PI/2;contact.renderOrder=1;
 let name=null,blessing=null;
 let phase=0,strength=0,hoverAt=0;
 let resting=Number(!!data.seat);
 const folded=[0,0];
 function animate(state,t,dt,dist,moving,showName,screenScale,detail=1,photographing=false,taken){
   const manual=t-state.since<actionTime(state.action)*.001;
   const echo=!manual&&t>=state.echoAt&&t-state.echoAt<actionTime(LAUGH)*.001;
   const active=t-(echo?state.echoAt:state.since);
   const action=manual?state.action:echo?LAUGH:0;
   const bend=isBow(action)?bowTime(active):0,hi=action===WAVE?waveTime(active):0;
   const sign=action===SIGN?signTime(active):0,laugh=action===LAUGH?laughTime(active):0;
   const seat=seats[state.seat-1];
   p.visible=dist>(seat?.68:1.08)&&dist<20.5;
   if(!p.visible)return false;
   material.opacity=state.visibility??1;
   const target=Number(!!seat);
   resting+=clamp(target-resting,-dt*5.7,dt*5.7);
   const lift=state.lift||0,duck=(state.crouch||0)*(1-bend);
   if(Math.abs(lift-.567)>.009)hoverAt=t;
   const air=ease(lift,.01,.34)*(1-ease(t-hoverAt,.072,.189));
   const swivel=seat?Math.atan2(Math.sin(state.yaw-seat.yaw),Math.cos(state.yaw-seat.yaw)):0;
   p.position.set(state.x,floorAt(state)+lift,state.z);p.rotation.y=seat?seat.yaw+PI:state.yaw+PI;
   // Hysteresis prevents LOD chatter when the camera is at a boundary.
   const range=dist*detail;
   const next=range<(lod===0?4.02:3.55)?0:range<(lod===2?7.53:8.2)?1:2;
   lod=next;actor.geometry=visitorGeometry(lod,photographing||dist<2.3||!!sign||!!laugh);
   reflection.geometry=detail>=1&&!photographing&&lod<2?visitorGeometry(lod+1,false):actor.geometry;
   contact.position.y=.026-lift;contact.scale.setScalar(1.-Math.min(.36,lift*.35));
   ground.visible=!!seat;
   if(seat){contact.position.y=.573;contact.scale.set(.85, .64,1)}
   const k=reduce.matches?0:1;
   // Facing the painting, the actor's local -X points to the next seat.
   // Fold only the wing next to a neighbour and open it again when free.
   let adjusting=false;
   for(let i=0;i<2;i++){
     const next=seat&&seats[seat.id-i*2];
     const crowded=next&&next.bench===seat.bench&&taken?.has(next.id)?1:0;
     const delta=k?dt*4.8:1;
     folded[i]+=clamp(crowded-folded[i],-delta,delta);
     if(folded[i]!==crowded)adjusting=true;
   }
   strength+=(Math.min(1,moving*.42)-strength)*(1.-Math.exp(-dt*17));
   phase+=moving*dt*4.25;
   const stride=sin(phase)*k*strength*(1-air*.88)*(1-duck*.4)*(1-resting);
   rig.pose({t,id:state.id,k,pitch:state.pitch,turning:clamp(swivel,-1.117,1.117),
     bend,hi,sign,laugh,active,air,seat:resting,duck,stride,phase,photographing,folded});
   const age=t-state.glowAt,lit=age>=0&&age<haloSeconds;
   if(lit&&!blessing)blessing=sharedHalo(p,rig.joints[HALO]);
   blessing?.draw(age,material.opacity);
   const near=!seat&&(photographing||range<8.12);
   contact.visible=!near;
   feet.update(near,photographing?dist:range,lift);
   if(showName&&dist<14){
     if(!name)name=add(p,nameplate(data.id,data.friend),0,1.693,0);
     name.visible=true;
     name.position.y=1.742-.315*bend-.144*duck+resting*(.341+.173*bend);
     const w=screenScale*(state.friend?107:96)*(1-.22*ease(dist,5.5,14));
     name.scale.set(w,w*84/368,1);
     name.material.opacity=ease(dist,1.3,2.2)*(1.-ease(dist,10.5,14.));
   }else if(name)name.visible=false;
   return !!action||lit||adjusting||strength>.009||resting!==target;
 }
 function dispose(){
   p.removeFromParent();
   feet.dispose();blessing?.dispose();material.dispose();if(name){name.material.map.dispose();name.material.dispose()}
 }
 return {animate,dispose,p,get name(){return name}};
}

export function forepaws(parent,color){
 const rig=visitorRig(),material=visitorMaterial(color,rig.joints,rig.expression,rig.smile);
 const root=segment(parent,empty,0,0,0,material);
 root.frustumCulled=false;root.receiveShadow=false;root.renderOrder=10;
 const projectLaugh=laughView(root,rig);
 root.matrixAutoUpdate=false;
 function pose(bend,hello,t,camera,sign=0,laugh=0){
   root.visible=!!(bend||hello||sign||laugh);
   if(!root.visible)return;
   if(laugh)return projectLaugh(camera,t,laugh,reduce.matches?0:1);
   const scale=Math.tan(camera.fov*PI/360)/.532/camera.zoom;
   root.geometry=gestureGeometry(!!hello,true);
   rig.hands(bend,hello,t,camera.aspect,sign);
   root.scale.setScalar(.304*scale*(camera.aspect<.75?.821:1));
   root.position.set(0,0,-.31);root.rotation.set(0,0,0);
   root.updateMatrix();
 }
 return {root,pose,dispose(){root.removeFromParent();material.dispose()}};
}
