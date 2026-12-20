import {floorAt} from './upper.js';
import * as T from 'three';
import {$,asset,clamp,reduce,announce,withdraw,isModal,online,ico} from './base.js';
import {SITES,BY_KEY,canPray,BOW_TIME,WAVE,SIGN,LAUGH,HOMAGE,isBow,isEmote,actionTime,EMOTE_GAP,COOLDOWN,REPLY_MS} from './protocol.js';
import {courtesy,expiredReply} from './courtesy.js';
import {signTime,laughTime} from './gestures.js';
import {exhibits} from './palace.js';
import {PI,V} from './fabric.js';
import {forepaws,cloth,bowTime,waveTime} from './pilgrims.js';

const blessings=[
 '愿你今晚的枕头，两面都凉。','正在显灵。请勿刷新。','愿你的眼泪只为洋葱而流。',
 '你身上的班味，散了一点。','爱神已读。正在组织语言。','今日的麻烦，天使替你挡了一件。',
 '祂伸出手，帮你点了保存。','准你坐一会儿，不必有用。','你和祂对视了。祂先笑了。',
 '愿你会的全考，蒙的全对。','准你今日多照三次镜子。','刚才那声通知，来自天国。',
 '你赢了。至于赢了什么，祂没说。','愿你一路绿灯。','准你在自己的领地睡到自然醒。',
 '天使招了招手，捎来一个好消息。','祂守着这里，你放心去玩。','有你的位置，筷子已经摆好了。',
 '欢迎回来。你的存档还在。','愿明天的闹钟晚响十分钟。','海为你分开，地铁也是。',
 '贡品收下了。盘子记得拿回去。','不必解释。祂也有过周一。','准你改一次主意。',
 '喷泉许愿免费。硬币留着买冰淇淋。'
];
const chorus=['一声奶门，互相保佑。','愿你们约好的旅行都能成行。','祂数了两遍，决定人人有份。','这次许的愿，算团购价。'];
const smooth=(v,a,b)=>T.MathUtils.smoothstep(v,a,b);
const now=()=>performance.now()*.001;
const codes={wave:WAVE,sign:SIGN,laugh:LAUGH};
function sound(){
 let ctx,recording,buffer,voice,version=0;
 // Prepare one short clip without waiting for user activation or blocking entry.
 // A failed request remains retryable. A mute or a new gesture invalidates
 // pending playback even while the browser is decoding the first sample.
 function sample(){
   return recording??=fetch(asset('laughter')).then(r=>{
     if(!r.ok)throw Error('Laugh recording '+r.status);
     return r.arrayBuffer();
   }).then(bytes=>{
     const Decoder=window.OfflineAudioContext||window.webkitOfflineAudioContext;
     return (ctx||new Decoder(1,1,32000)).decodeAudioData(bytes);
   }).then(clip=>buffer=clip).catch(()=>{recording=null;return null});
 }
 if($('ritual-audio').checked&&(window.OfflineAudioContext||window.webkitOfflineAudioContext))sample();
 const notes=new Set();
 function wake(){
   if(!$('ritual-audio').checked)return;
   try{
     const Context=window.AudioContext||window.webkitAudioContext;
     if(!Context)return;
     ctx=ctx||new Context();
     if(ctx.state!=='running')ctx.resume().catch(()=>{});
     sample();
   }catch{}
 }
 function tone(pitch,end,level,time,length,shape='sine',vibrato=0){
   if(!ctx||!$('ritual-audio').checked||document.hidden||notes.size>21)return;
   const t=ctx.currentTime+time,src=ctx.createOscillator(),vol=ctx.createGain();
   src.type=shape;src.frequency.setValueAtTime(pitch,t);
   src.frequency.exponentialRampToValueAtTime(end,t+length*.64);
   if(vibrato){
     const osc=ctx.createOscillator(),g=ctx.createGain();osc.frequency.value=27;g.gain.value=vibrato;
     osc.connect(g);g.connect(src.detune);osc.start(t);osc.stop(t+length);
   }
   const a=vol.gain;a.setValueAtTime(.00001,t);a.exponentialRampToValueAtTime(level,t+.03);
   a.exponentialRampToValueAtTime(.00001,t+length);
   src.connect(vol);vol.connect(ctx.destination);src.start(t);src.stop(t+length+.03);
   notes.add(src);src.onended=()=>{notes.delete(src);src.disconnect();vol.disconnect()};
 }
 function croak(t=0){
   tone(194,84,.068,t,.42,'triangle',48);tone(392,201,.037,t,.357,'sine',67);tone(658,448,.012,t,.29,'sine',57);
 }
 async function emote(code,echo=false,at=now()){
   if(code===WAVE){croak();return}
   if(code===SIGN){
     tone(659,674,.042,.38,.59);tone(988,996,.027,.47,.76);return;
   }
   if(!ctx||!$('ritual-audio').checked||document.hidden)return;
   if(echo&&voice)return;
   const id=version,clip=buffer||await sample();
   if(!clip||version!==id||document.hidden||!$('ritual-audio').checked||voice)return;
   const dt=now()-at;
   if(dt>=clip.duration-.06)return;
   const src=voice=ctx.createBufferSource(),vol=ctx.createGain();
   src.buffer=clip;vol.gain.value=echo?.17:.43;
   src.connect(vol);vol.connect(ctx.destination);
   notes.add(src);src.onended=()=>{
     if(voice===src)voice=null;
     notes.delete(src);src.disconnect();vol.disconnect();
   };
   src.start(ctx.currentTime+Math.max(0,-dt),dt>.045?dt:0);
 }
 function chord(extra=false){
   const base=extra?659.25:523.25;
   for(const [mul,gain,at] of [[1,.048,0],[1.501,.028,.081],[2.006,.013,.016],[3.021,.009,.1],[.501,.034,.056]]){
     tone(base*mul,base*mul*.996,gain,at,extra?2.57:2.21);
   }
   if(!extra)croak(.85);
 }
 function bell(index){
   if(!ctx||ctx.state!=='running')return;
   const pitches=[[196,146.83],[329.63,392],[293.66,440,293.66],[261.63,196]];
   for(const [i,hz] of pitches[index].entries()){
     for(const [ratio,gain,tail] of [[.5,.028,4.2],[1,.049,5],[1.198,.009,3.5],[2.009,.014,3.4],[2.69,.004,1.7],[3.017,.005,1.33]]){
       tone(hz*ratio,hz*ratio*.998,gain,i*.91,tail);
     }
   }
 }
 function signal(kind,at){
   if(kind==='laugh'){emote(LAUGH,true,at);return}
   const pitches=kind==='wave'?[523,659,784]:kind==='stars'?[659,988,1318,1568,1976]:
      kind==='mutual'?[659.25,880,1318.5]:[196,293.66,392,493.88,587.33,784];
   for(const [i,hz] of pitches.entries()){
     const length=kind==='miracle'?4.8:2.31;
     tone(hz,hz*.998,.042,i*.129,length);
     tone(hz*2.006,hz*2,.008,i*.129,length*.68);
   }
 }
 function hush(){version++;voice=null;for(const n of notes)try{n.stop()}catch{}}
 function unlock(){
   wake();
   if(ctx){window.removeEventListener('pointerdown',unlock);window.removeEventListener('keydown',unlock)}
 }
 window.addEventListener('pointerdown',unlock,{passive:true});
 window.addEventListener('keydown',unlock);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)hush()});
 $('ritual-audio').addEventListener('change',()=>{if($('ritual-audio').checked)wake();else hush()});
 return {wake,chord,emote,hush,bell,signal};
}

