import {$,isModal,touch,ico} from './base.js';
import {SITES,WAVE,isPrayer,hallOf,avatarName} from './protocol.js';
import {atFountain,closeBy,encounters,hallKey,stamps} from './encounters.js';
import {journal} from './journal.js';
import {wonders} from './wonders.js';

const now=()=>performance.now()*.001;
export function festivities(api,rite,getChannel){
 const {pos,atmosphere,walkUI}=api;
 const book=journal(api),fx=wonders(api),rounds=encounters(pos);
 const hints=new Map();
 let previousHall=hallOf(pos.x,pos.z,pos.level),opening=now(),lastHint=-100,starAt=-100,reminded=-1;
 const localId=()=>getChannel()?.counts.id||0;
 function hint(id,title,description,symbol,delay=25,force=false){
   if(document.hidden||isModal()||walkUI.portrait.group||!$('courtesy').hidden||$('museum').classList.contains('hidden-hud'))return;
   const t=now();
   if(t-(hints.get(id)??-Infinity)<delay||!force&&(t-lastHint<5||!$('discovery').hidden))return;
   if(force&&t-book.lastAward<1.8)return;
   hints.set(id,t);lastHint=t;book.notify(title,description,ico(symbol));
   return true;
 }
 function shortcut(action){
   const label=action==='wave'?'招手':action==='pray'?'膜拜':'大笑';
   if(touch.matches)return action==='pray'?'点「膜拜」':'点右下角笑脸，选「'+label+'」';
   return '按 '+document.querySelector('[data-key="'+action+'"]').textContent+' '+label;
 }
 function gesture(id,action,point,at,t,self=false){
   if(isPrayer(action)){
     if(self)book.award(hallKey(SITES[action-1].hall));
     return;
   }
   if(document.hidden||isModal()||walkUI.portrait.group)return;
   const night=atFountain(point,atmosphere.hours.nocturne);
   if(action===WAVE&&night&&closeBy(pos,point)&&t-starAt>=14){
     starAt=t;fx.constellation(t);rite.audio.signal('stars');
     book.award('stars','天泉星语','抬头看，金环上方出现了奶蛙座');
   }
   if(getChannel()?.counts.phase!=='live')return;
   const state=rounds.observe(id,action,point,at,t);
   if(!state)return;
   const {actors,kind,needed,ready}=state;
   const laughing=kind==='laugh',title=laughing?'笑声传染':'招手接力';
   if(!ready){
     if(t-starAt<4||!needed)return;
     const joined=actors.some(p=>p.id===localId());
     if(!joined&&!laughing&&actors.length===1){
       hint('wave1',avatarName(id)+' 朝你招了招手',shortcut('wave')+'，再来 2 人就能接力','hand-wave',3,true);
       return;
     }
     const label=laughing?'人正在笑':'人已招手';
     const line=actors.length+' '+label+'，还差 '+needed+' 人';
     const verb=joined?(laughing?'让附近的访客在 5 秒内跟上':'让附近的访客在 8 秒内接上'):shortcut(kind)+'，加入他们';
     hint(kind+actors.length,line,verb,laughing?'frog-smile':'hand-wave',2,true);
     return;
   }
   if(laughing){
     const members=[];
     const delay=p=>.14+Math.hypot(actors[0].x-p.x,actors[0].z-p.z)*.078;
     for(const p of getChannel().peers.values()){
       if(!closeBy(pos,p.into)||!actors.some(q=>closeBy(p.into,q,8)))continue;
       members.push(p);
       if(!actors.some(q=>q.id===p.id))p.echoAt=t+delay(p);
     }
     const at=t+delay(pos);
     if(!actors.some(q=>q.id===localId()))rite.echo(at);
     if(walkUI.exterior)members.push(pos);
     fx.laugh(members,t);rite.audio.signal(kind,at);
     book.award(kind,title,'这间展厅没忍住');
   }else{
     fx.relay(actors,t);rite.audio.signal(kind);
     book.award(kind,title+'成功','三次招手，连成一条星路');
   }
 }
 function prayer(code,voices,t){
   if(document.hidden||isModal()||walkUI.portrait.group)return;
   const site=rounds.miracle(code,voices,t);
   if(site){
     fx.miracle(site,t);rite.audio.signal('miracle');
     book.award('miracle','圣光降临',voices+' 人向同一件作品行礼');
   }else if(voices>=2&&voices<5&&(rite.focus?.code===code||rite.action===code)){
     hint('witness'+voices,'已有 '+voices+' 人膜拜，还差 '+(5-voices)+' 人',
       rite.bowing?'等附近的访客一起唤起圣光':shortcut('pray')+'，一起唤起圣光','prayer',3,true);
   }
 }
 function time(info){
   const t=now(),hall=hallOf(pos.x,pos.z,pos.level);
   if(hall!==previousHall){previousHall=hall;rounds.reset()}
   if(document.hidden||isModal()&&!$('passport').open)return;
   if(info.ring){
     rite.audio.bell(Math.floor(info.hour/6));
     book.award('bell',info.bell+'响起',info.label+' · '+info.phase);
     lastHint=t;return;
   }
   if(isModal()||walkUI.portrait.active||t-opening<4||t-lastHint<5||!$('discovery').hidden||rite.bowing||walkUI.guiding())return;
   if(hall===16&&info.organ&&$('music').hasAttribute('data-playing')){
     if(hint('organ','圣乐阶厅 · 整点奏鸣','听，七个声部在楼梯间回响。','bell-sign',115))return;
   }
   if(info.remaining<=10&&reminded!==info.strike){
     if(hint('bell','钟楼即将报时','再过 '+info.remaining+' 秒，听一听'+info.next+'。','bell-sign',60))reminded=info.strike;
     return;
   }
   if(t-Math.max(lastHint,book.lastAward)<18)return;
   if(t-opening<20&&!hints.has('welcome')&&book.collection.count===0){
     const open=touch.matches?'点上方书本':document.pointerLockElement?'按 Esc 后点手札':'打开手札';
     hint('welcome','巡礼手札 · '+stamps.length+' 枚印章','每厅膜拜一次可盖章。'+open+'查看奇遇。','book-sign');
     return;
   }
   if(hall===3&&!hints.has('ascent')&&!book.collection.has(hallKey(13))){
     if(hint('ascent','沿弧梯上楼','礼堂两端通往二层，回廊能看见天使的正脸。','book-sign'))return;
   }
   if(hall===16&&!hints.has('pipes')){
     const left=Math.max(1,Math.ceil((1-info.hour%1)*30));
     if(hint('pipes','西阶厅的管风琴','再过 '+left+' 秒奏响。'+($('music').hasAttribute('data-playing')?'在弧梯上听一听。':'打开圣乐即可聆听。'),'bell-sign'))return;
   }
   if(hall===4&&info.nocturne&&t-starAt>18&&!book.collection.has('stars')){
     const near=atFountain(pos,true);
     if(hint(near?'water':'look','星星藏在金环上方',near?shortcut('wave')+'，试着唤醒奶蛙座':'走到池边，面向金像招手。','moon',90))return;
   }else if(hall===4&&!info.nocturne&&!book.collection.has('stars')){
     if(hint('daylight','升天之泉 · 夜访提示','馆内 20:00 后向金像招手，星空会回应你。','moon',120))return;
   }else if(info.nocturne&&!book.collection.has('stars')){
     if(hint('night','夜游 · 天泉花园','在「手札」里点「去池边」，向金像招手。','moon',300))return;
   }
   if(getChannel()?.counts.phase==='live'){
     const near=[...getChannel().peers.values()].filter(p=>closeBy(pos,p.into));
     if(near.length>=4&&rite.focus&&!rite.focus.recipient&&!book.collection.has('miracle')){
       if(hint('miracle','凑够 5 人，可以唤起圣光','对准同一件作品，4 秒内一起膜拜。','prayer',130))return;
     }
     if(near.length>=2&&!book.collection.has('laugh')){
       if(hint('laugh','三人就能传染笑声',shortcut('laugh')+'，让另外两人在 5 秒内跟上。','frog-smile',130))return;
     }
     if(near.length>=2&&!book.collection.has('wave')){
       if(hint('wave','招手接力',shortcut('wave')+'，让另外两人在 8 秒内接上。','hand-wave',130))return;
     }
     if(near.some(p=>closeBy(pos,p.into,4))&&
       hint('homage','对准身边的奶蛙，试试互拜',shortcut('pray')+'，对方在 8 秒内回礼会一起亮起光环','prayer',240))return;
     if(near.some(p=>closeBy(pos,p.into,8))&&!book.collection.has('photo')){
       hint('photo','有人在你身边','打开「同游」拍一张集体合照。','camera-symbol',150);
     }
   }
 }
 atmosphere.onTime(time);
 return {book,fx,prayer,
   own(action){const t=now();gesture(localId(),action,pos,t,t,true)},
   remote(p,next){gesture(next.id,next.action,next,p.since,now())},
   leave(id){rounds.forget(id)},reset:rounds.reset,
   draw:t=>fx.draw(t)};
}
