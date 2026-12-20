import {$,elem,ico,isModal,multiplayer,touch} from './base.js';
import {zones} from './layout.js';
import {album,discoveries,hallKey,poolside,stamps} from './encounters.js';

// Miniature line engravings, in the same order as the galleries.
const reliefs=[
 'M12 4q-5 0-5-1t5-1 5 1-5 1ZM10 11C5 11 5 8 1 7q1 10 9 11M14 11c5 0 5-3 9-4q-1 10-9 11M12 9l2 6-2 7-2-7Z',
 'M1 8l4 1 4-2 2 3-4 2-1 4-5 1M23 6l-4 1-2 4-4-1 2 4 4 1 4 4M12 1v4M8 3l1 2m7-2-1 2M12 16v5',
 'M12 3v18M12 12Q4 4 1 4q1 10 11 12M12 12q8-8 11-8-1 10-11 12M2 8l6 5m14-5-6 5M9 21h6',
 'M4 5h16q-1 10-8 10T4 5ZM12 15v6M7 21h10M7 8h10M12 9v4M10 11h4',
 'M12 5v14M8 21h8M3 14q9 8 18 0ZM2 12q3-11 10 0 7-11 10 0M8 5q4-7 8 0',
 'M4 21V10a8 8 0 0 1 16 0v11ZM8 21V10a4 4 0 0 1 8 0v11M2 12h6m8 0h6M12 1v5',
 'M12 21v-7q-7 2-6-4Q1 6 7 5q2-6 5-2 5-3 6 2 6 1 1 6 1 4-7 3ZM12 19l-8-3 4 4m4-1 8-3-4 4M9 8a3 3 0 1 1 6 0 3 3 0 1 1-6 0',
 'M12 22V3M12 18Q6 18 5 13L12 18q6 0 7-5ZM12 13Q6 13 6 8l6 5q6 0 6-5ZM12 8Q8 6 8 3l4 5q4-2 4-5',
 'M12 18Q5 10 12 3q7 7 0 15ZM12 18Q3 19 2 9q5 0 10 9t10-9q-5 0-10 9ZM3 21h18',
 'M1 16q4-13 13-8-7 0-6 6 3 6 14 1M1 20q3-3 6-1t6 0 8 0M13 2a4 4 0 1 0 7 5A4 4 0 0 0 13 2Z',
 'M5 6q-5 12 8 12a9 9 0 0 0 8-5A9 9 0 1 1 5 6ZM14 2l1.6 5.4L21 9l-5.4 1.6L14 16l-1.6-5.4L7 9l5.4-1.6Z',
 'M2 6l5 5 5-8 5 8 5-5-3 11H5ZM6 20h12M12 10l2 2-2 2-2-2Z',
 'M12 12a4 4 0 1 1 0-8 4 4 0 1 1 0 8ZM2 11q10 5 20 0l-3 7-7 4-7-4ZM7 14l5 8 5-8M12 14v8',
 'M2 20V9q5-9 10 0 5-9 10 0v11M12 9v11M1 20h22M2 14h20M5 14v6m4-6v6m6-6v6m4-6v6',
 'M2 17h20M4 21h16M6 17a6 6 0 1 1 12 0M12 3v4M5 5l2 3M2 10l3 2M19 5l-2 3M22 10l-3 2',
 'M7 3Q-4 15 16 22M17 3q11 12-9 19M5 8L3 4M5 12l6-4M7 16l-5-1M19 8l2-4M19 12l-6-4M17 16l5-1',
 'M3 21h18M4 17V7h3v10M8 17V4h3v13M13 17V1h3v16M17 17V7h3v10M2 18h20',
 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0ZM2 15L22 9M6 4q12 1 12 16M13 2L9 22M16 21Q3 9 7 4'
];
function imprint(art,number){
 const engraving=typeof art==='number'?
   '<path transform="translate(19 13) scale(1.42)" d="'+reliefs[art]+'"/>':
   '<use href="#'+art+'" x="19" y="19" width="34" height="34"/>';
 return '<svg class="imprint" viewBox="0 0 72 72" aria-hidden="true">'+
   '<circle cx="36" cy="36" r="33"/><circle cx="36" cy="36" r="29.7" stroke-dasharray="1 3" stroke-width="1"/>'+
   '<circle cx="36" cy="36" r="26.7" stroke-width=".65"/>'+engraving+
   (number?'<text x="36" y="56" text-anchor="middle">'+number+'</text>':'')+'</svg>';
}

