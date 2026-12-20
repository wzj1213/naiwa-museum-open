import {$,asset,isModal,touch} from './base.js';
import {actions,actionFor,keyName,sector,directions} from './bindings.js';
import {atFountain} from './encounters.js';

const keys={ArrowUp:0,KeyW:0,ArrowRight:1,KeyD:1,ArrowDown:2,KeyS:2,ArrowLeft:3,KeyA:3};
const titles=Object.fromEntries(actions);

export function actionWheel({walkUI,pos,atmosphere},rite,channel){
 const menu=$('repertoire'),dial=$('act-dial'),core=$('act-center'),pointer=$('dial-pointer');
 const hint=$('act-help'),title=$('act-title'),state=$('act-state');
 const buttons=Object.fromEntries([...$('act-list').children].map(b=>[b.dataset.perform,b]));
 const locked=()=>document.pointerLockElement===$('world');
 let held=null,chosen=null,opened=0,cx,cy,radius,x=0,y=0,wasLocked=false,help,art,retry,subject;
 const items=Object.entries(buttons);
 const links=[$('act-clues'),$('edit-acts')];
 const marks=[];
 for(let i=0;i<16;i++){
   const angle=i*22.5;
   marks.push('<path transform="rotate('+angle+')" d="'+(i%4===0?'M0-249 4-235 0-222-4-235Z':i%2?'M0-238 1-234 0-230-1-234Z':'M0-240 3-234 0-228-3-234Z')+'"/>');
   if(i%4===2)marks.push('<path transform="rotate('+angle+')" d="M0-227V-74" stroke="currentColor" opacity=".58"/>');
 }
 $('dial-marks').innerHTML=marks.join('');
 function measure(){
   const rect=dial.getBoundingClientRect();
   cx=rect.left+rect.width/2;cy=rect.top+rect.height/2;radius=rect.width*.454;
   x=y=0;pointer.hidden=true;
 }
 function describe(){
   clearTimeout(retry);
   if(!menu.open)return;
   menu.toggleAttribute('data-held',!!held);
   const key=keyName(walkUI.bindings().wheel);
   const ready=chosen&&!buttons[chosen].disabled;
   title.textContent=chosen==='pray'&&subject?.returning?'回礼':chosen?titles[chosen]:'动作轮盘';
   const left=ready&&rite.waitTime(chosen);
   if(left){
     state.textContent='再等 '+Math.ceil(left)+' 秒';
     hint.textContent='动作还没结束，稍后可再选一次';
     retry=setTimeout(describe,Math.ceil((left-Math.ceil(left)+1)*1000)+10);
     return;
   }
   state.textContent=!chosen?'取消':!ready?'未对准':held?'松开 '+key:touch.matches?'轻点使用':'点击使用';
   hint.textContent=help[chosen]||(touch.matches?'轻点选择动作，点圆心取消':held?'移向表情，松开 '+key+' 使用':'点击选择，或按住 '+key+' 滑向表情后松开');
 }
 function select(id){
   if(id===chosen)return;
   chosen=id;
   for(const [key,b] of items)b.classList.toggle('chosen',chosen===key);
   dial.dataset.choice=chosen||'';
   if(chosen)$('wedge').setAttribute('transform','rotate('+directions.indexOf(id)*90+')');
   dial.classList.toggle('lit',!!chosen&&!buttons[chosen].disabled);
   describe();
 }
 function pointerAt(dx,dy,relative){
   let id;
   if(relative){
     // Raw movement while pointer locked has no useful clientX/clientY.
     // A short flick reaches the segment without crossing the full wheel.
     const limit=held?radius*.83:Math.max(innerWidth,innerHeight);
     x=Math.max(5-cx,Math.min(innerWidth-cx-5,x+dx));
     y=Math.max(5-cy,Math.min(innerHeight-cy-5,y+dy));
     const scale=Math.min(1,limit/Math.max(.001,Math.hypot(x,y)));
     x*=scale;y*=scale;
     pointer.hidden=false;
     pointer.style.transform='translate3d('+(cx+x)+'px,'+(cy+y)+'px,0)';
     id=sector(x,y,held?Math.min(20,radius*.162):radius*.322,held?Infinity:radius*1.05);
   }else{
     pointer.hidden=true;
     id=sector(dx-cx,dy-cy,radius*.322,radius*1.05);
   }
   select(id);
 }
 function perform(id){
   if(!menu.open)return;
   if(id&&(buttons[id].disabled||rite.waitTime(id))){select(id);return}
   menu.close();
   if(id)rite.perform(id,subject);
 }
 function open(code){
   if(isModal()||document.hidden)return;
   walkUI.beginWheel();
   wasLocked=locked();held=code||null;opened=performance.now();
   const focus=rite.target(),live=channel.counts.phase==='live';
   subject=focus;
   buttons.pray.disabled=!focus;
   buttons.pray.querySelector('span').firstChild.textContent=focus?.returning?'回礼':'膜拜';
   buttons.pray.setAttribute('aria-label',focus?.label||'膜拜');
   help={
     pray:focus?.recipient?focus.label+(focus.returning?'，一起点亮光环':'，等对方回礼'):
       focus?'向《'+$('prayer-site').textContent+'》行礼':live?'走近并对准一位访客或一件藏品':'走近藏品，把它对准画面中央后再膜拜',
     wave:atFountain(pos,atmosphere.hours.nocturne)?'向金像招手，抬头看看星空':live?'附近 3 人在 8 秒内招手，星光会连起来':'夜晚在天泉花园向金像招手，试试会发生什么',
     sign:walkUI.portrait.active||(walkUI.third&&Math.cos(walkUI.view.yaw-pos.yaw)<-.6)?'抬起下巴，摆出一上一下的手势':
       touch.matches?(walkUI.third?'轻点自己的奶蛙，看看正面的手势':'切到第三人称，轻点自己看正面'):'选好动作后，按 Shift + N 看正面',
     laugh:live?(walkUI.exterior?'':'低头看肚皮。')+'附近 3 人在 5 秒内大笑，笑声会传染':
       walkUI.exterior?'捧住肚子，放声大笑':'笑起来时，低头看看自己的双手'
   };
   if(!art){
     art=new Image();
     art.onload=()=>{
       dial.style.setProperty('--portraits','url("'+art.src+'")');
       dial.classList.add('illustrated');
     };
     art.onerror=()=>{art=null};
     art.src=asset('wheel');
   }
   chosen=undefined;
   menu.showModal();core.focus({preventScroll:true});
   measure();select(null);describe();
 }
 function cancel(){if(menu.open)menu.close()}
 function steer(e){
   if(!menu.open||e.movementX===0&&e.movementY===0&&held)return;
   if(locked()||held)pointerAt(e.movementX,e.movementY,true);
   else pointerAt(e.clientX,e.clientY,false);
 }
 document.addEventListener('mousemove',steer);
 dial.addEventListener('pointermove',e=>{
   if(e.pointerType!=='mouse')pointerAt(e.clientX,e.clientY,false);
 });
 dial.addEventListener('pointerdown',e=>{
   if(e.pointerType!=='mouse'){
     dial.setPointerCapture(e.pointerId);
     pointerAt(e.clientX,e.clientY,false);
   }
 });
 dial.addEventListener('pointercancel',()=>select(null));
 menu.addEventListener('click',e=>{
   if(held&&e.detail){perform(chosen);return}
   if(e.target===menu){cancel();return}
   if(!dial.contains(e.target))return;
   if(!e.detail){perform(e.target.closest('[data-perform]')?.dataset.perform);return}
   perform(sector(e.clientX-cx,e.clientY-cy,radius*.322,radius*1.05));
 });
 document.addEventListener('click',e=>{
   if(!menu.open||!locked()||!e.detail)return;
   e.stopPropagation();e.preventDefault();
   const link=document.elementFromPoint(cx+x,cy+y)?.closest('button');
   if(!held&&links.includes(link))link.click();
   else perform(chosen);
 },true);
 document.addEventListener('contextmenu',e=>{
   if(menu.open){e.preventDefault();e.stopPropagation();cancel()}
 },true);
 document.addEventListener('keydown',e=>{
   if(!menu.open||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
   const code=e.code,action=actionFor(walkUI.bindings(),code);
   if(code==='Tab')return;
   if(links.includes(e.target)&&(code==='Enter'||code==='Space'))return;
   if(!action&&!Object.hasOwn(keys,code)&&!['Escape','Space','Enter'].includes(code))return;
   e.stopPropagation();e.preventDefault();
   if(e.repeat)return;
   if(code==='Escape'||action==='wheel')cancel();
   else if(action)perform(action);
   else if(Object.hasOwn(keys,code)){
     pointer.hidden=true;core.focus({preventScroll:true});select(directions[keys[code]]);
   }else perform(chosen);
 },true);
 document.addEventListener('keyup',e=>{
   if(!menu.open||!held||e.code!==held)return;
   e.preventDefault();e.stopPropagation();
   held=null;describe();
   if(chosen||performance.now()-opened>=260)perform(chosen);
 },true);
 menu.addEventListener('focusin',e=>{
   if(help)select(e.target.dataset.perform||null);
 });
 menu.addEventListener('close',()=>{
   if(!menu.open){clearTimeout(retry);held=null;pointer.hidden=true;select(null)}
 });
 window.addEventListener('blur',cancel);
 window.addEventListener('resize',()=>{if(menu.open){measure();select(null)}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
 document.addEventListener('pointerlockchange',()=>{if(wasLocked&&!locked())cancel()});
 $('edit-acts').onclick=()=>{menu.close();$('help').click();$('tab-actions').click()};
 return open;
}
