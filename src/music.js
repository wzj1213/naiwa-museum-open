import {$,$$,announce,ico} from './base.js';

// A quiet twelve-bar setting for a small organ, played by the Web Audio API.
// Pitched partials share a room response. No samples or network requests.
function chapel(indicate){
 const ctx=new (window.AudioContext||window.webkitAudioContext)();
 const master=ctx.createGain(),dry=ctx.createGain(),wet=ctx.createGain();
 const space=ctx.createConvolver(),reverb=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*4.5),ctx.sampleRate);
 const left=reverb.getChannelData(0),right=reverb.getChannelData(1);
 for(let i=0;i<left.length;i++){
   const gain=Math.pow(1-i/left.length,3.7)*Math.min(1,i/1650);
   left[i]=(Math.random()*2-1)*gain;
   right[i]=(Math.random()*2-1)*gain;
 }
 space.buffer=reverb;
 master.gain.value=.001;
 dry.gain.value=.66;wet.gain.value=1.39;
 dry.connect(master);dry.connect(space);space.connect(wet);wet.connect(master);
 master.connect(ctx.destination);
 const chords=[[38,50,57,65,69],[36,48,55,64,67],[34,50,53,62,69],[41,48,57,65,72],
  [43,50,58,62,70],[38,50,57,65,69],[36,48,55,64,67],[33,52,57,61,69],
  [34,53,57,62,65],[36,48,55,64,67],[38,50,57,62,69],[38,50,57,64,69]];
 const tune=[76,74,72,74,77,76,74,73,74,72,69,74];
 const wave=ctx.createPeriodicWave(new Float32Array(8),new Float32Array([0,1,.19,.12,.058,.034,.018,.005]));
 function voice(note,start,volume,seconds,bell=false,attack=1.64){
   const level=ctx.createGain(),o=ctx.createOscillator();
   o.frequency.value=440*2**((note-69)/12);
   if(!bell)o.setPeriodicWave(wave);
   const a=level.gain;
   a.setValueAtTime(.00001,start);
   a.linearRampToValueAtTime(volume,start+(bell?.032:attack));
   a.exponentialRampToValueAtTime(bell?.0001:volume*.64,start+seconds*.7);
   a.exponentialRampToValueAtTime(.00001,start+seconds);
   o.connect(level);level.connect(dry);o.start(start);o.stop(start+seconds+.04);
   o.onended=()=>{o.disconnect();level.disconnect()};
 }
 let next=0,index=0,timer,tail;
 function compose(){
    if(next<ctx.currentTime)next=ctx.currentTime+.075;
    while(next<ctx.currentTime+1.8){
     chords[index].forEach((m,i)=>voice(m,next+i*.083,[.046,.033,.028,.023,.018][i],7.6));
     voice(tune[index],next+.35,.009,6,true);
     if(index%3===0)voice(tune[(index+1)%12],next+2.56,.008,5,true);
     next+=5.4;index=(index+1)%chords.length;
    }
 }
 let wanted=false;
 function arrange(){
   const playing=wanted&&ctx.state==='running';
   indicate(playing);
   if(playing&&!timer){compose();timer=setInterval(compose,800)}
   if(!playing&&timer){clearInterval(timer);timer=null}
 }
 ctx.onstatechange=arrange;
 function play(on){
   wanted=on;
   clearTimeout(tail);
   if(on&&ctx.state!=='running')ctx.resume().catch(()=>{});
   master.gain.cancelScheduledValues(ctx.currentTime);
   master.gain.setTargetAtTime(on?.74:.0001,ctx.currentTime,on?.44:.088);
   if(!on)tail=setTimeout(()=>ctx.suspend().catch(()=>{}),670);
   arrange();
 }
 // Answer the hour with a short antiphon using the same organ, impulse
 // response and master volume as the ambient score.
 play.strike=(hour,near)=>{
   if(!wanted||ctx.state!=='running')return;
   const chord=chords[(index+chords.length-1)%chords.length];
   const start=ctx.currentTime+.044;
   const volume=near?.064:.026;
   const phrase=hour%2?[1,2,3,4,2,3]:[2,3,4,3,1,2];
   phrase.forEach((step,i)=>voice(chord[step]+(i===5?12:0),start+i*.427,volume*(i===5?.74:1),i<4?1.67:3.69,false,.079));
   voice(chord[0],start,volume*.93,5.17,false,.171);
   voice(chord[1],start+2.13,volume*.75,4.276,false,.106);
 };
 return play;
}
export function setupTools(api){
 const music=$('music'),screen=$('fullscreen'),pref='naiwa.museum.music';
 let play,enabled=true;
 try{enabled=localStorage.getItem(pref)!=='off'}catch{}
 const supported=!!(window.AudioContext||window.webkitAudioContext);
 music.hidden=!supported;
 function indicate(running){music.toggleAttribute('data-playing',running)}
 function label(){
   music.setAttribute('aria-pressed',String(enabled));
   music.title=enabled?'关闭圣乐':'开启圣乐';
   music.setAttribute('aria-label',music.title);
 }
 function sync(){
   label();
   if(!supported)return;
   try{
     const audible=enabled&&!document.hidden&&document.body.dataset.ready!=='failed';
     if(audible)play??=chapel(indicate);
     play?.(audible);
   }catch{indicate(false)}
 }
 function unlock(e){
   if(!enabled||document.hidden||music.contains(e.target)||music.hasAttribute('data-playing'))return;
   sync();
 }
 // Autoplay policy can leave resume() pending. The mute button must
 // remain usable while we wait for the first accepted user gesture.
 for(const event of ['pointerdown','keydown','touchend','click'])window.addEventListener(event,unlock,{passive:true});
 music.onclick=()=>{
   enabled=!enabled;
   try{localStorage.setItem(pref,enabled?'on':'off')}catch{}
   sync();announce(enabled?'圣乐已开启':'圣乐已关闭');
 };
 api.atmosphere.onTime(info=>{
   if(!info.organ||document.hidden||!enabled)return;
   const {x,z}=api.pos;
   const distance=Math.hypot(x+37.5,z-22);
   if(distance<=22)play?.strike(Math.floor(info.hour),distance<11);
 });
 document.addEventListener('visibilitychange',sync);
 api.renderer.domElement.addEventListener('webglcontextlost',sync,{once:true});
 label();
 // The reverb impulse and the audio driver can take longer to start than
 // the first frame. A gesture still unlocks audio synchronously, even if
 // the browser hasn't had its first idle period yet.
 if(supported&&enabled)requestAnimationFrame(()=>{
   const start=()=>{if(!play&&enabled&&!document.hidden)sync()};
   if(window.requestIdleCallback)window.requestIdleCallback(start,{timeout:850});
   else setTimeout(start,0);
 });
 const active=()=>document.fullscreenElement||document.webkitFullscreenElement;
 const update=()=>{
    screen.title=active()?'退出全屏':'全屏观展';
    screen.setAttribute('aria-label',screen.title);screen.innerHTML=ico(active()?'shrink':'expand');
 };
 document.addEventListener('fullscreenchange',update);document.addEventListener('webkitfullscreenchange',update);
 const root=document.documentElement,widen=root.requestFullscreen||root.webkitRequestFullscreen;
 const shrink=document.exitFullscreen||document.webkitExitFullscreen;
 if(!widen||!shrink)$$('.fs-control').forEach(b=>b.hidden=true);
 screen.onclick=async()=>{
   try{if(active())await shrink.call(document);else await widen.call(root)}
   catch{announce('当前窗口暂不支持全屏')}
 };
}
