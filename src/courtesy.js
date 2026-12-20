import {$,isModal,touch,reduce,withdraw} from './base.js';
import {avatarName,memberNo,HOMAGE,inBowRange,facingVisitor,prayerRanges} from './protocol.js';
import {aimedVisitor,exchanges,replySeconds,haloSeconds,turnToVisitor} from './homage.js';
import {keyName} from './bindings.js';

export const expiredReply='回礼时间已过，可以重新向对方膜拜';

// Use the existing action and camera controls. Incoming bows can suggest a
// direction, but never steer a viewer or trigger a reaction on their behalf.
export function courtesy(api,getChannel,audio){
 const {walkUI:walk,camera,pos,request}=api,book=exchanges();
 const card=$('courtesy'),headline=$('courtesy-title'),line=$('courtesy-note');
 const seconds=$('courtesy-seconds'),hand=$('courtesy-hand');
 const now=()=>performance.now()*.001;
 const range=()=>prayerRanges[walk.prayerRange()].visitor;
 let sent=null,pair=null,last='',nextCheck=0,wakeup;
 const id=()=>getChannel()?.counts.id;
 // The gallery partitions are static. A level head turn or an animated
 // bow need not walk every obstacle again on every frame.
 const rays=new WeakMap();
 function visible(a,b){
   let ray=rays.get(a);
   if(!ray){ray={};rays.set(a,ray)}
   if(ray.level!==pos.level||ray.x!==a.x||ray.z!==a.z||ray.tx!==b.x||ray.tz!==b.z){
     ray.level=pos.level;ray.x=a.x;ray.z=a.z;ray.tx=b.x;ray.tz=b.z;
     ray.clear=walk.visibleBetween(a,b);
   }
   return ray.clear;
 }
 function target(){
   const net=getChannel();
   if(!net?.peers.size||net.counts.phase!=='live'||walk.portrait.active||walk.guiding())return null;
   const peer=aimedVisitor(pos,camera.position,walk.view.yaw,walk.view.pitch,
     net.peers.values(),range(),visible,!walk.third||walk.visibility<.45);
   if(!peer)return null;
   const incoming=book.incoming(id(),now(),peer.id);
   const returning=incoming?.from===peer.id;
   const title=avatarName(peer.id);
   return {code:HOMAGE,recipient:peer.id,x:peer.x,z:peer.z,returning,title,
     label:returning?'向'+title+'回礼':'膜拜'+title};
 }
 function observe(from,to,at,point){
   const net=getChannel(),self=id(),t=now();
   if(!net||net.counts.phase!=='live')return;
   const other=to===self?pos:net.peers.get(to)?.into;
   if(!inBowRange(point,other)||!walk.visibleBetween(point,other)||
      !facingVisitor(point,other))return;
   const entry=book.observe(from,to,at,t);
   if(!entry)return;
   if(from===self||to===self){
     withdraw(expiredReply);
     if(entry.paired){
       pair={id:from===self?to:from,at:entry.at};sent=null;
       if(!document.hidden&&!isModal())audio.signal('mutual');
     }else if(from===self)sent=entry;
   }
   nextCheck=0;request();
 }
 function direction(peer){
   const source=peer.into;
   if(!visible(pos,source))return '走到对方面前';
   if(Math.hypot(pos.x-source.x,pos.z-source.z)<1.08)return '稍微后退';
   if(!inBowRange(pos,source,range()))return '走到 '+range()+' 米内';
   const dx=source.x-camera.position.x,dz=source.z-camera.position.z;
   const turn=turnToVisitor(camera.position,walk.view.yaw,source);
   if(turn)return turn;
   const y=.97+(peer.seat?.347:0)+(source.lift||0);
   return Math.atan2(y-camera.position.y,Math.hypot(dx,dz))>walk.view.pitch?'稍微抬头':'稍微低头';
 }
 function hide(){
   if(!card.hidden){card.hidden=true;clearTimeout(wakeup)}
   last='';
 }
 function display(kind,who,title,note,left=0){
   const value=left?Math.ceil(left):0;
   const key=[kind,who,note,value].join('/');
   if(last===key)return;
   last=key;
   if(headline.textContent!==title)headline.textContent=title;
   if(line.textContent!==note)line.textContent=note;
   card.dataset.kind=kind;card.hidden=false;
   seconds.hidden=!left;
   if(left){
     seconds.textContent=value;
     hand.style.strokeDashoffset=String(100*(1-value/replySeconds));
   }
   // The museum stops its idle renders in reduced-motion mode. A single
   // wake-up per tick is enough to expire the invitation and its label.
   clearTimeout(wakeup);
   if(reduce.matches){
     const delay=left?left-value+1:haloSeconds-(now()-pair.at);
     wakeup=setTimeout(()=>{nextCheck=0;request()},Math.max(20,delay*1000+12));
   }
 }
 function draw(t,focus,wait){
   if(t<nextCheck&&!reduce.matches)return;
   nextCheck=t+.08;
   book.prune(t);
   const net=getChannel();
   if(pair&&t-pair.at>=haloSeconds)pair=null;
   if(sent&&t-sent.at>=replySeconds)sent=null;
   if(!net||net.counts.phase!=='live'||walk.portrait.active||isModal()||document.hidden){hide();return}
   const incoming=book.incoming(id(),t,focus?.recipient);
   // Keep the rings lit but make room for the next guest in a crowd.
   if(pair&&(!incoming||t-pair.at<1.4&&focus?.recipient!==incoming.from)){
     display('pair',pair.id,'双蛙互拜','你和'+avatarName(pair.id)+'，今日互相保佑。');return;
   }
   const peer=incoming&&net.peers.get(incoming.from);
   if(peer){
     const aimed=focus?.recipient===peer.id;
     const press=touch.matches?'轻点「回礼」':'按 '+keyName(walk.bindings().pray)+' 回礼';
     const instruction=aimed?wait>0?'稍等 '+Math.ceil(wait)+' 秒再回礼':press+'，点亮双人光环':
       direction(peer)+'，对准后'+press;
     display('invited',peer.id,avatarName(peer.id)+'向你膜拜',instruction,replySeconds-(t-incoming.at));
   }else if(sent){
     display('sent',sent.to,'已向'+avatarName(sent.to)+'膜拜','对方回礼后，你们的光环会一起亮起',replySeconds-(t-sent.at));
   }else hide();
 }
 function forget(peer){
   book.forget(peer);
   if(sent?.to===peer)sent=null;
   if(pair?.id===peer)pair=null;
   nextCheck=0;
 }
 function reset(){sent=pair=null;book.reset();nextCheck=0;hide()}
 return {target,observe,draw,forget,reset,glow:book.glow,
   a11y:guest=>guest.label+' · 编号 '+memberNo(guest.recipient)};
}
