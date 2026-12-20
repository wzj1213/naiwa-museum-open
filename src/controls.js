import {$,$$,ico,touch,reduce,clamp} from './base.js';
import {defaultReading,readingRanges,defaultPrayer,prayerRanges} from './protocol.js';
import {actions,commands,directions,actionKeys,keyName,restoreKeys,assignKey,actionFor} from './bindings.js';
import {normalDistance,closestDistance,furthestDistance} from './follow-view.js';

const storeKey='naiwa.museum.controls.v2';
const desktopHelp=[
 ['W A S D','前后左右行走'],['空格　/　Shift','跳跃，按住 Shift 冲刺'],['C　或　Ctrl','按住蹲下，松开站起'],['V　/　Esc','站立时切换环视，Esc 释放鼠标'],
 ['N','切换第一人称和第三人称'],['第三人称','站定环视可绕到正面，滚轮调远近'],['Shift + N','转到第三人称正面，再按一次返回背后'],['鼠标中键','第三人称时也可以点自己的奶蛙看正面'],['P　/　K','打开同游，拍摄 4K 照片'],['鼠标右键','环视时按住，拉近细看'],['拖动鼠标','光标模式下转头'],['点击地面','步行到落点'],['点击长凳　/　E','走到选中的位置坐下'],['X','就近坐下或起身，走动也可起身'],['B','切换合影视角，拖动旋转，坐下也可按 V'],['点击藏品　/　E','走近藏品后查看展签和原图'],
 ['方向键　/　Q Z','行走与转向，抬头或低头'],['M　/　G','导览地图与馆藏图录'],['左下时钟','查看时间流速、昼夜和下次钟声'],['手札','查看集章、奇遇和馆内钟点'],['H','隐藏或显示界面'],['Home','回到入口']
];
const touchHelp=[
 ['互拜','对准访客，轻点膜拜。8 秒内回礼，两人的光环会一起亮起'],
 ['视角','切换第一人称和第三人称'],['第三人称','滑动环视，轻点自己转到另一面，双指缩放'],
 ['左下时钟','轻点查看时间流速、昼夜和下次钟声'],['手札','查看集章、奇遇和馆内钟点'],
 ['动作','膜拜、招手、以下犯上或奶蛙大笑'],['膜拜','走近并对准藏品，轻点合掌行礼'],['同游','邀请好友、合影或会合'],['左下摇杆','自由行走，向外推远冲刺'],['右下方向键','点按跳跃，人物键切换蹲姿'],['单指滑动','转头与俯仰'],['轻点地面','走到指定位置'],['轻点长凳','走到凳边坐下，用摇杆或轻点起身'],['合影','在同游或长凳上轻点合影，滑动取景'],['轻点藏品','走近后阅读展签，放大原图'],['左上馆徽','回到中殿入口']
];
export function preferences(){
 const prefs={};
 const init={look:1,pace:1,reading:defaultReading,prayer:defaultPrayer,aim:true,gait:!reduce.matches,bells:true,third:false,distance:normalDistance};
 function restore(){
   let data;
   try{data=JSON.parse(localStorage.getItem(storeKey))}catch{}
   prefs.keys=restoreKeys(data?.keys);
   for(const [k,v] of Object.entries(init)){
     prefs[k]=typeof data?.[k]===typeof v?data[k]:v;
   }
   prefs.distance=clamp(prefs.distance,closestDistance,furthestDistance);
 }
 const specs=[['look-rate','look',100],['walk-rate','pace',100],['reading-range','reading',1],['prayer-range','prayer',1],['auto-aim','aim'],['footfall','gait'],['ritual-audio','bells'],['third-person','third']];
 const locked=typeof $('world').requestPointerLock==='function'&&!touch.matches;
 const dialog=$('instruction'),hint=$('key-hint'),choices=$('key-choices');
 const label=id=>commands.find(([name])=>name===id)[1];
 let editing=null;
 for(const id of directions){
   const [,name,symbol]=actions.find(a=>a[0]===id);
   const tile=document.createElement('button');
   tile.id=id==='pray'?'act-pray':id;tile.dataset.perform=id;
   tile.setAttribute('aria-label',name);
   tile.innerHTML='<i aria-hidden="true">'+ico(symbol)+'</i><span>'+name+'<kbd data-key="'+id+'"></kbd></span>';
   $('act-list').append(tile);
 }
 for(const [id,name,symbol] of commands){
   const row=document.createElement('button');
   row.id='bind-'+id;
   row.innerHTML=ico(symbol)+'<span>'+name+'</span><kbd data-key="'+id+'"></kbd>';
   row.setAttribute('aria-describedby','key-hint');
   row.onclick=()=>capture(id===editing?null:id);
   $('bindings').append(row);
 }
 for(const code of actionKeys){
   const b=document.createElement('button');
   b.textContent=keyName(code);b.dataset.code=code;
   b.onclick=()=>bind(code);
   choices.append(b);
 }
 function capture(id,message){
   editing=id;
   choices.hidden=!id;
   for(const [key] of commands)$('bind-'+key).setAttribute('aria-pressed',String(key===id));
   if(id){
     for(const b of choices.children){
       const used=actionFor(prefs.keys,b.dataset.code);
       b.setAttribute('aria-pressed',String(used===id));
       b.title=used?label(used):'';
     }
   }
   const tip=touch.matches?'轻点动作选择快捷键。':'点击动作后按新键，重复的快捷键会互换。';
   hint.textContent=message||(id?'为「'+label(id)+'」选择新键，按 Esc 取消。':tip);
 }
 function bind(code){
   const id=editing;
   if(!id)return;
   const other=actionFor(prefs.keys,code);
   if(!assignKey(prefs.keys,id,code)){
     hint.textContent='这个键不可用，请选择下方的字母或数字。';
     return;
   }
   commit();
   const changed=other&&other!==id;
   capture(null,changed?'已互换　'+label(id)+' '+keyName(code)+'　·　'+label(other)+' '+keyName(prefs.keys[other]):label(id)+'已设为 '+keyName(code));
   $('bind-'+id).focus({preventScroll:true});
 }
 dialog.addEventListener('keydown',e=>{
   if(!editing||e.metaKey||e.altKey||e.ctrlKey||e.isComposing)return;
   if(['Tab','Enter','Space'].includes(e.code))return;
   e.preventDefault();
   if(e.repeat)return;
   if(e.code==='Escape')capture(null);
   else bind(e.code);
 });
 dialog.addEventListener('cancel',e=>{if(editing){e.preventDefault();capture(null)}});
 dialog.addEventListener('focusin',e=>{if(editing&&!e.target.closest('#bindings,#key-choices'))capture(null)});
 function tab(acts){
   capture(null);
   $('tab-walk').setAttribute('aria-pressed',String(!acts));
   $('tab-actions').setAttribute('aria-pressed',String(acts));
   $('walk-settings').hidden=acts;$('act-settings').hidden=!acts;
   $('reset-walk').textContent=acts?'重置动作设置':'恢复默认';
   dialog.querySelector('details').open=false;
   dialog.scrollTop=0;
 }
 $('tab-walk').onclick=()=>tab(false);
 $('tab-actions').onclick=()=>tab(true);
 function reflect(){
   $('auto-row').hidden=!locked;
   $('perspective').setAttribute('aria-pressed',String(prefs.third));
   $('perspective').title=(prefs.third?'切到第一人称':'切到第三人称')+' · N';
   $('view-hint').textContent=touch.matches?'站定后滑动环视，轻点自己切到正面，双指缩放。':'按 Shift + N 或鼠标中键看正面，再按一次返回。滚轮调远近。';
   for(const [id,key,scale] of specs){
     const input=$(id);
     if(input.type==='range'){
       input.value=String(Math.round(scale*prefs[key]));
       prefs[key]=Number(input.value)/scale;
       let text=input.value+'%';
       let value=text;
       if(key==='reading'||key==='prayer'){
         const {name,picture,sculpture,visitor}=(key==='reading'?readingRanges:prayerRanges)[prefs[key]];
         text=name;
         value='画作 '+picture+' 米 · 雕塑距基座或池边 '+sculpture+' 米'+(visitor?' · 访客 '+visitor+' 米':'');
         $(key+'-hint').textContent=value;
       }
       input.nextElementSibling.value=text;
       input.setAttribute('aria-valuetext',value);
       input.style.setProperty('--progress',100*(Number(input.value)-Number(input.min))/(Number(input.max)-Number(input.min))+'%');
     }else input.checked=prefs[key];
   }
   for(const el of $$('[data-key]')){
     const id=el.dataset.key,key=keyName(prefs.keys[id]);
     el.textContent=key;
     if(el.parentElement.id==='bind-'+id)el.parentElement.setAttribute('aria-label','更改'+label(id)+'快捷键，当前为 '+key);
   }
   const key=id=>keyName(prefs.keys[id]);
   for(const b of $('act-list').children)b.setAttribute('aria-keyshortcuts',key(b.dataset.perform));
   $('acts').title='动作轮盘 · '+key('wheel');
   $('acts').setAttribute('aria-keyshortcuts',key('wheel'));
   const guide=desktopHelp.slice();
   guide.splice(4,0,[key('wheel'),'轻按打开动作轮盘，或按住划向表情后松开'],[key('pray'),'对准藏品或访客膜拜。8 秒内回礼，两人的光环会一起亮起'],[key('wave')+' / '+key('sign')+' / '+key('laugh'),'招手、以下犯上、奶蛙大笑']);
   $('manual').innerHTML=(touch.matches?touchHelp:guide).map(([title,desc])=>'<p><b>'+title+'</b><span>'+desc+'</span></p>').join('');
   $('world').setAttribute('aria-label','三维博物馆。按 W A S D 移动，空格跳跃，Shift 冲刺，C 蹲下，鼠标环视，N 切换视角，Esc 释放鼠标，'+commands.map(([id,name])=>key(id)+' '+name).join('，')+'，P 同游。');
   $('guidance').innerHTML='<kbd>W A S D</kbd> 行走 <i></i> '+(locked?(prefs.aim?'移动鼠标环视':'<kbd>V</kbd> 鼠标环视'):'拖动转向')+' <i></i> <kbd>空格</kbd> 跳跃';
 }
 function save(){
   try{localStorage.setItem(storeKey,JSON.stringify(prefs))}catch{}
 }
 function commit(){reflect();save()}
 for(const [id,key,scale] of specs){
   const input=$(id);
   input.oninput=()=>{
     prefs[key]=input.type==='range'?clamp(+input.value,+input.min,+input.max)/scale:input.checked;
     commit();
   };
 }
 $('reset-walk').onclick=()=>{
   if(!$('act-settings').hidden){
     Object.assign(prefs,{keys:restoreKeys(),prayer:init.prayer,bells:init.bells});
     capture(null,'已恢复默认快捷键、膜拜距离和动作音效。');
   }else{
     const {prayer,bells,...walk}=init;
     Object.assign(prefs,walk);
   }
   commit();
 };
 dialog.addEventListener('close',()=>{capture(null);dialog.querySelector('details').open=false});
 restore();reflect();capture(null);
 return {prefs,save};
}