// One shared light field, not a particle system for each person. The
// aggregate can represent a whole crowd with two draw calls.
function blessingField(scene,small){
 const root=new T.Group();scene.add(root);root.visible=false;
 const u={age:{value:0},radiance:{value:1},r:{value:1},height:{value:1},stillView:{value:0},density:{value:1}};
 const points=[],rnd=[];
 for(let i=1;i<=(small?96:172);i++){
   points.push(Math.sin(i*2.39996),0,Math.cos(i*2.39996));
   rnd.push((.54+i*.306587)%1,(.22+i*.61929)%1,(.129+i*.758122)%1);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('seed',new T.Float32BufferAttribute(rnd,3));
 const mat=new T.ShaderMaterial({
   uniforms:u,transparent:true,depthWrite:false,toneMapped:false,
   vertexShader:`
     uniform float age,radiance,r,height,density,stillView;
     attribute vec3 seed;
     varying float opacity,star;
     void main(){
       float v=clamp((age-.62*seed.x)/2.84,0.,1.);
       float f=mix(v,seed.z,stillView);
       float w=.38+.66*seed.y+.19*f;
       float a=f*(1.+seed.x)*.776;
       vec3 q=vec3(position.x*w*r,height*(f*(.66+.55*seed.z)),position.z*w*r);
       q.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*q.xz;
       vec4 p=modelViewMatrix*vec4(q,1.);
       float breathing=sin((f+seed.x)*10.);
       opacity=smoothstep(.0,.14,v)*(1.-smoothstep(.54,.997,v))*(.72+.28*breathing);
       star=step(.58,seed.z);
       gl_PointSize=clamp((51.+star*83.)*(.56+seed.y)*density/max(1.1,-p.z),1.,43.);
       gl_Position=projectionMatrix*p;
     }`,
   fragmentShader:`
     uniform float radiance;
     varying float opacity,star;
     void main(){
       vec2 q=abs(gl_PointCoord-.5)*2.;
       float dist=length(q);
       float ray=exp(-min(q.x,q.y)*19.-dist*1.8);
       float bright=exp(-dist*5.)+.6*exp(-dist*dist*39.)+star*ray*1.38;
       float alpha=opacity*min(1.,bright*2.1)*(1.-smoothstep(.71,.988,dist));
       gl_FragColor=vec4(mix(vec3(.97,.405,.059),vec3(3.82,2.14,.37)*radiance,min(1.,bright)),alpha);
     }`
 });
 const stars=new T.Points(g,mat);stars.frustumCulled=false;root.add(stars);
 const rim=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
   transparent:true,uniforms:u,side:T.DoubleSide,depthWrite:false,toneMapped:false,
   vertexShader:`varying vec2 q;
     void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`
     uniform float age,radiance,stillView;
     varying vec2 q;
     void main(){
       float t=clamp(age/3.16,0.,1.);
       float a=atan(q.x,q.y),d=length(q);
       float edge=.47+.48*(1.-pow(1.-mix(t,.58,stillView),3.));
       float band=abs(d-edge);
       float core=exp(-band*220.)+.67*exp(-abs(band-.025)*320.);
       float ray=pow(abs(sin(16.*a)),19.)*exp(-band*27.);
       float etch=exp(-abs(band-.067*abs(sin(8.*a)))*221.);
       float pulse=smoothstep(.03,.14,t)*(1.-smoothstep(.53,1.,t));
       float opacity=(.45*exp(-18.*band)+core+.36*etch+.49*ray)*pulse;
       gl_FragColor=vec4(vec3(2.28,1.08,.14)*radiance,min(.96,opacity));
     }`
 }));
 rim.rotation.x=-PI/2;rim.renderOrder=3;root.add(rim);
 let start=-1000,code=0,crowd=0,extent=1;
 function show(site,t,number,force=false){
   const key=site.key;
   if(!force&&code===site.code&&t-start<2.75){crowd=Math.max(crowd,number);return}
   const ex=exhibits.find(q=>q.work.id===key);
   const width=ex.hit.geometry.parameters.width;
   extent=({angel:3.64,ascension:3.56,herald:2.06,sentinel:1.48})[key]||Math.min(2.91,width*.46);
   code=site.code;crowd=number;start=t;
   const offset=ex.figure?0:.22;
   root.position.set(site.x+Math.sin(ex.yaw)*offset,floorAt(site)+.032,site.z+Math.cos(ex.yaw)*offset);
   u.height.value=ex.figure?6.38:4.66;u.r.value=extent*1.23;u.stillView.value=reduce.matches?1:0;
   rim.scale.setScalar(extent*1.57);
 }
 function draw(t,renderer){
   const age=t-start;
   root.visible=age>0&&age<3.55;
   if(!root.visible)return false;
   u.age.value=age;
   u.radiance.value=1+Math.min(1.75,Math.log2(Math.max(1,crowd))*.54);
   u.density.value=clamp(renderer.domElement.height/1010,.64,3);
   return true;
 }
 return {show,draw,root,u};
}
export function liturgy(api,getChannel,gesture){
 const {camera,pos,scene,renderer,request,walkUI}=api;
 const label=$('worship'),orb=$('reply'),score=$('answer-count');
 const marker=new T.Group();scene.add(marker);
 const hall=$('museum');
 let viewingLaugh=false;
 function showLaugh(active){
   if(active===viewingLaugh)return;
   viewingLaugh=active;
   hall.classList.toggle('self-laugh',active);
 }
 const field=blessingField(scene,api.small);
 let gloves=null,identity=-1,subject=null,focus=null,voices=1,visits=0,until=-1000;
 let started=-100,action=0,lastBow=-100,lastEmote=-100,answerAt=-100,yaw=0,origin=null;
 const audio=sound();
 const guests=courtesy(api,getChannel,audio);
 let echoAt=-100;
 const laughing=t=>!action&&t>=echoAt&&t<echoAt+actionTime(LAUGH)*.001;
 
 const maxTime=()=>actionTime(action)*.001;
 const inRange=code=>canPray(pos,code,walkUI.third?walkUI.view.yaw:pos.yaw,walkUI.prayerRange());
 const approach='走近后，用画面中央对准藏品或访客';
 function display(site){
   if(site===focus||site?.recipient&&focus?.recipient===site.recipient&&site.returning===focus.returning)return;
   focus=site;
   label.hidden=!site;
   label.toggleAttribute('data-visitor',!!site?.recipient);
   label.toggleAttribute('data-return',!!site?.returning);
   $('prayer-verb').textContent=site?.label||'膜拜';
   if(site){
     withdraw(approach);
     const title=site.recipient?site.title:exhibits.find(q=>q.work.id===site.key).work.title;
     label.title=site.recipient?guests.a11y(site):'膜拜《'+title+'》';
     label.setAttribute('aria-label',label.title);
     $('prayer-site').textContent=title;
   }
 }
 function target(){
   if(walkUI.guiding()||walkUI.portrait.group)return null;
   const guest=guests.target();
   if(guest)return guest;
   // Only the centre ray can select a work. In a portrait the camera
   // orbits independently, so keep the visitor's actual facing direction.
   const portrait=walkUI.portrait;
   const hit=portrait.active?exhibits.find(ex=>ex.work.id===portrait.work):walkUI.aimedWork();
   const site=hit&&BY_KEY.get(hit.work.id);
   if(!site||!inRange(site.code)||!walkUI.clearView(hit.pt))return null;
   const from=walkUI.third?camera.position:pos;
   const d=Math.hypot(hit.pt.x-from.x,hit.pt.z-from.z);
   const eye=floorAt(pos)+(pos.seat?1.18:1.67+(pos.lift||0));
   const tilt=Math.atan2(hit.pt.y-(portrait.active?eye:camera.position.y),d);
   return Math.abs((walkUI.third?walkUI.view.pitch:pos.pitch)-tilt)<.49?site:null;
 }
 function updateHUD(){
   if(!isModal())display(target());
 }
 function answer(){
    if(!subject)return;
    const group=voices>1;
    $('answer-title').textContent=group?(voices>=100?'百蛙齐鸣':voices>=8?'群蛙齐鸣':'双蛙共鸣'):'奶门';
    if(group&&voices>2&&voices<8)$('answer-title').textContent='众蛙共鸣';
    $('answer-line').textContent=group?chorus[(subject.code+Math.floor(Math.log2(voices)))%chorus.length]:(blessings[subject.code-1]||exhibits.find(e=>e.work.id===subject.key).work.reply);
    score.textContent=group?voices+' 人同时膜拜':'第 '+visits+' 次膜拜';
    orb.hidden=false;orb.classList.toggle('resonant',group);
 }
 // The wheel and direct bindings obey the same movement-independent
 // timers. Looking at a menu must not reset a server-side cooldown.
 function waitTime(name,t=now()){
   const end=name==='pray'?lastBow+COOLDOWN*.001:Math.max(
     lastEmote+EMOTE_GAP*.001,lastBow+BOW_TIME*.001,codes[name]===action?started+maxTime():0);
   return Math.max(0,end-t);
 }
 function pray(expected=focus){
    if(isModal())return;
    const t=now(),site=target();
    // Revalidate on activation. In particular, a wheel opened for a
    // particular guest must never bow to their replacement or a painting.
    if(expected&&(expected.code!==site?.code||expected.recipient!==site?.recipient)){
      display(site);
      announce(expected.recipient?'对方已离开准星，请重新对准':'请重新对准想膜拜的对象');return;
    }
    if(expected?.returning&&!site.returning){
      display(site);announce(expiredReply);return;
    }
    if(!site){announce(approach);return}
    withdraw(approach);
    if(waitTime('pray',t))return;
    // Aim the pilgrim at the selected work, not the shoulder camera.
    // The server still validates that facing and the actual foot position.
    if(walkUI.third){
      pos.yaw=Math.atan2(pos.x-site.x,pos.z-site.z);
      pos.pitch=walkUI.view.pitch;
    }
    walkUI.stop();subject=site;lastBow=started=t;origin={...pos};
    yaw=clamp(Math.atan2(Math.sin(Math.atan2(pos.x-site.x,pos.z-site.z)-pos.yaw),Math.cos(Math.atan2(pos.x-site.x,pos.z-site.z)-pos.yaw)),-.234,.234);
    echoAt=-100;action=site.code;voices=1;
    orb.hidden=true;
    audio.hush();audio.wake();
    label.setAttribute('aria-disabled','true');
    if(action===HOMAGE){
      answerAt=until=0;
      audio.chord(true);
      if(gesture(action,site.recipient))guests.observe(getChannel().counts.id,site.recipient,t,pos);
      else announce('联机暂时中断，未送达这次膜拜');
      request();return;
    }
    visits++;answerAt=t+1.06;until=t+4.12;
    audio.chord();field.show(site,t,1,true);
    gesture(action);request();
 }
 function perform(name,expected){
   if(isModal())return;
   if(name==='pray')return pray(expected);
   const code=codes[name];
   if(!isEmote(code))return;
   const t=now();
   if(waitTime(name,t))return;
   echoAt=-100;action=code;lastEmote=started=t;origin=null;until=0;orb.hidden=true;
   audio.hush();audio.wake();audio.emote(code,false,t);gesture(code);request();
 }
 function receive(code,count,total,t){
   const site=SITES[code-1];if(!site)return;
   if(!isEmote(action)&&subject===site&&t-lastBow<REPLY_MS*.001+.21){
     if(count>=2&&voices<2)audio.chord(true);
     voices=Math.max(voices,count);
     if(count>1)field.show(site,t,voices);
     if(!orb.hidden)answer();
   }else if(!isModal()&&inRange(code)&&t-lastBow>3.7&&focus===site){
     field.show(site,t,count);
   }
   if(!isModal()&&!document.hidden&&focus===site)request();
 }
 function motion(t){
   const still=walkUI.portrait.still;
   const echo=!still&&laughing(t);
   const code=still?.action??(echo?LAUGH:action);
   const elapsed=still?.lens?still.t-still.started:t-(echo?echoAt:started);
   const alive=code&&elapsed<actionTime(code)*.001;
   const moved=!still&&origin?Math.hypot(pos.x-origin.x,pos.z-origin.z):0;
   if(moved>.44&&(until>0||action===HOMAGE)){until=0;orb.hidden=true;action=0}
   const strength=1.-smooth(moved,.014,.446);
   const bend=alive&&isBow(code)?bowTime(elapsed)*strength:0;
   const wave=alive&&code===WAVE?waveTime(elapsed):0;
   // The shutter lens already includes the head movement for a bow.
   const k=still||reduce.matches||walkUI.exterior?0:bend;
   if(k){
      camera.position.y-=(pos.seat?.255:.52)*k;
      camera.rotation.y+=yaw*k;
      // Near the pool the eye drops past the base. Keep the angel's
      // face in the shot while preserving the visitor's chosen aim.
      if(subject.key==='angel'||subject.key==='ascension'){
        const distance=Math.hypot(origin.x-subject.x,origin.z-subject.z);
        const tilt=Math.atan2(3.395-camera.position.y,distance);
        camera.rotation.x+=clamp(tilt-camera.rotation.x,-.052,.224)*k;
      }else camera.rotation.x-=.029*k;
   }
   const sign=alive&&code===SIGN?signTime(elapsed):0;
   const laugh=alive&&code===LAUGH?laughTime(elapsed):0;
   marker.visible=!walkUI.exterior&&!!(bend||wave||sign||laugh);
   if(marker.visible){
     const id=getChannel()?.counts.id||1;
     if(id!==identity){
       gloves?.dispose();
       identity=id;gloves=forepaws(marker,cloth(id));
       camera.layers.enable(1);gloves.root.traverse(o=>o.layers.set(1));
     }
     marker.position.copy(camera.position);marker.quaternion.copy(camera.quaternion);
     gloves.pose(bend,wave,elapsed,camera,sign,laugh);
   }
   if(still)return false;
   showLaugh(!!laugh&&marker.visible&&gloves.root.visible);
   if(t>=answerAt&&t<until&&orb.hidden)answer();
   if(t>=until&&!orb.hidden)orb.hidden=true;
   if(t-lastBow>=COOLDOWN*.001&&label.hasAttribute('aria-disabled'))label.removeAttribute('aria-disabled');
   if(t-started>=maxTime())action=0;
   const showing=field.draw(t,renderer);
   if(showing){
      const {votive,halo}=api.lighting;
      const x=field.u.age.value;
      const bright=smooth(x,.07,1.05)*(1.-smooth(x,1.18,3.38))*field.u.radiance.value;
      if(field.root.position.z< -1&&Math.abs(field.root.position.x+.94)<.1&&Math.abs(field.root.position.z+2.49)<.2){
        halo.intensity+=bright*19;votive.intensity+=bright*9.6;
      }
   }
   return !!(alive||showing||t<echoAt||t<lastBow+4.34);
 }
 function echo(at){
   if(!action&&!isModal()&&!document.hidden&&now()>until){echoAt=at;request()}
 }
 function cancel(){
   action=0;echoAt=-100;until=0;orb.hidden=true;marker.visible=false;audio.hush();request();
   showLaugh(false);
 }
 let pressed;
 label.addEventListener('pointerdown',()=>{pressed=focus});
 label.addEventListener('click',e=>{pray(e.detail?pressed:focus);pressed=null});
 window.addEventListener('blur',()=>{if(document.hidden)cancel()});
 return {pray,perform,waitTime,wave:()=>perform('wave'),target,receive,motion,updateHUD,cancel,echo,audio,guests,get bowing(){return until>now()||action===HOMAGE},get focus(){return focus},get action(){return laughing(now())?LAUGH:action},get started(){return laughing(now())?echoAt:started},field};
}