export function journal(api){
 const page=$('passport'),trigger=$('journal'),ribbon=$('discovery');
 let storage;
 try{storage=localStorage}catch{}
 const collection=album(storage),items=new Map();
 const chapters=[$('chapter-halls'),$('chapter-events')],second=page.querySelector('.folio-events');
 const actions={laugh:'laugh',wave:'wave',miracle:'pray'};
 function link(node,key,label,go){
   const button=elem('button','folio-link',node);
   button.id='clue-'+key;
   button.innerHTML=label+ico('diagonal');
   button.onclick=()=>{page.close();go()};
 }
 function item(id,mark,node,name){
   node.innerHTML=mark;items.set(id,{node,name,mark});
   return node;
 }
 function build(){
   if(items.size)return;
   for(const [i,zone] of zones.entries()){
     const btn=item(hallKey(i),imprint(i,zone.roman),elem('button','hall-mark',$('hall-seals')),zone.name);
     elem('span','',btn).textContent=zone.name;
     btn.onclick=()=>{page.close();api.walkUI.routeTo(zone,zone.name)};
   }
   for(const [key,title,icon,hint] of discoveries){
     const row=item(key,imprint(icon),elem('div','event-mark',$('event-seals')),title);
     const label=elem('div','event-copy',row),head=elem('div','entry-head',label);
     elem('b','',head).textContent=title;
     if(key==='stars'){
       link(head,key,'去池边',()=>api.walkUI.routeTo(poolside,'升天之泉'));
     }else if(key!=='bell'){
       if(!multiplayer)elem('span','',head).textContent='多人同游';
       else if(key==='photo')link(head,key,'打开同游',()=>$('together').click());
       else link(head,key,'<span></span>动作',()=>$('acts').click());
     }
     elem('small','',label).textContent=hint;
   }
 }
 function update(){
   if(!page.open)return;
   if(!collection.persistent)page.querySelector('.folio-note').textContent='馆内一昼夜为 12 分钟。浏览器未允许保存，印章仅本次有效。';
   const n=collection.count;
   $('seal-total').textContent=n+' / '+stamps.length;
   const halls=zones.filter((_,i)=>collection.has(hallKey(i))).length;
   $('folio-rank').textContent=n===stamps.length?'金印守馆人 · 全印集齐':halls===zones.length?'全馆 '+zones.length+' 厅巡礼完成':halls?'已巡礼 '+halls+' 座展厅':'初访者';
   for(const [id,{node,name}] of items){
     const has=collection.has(id);
     node.classList.toggle('pressed',has);
     if(node.tagName==='BUTTON'){
       node.title='前往'+name+' · '+(has?'已盖章':'未盖章');
       node.setAttribute('aria-label',node.title);
     }else{
       node.querySelector('b').setAttribute('aria-label',name+(has?' · 已达成':' · 未达成'));
       if(actions[id]&&multiplayer){
         const key=document.querySelector('#act-list [data-key="'+actions[id]+'"]').textContent;
         $('clue-'+id).querySelector('span').textContent=touch.matches?'':key+' · ';
       }
     }
   }
 }
 let heard=-1;
 function clock(info){
   if(info.ring&&(!isModal()||page.open))heard=info.strike;
   if(!page.open)return;
   const stamp=info.phase+' '+info.label;
   if($('folio-clock').textContent!==stamp)$('folio-clock').textContent=stamp;
   const s=info.remaining;
   const label=heard===info.strike&&s>=177?info.bell+'响起':'距'+info.next+' '+(s>=60?Math.floor(s/60)+' 分 ':'')+String(s%60).padStart(2,'0')+' 秒';
   if($('bell-time').textContent!==label)$('bell-time').textContent=label;
 }
 let timer,lastAward=-Infinity;
 function notify(title,hint,art){
   if(document.hidden||isModal())return;
   clearTimeout(timer);
   ribbon.querySelector('i').innerHTML=art||ico('star');
   ribbon.querySelector('strong').textContent=title;ribbon.querySelector('span').textContent=hint;
   ribbon.hidden=false;
   timer=setTimeout(()=>{ribbon.hidden=true},3400);
 }
 function award(id,title,hint){
   const fresh=collection.earn(id);
   if(fresh){if(!page.open)trigger.classList.add('unread');update()}
   if(fresh||title){
     lastAward=performance.now()*.001;
     const i=id.startsWith('hall-')?Number(id.slice(5)):-1;
     const discovery=discoveries.find(r=>r[0]===id);
     const art=discovery?imprint(discovery[2]):imprint(i,zones[i].roman);
     const text=fresh?'手札盖章 · '+collection.count+' / '+stamps.length:'';
     const line=fresh&&collection.count===stamps.length?'全印集齐 · 金印守馆人':[hint,text].filter(Boolean).join('　');
     notify(title||discovery?.[1]||zones[i].name,line,art);
   }
   return fresh;
 }
 function markChapter(){
   if(!page.open||!chapters[0].offsetWidth)return;
   const event=second.offsetTop-page.scrollTop<page.clientHeight*.4||
     page.scrollTop+page.clientHeight>=page.scrollHeight-1;
   chapters.forEach((el,i)=>el.setAttribute('aria-current',i===+event?'location':'false'));
 }
 function showChapter(event){
   page.scrollTop=event?Math.max(0,second.offsetTop-chapters[0].offsetHeight-1):0;
   $(event?'events-title':'journal-title').focus({preventScroll:true});markChapter();
 }
 chapters.forEach((btn,i)=>btn.onclick=()=>showChapter(!!i));
 page.addEventListener('scroll',markChapter,{passive:true});
 function open(event=false){
   api.walkUI.interrupt();ribbon.hidden=true;
   trigger.classList.remove('unread');collection.refresh();build();
   page.showModal();
   clock(api.atmosphere.hours);update();showChapter(event);
 }
 trigger.onclick=()=>open();
 $('act-clues').onclick=()=>{$('repertoire').close();open(true)};
 page.addEventListener('click',e=>{
   if(e.target!==page)return;
   const r=page.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)page.close();
 });
 window.addEventListener('storage',e=>{if(e.storageArea===storage){collection.refresh();update()}});
 api.atmosphere.onTime(clock);
 return {award,notify,collection,get lastAward(){return lastAward}};
}
