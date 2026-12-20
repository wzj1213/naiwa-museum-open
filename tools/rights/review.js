'use strict';
const id=name=>document.getElementById(name);
const all=JSON.parse(id('data').textContent);
id('data').remove();
const library=id('library'),query=id('query'),rows=id('rows'),plate=id('plate');
const audio=document.querySelector('audio'),mobile=matchMedia('(max-width:780px)');
const tabs=[...document.querySelectorAll('[data-state]')];
const mediaState=item=>item.terms?'recorded':'pending';
const wording=item=>item.terms?'有许可记录':'待确认';
const scope=item=>{
 if(item.terms)return '上游标注 '+item.terms+'。保留相关署名与许可，核对适用版本及其他权利。';
 if(item.kind==='音频')return '核实录音权利人、节选和随游戏再分发的许可。';
 if(item.kind==='三维模型')return '核实模型、预览、网格修整及合并版本的展示和再分发许可。';
 return '核实作品署名、展出、改编与随游戏再分发的许可。'+
  (item.paths.some(f=>f.startsWith('art/editions/'))?'同时核对重绘版。':'');
};
const outLink=(label,url)=>{
 const a=document.createElement('a');
 a.href=url;a.rel='noopener noreferrer';a.target='_blank';a.textContent=label;
 a.insertAdjacentHTML('beforeend','<svg aria-hidden="true"><use href="#external"/></svg>');
 return a;
};
const libraries=[...new Set(all.map(item=>item.library))].sort();
for(const name of libraries)library.add(new Option(name,name));
const states={all:all.length,pending:all.filter(x=>!x.terms).length,recorded:all.filter(x=>x.terms).length};
id('totals').textContent='按来源共 '+states.all+' 项，含异本、模型及笑声音轨。其中 '+states.pending+' 项待确认，'+states.recorded+' 项有上游许可记录。';
for(const item of all){
 item.search=[item.label,item.title,item.id,item.credit,item.location,item.kind,item.library,...item.paths].join(' ').toLowerCase();
}
let statusFilter='pending',results=[],current=0,selectedRow=null;
const fmt=n=>String(n).padStart(3,'0');
const buttons=all.map(item=>{
 const b=document.createElement('button');
 b.className='row';
 b.innerHTML='<span class="thumb"></span><span><b></b><small></small></span><svg aria-hidden="true"><use href="#arrow"/></svg>';
 const slot=b.querySelector('.thumb');
 if(item.kind==='音频')slot.innerHTML='<svg aria-hidden="true"><use href="#music"/></svg>';
 else{
   const img=new Image();
   img.loading='lazy';img.alt='';img.src=item.preview;slot.append(img);
 }
 b.querySelector('b').textContent=item.label;
 b.querySelector('small').textContent=item.library+' · '+(item.kind==='三维模型'?item.kind:item.id);
 b.title=item.label+' · '+wording(item);
 b.onclick=()=>{
   select(results.indexOf(item),true);
   if(mobile.matches){
     document.body.classList.add('open');
     id('back').focus({preventScroll:true});
   }
 };
 return b;
});
function select(index,keepView=false){
 if(index<0||index>=results.length)return;
 current=index;
 const item=results[index],sound=item.kind==='音频';
 const row=rows.children[index];
 selectedRow?.removeAttribute('aria-current');
 selectedRow=row;
 row.setAttribute('aria-current','true');
 if(!keepView)row.scrollIntoView({block:'nearest'});
 id('prev').disabled=!index;
 id('next').disabled=index===results.length-1;
 id('folio').textContent=fmt(index+1)+' / '+fmt(results.length);
 id('title').textContent=item.label;
 id('place').textContent=item.location+'　  '+item.id;
 id('state').textContent=wording(item);
 id('state').classList.toggle('recorded',!!item.terms);
 id('original').textContent=item.title;
 id('rights').textContent=scope(item);
 const credit=id('credit');
 credit.replaceChildren(outLink(item.credit,item.url));
 if(item.image&&item.image!==item.url)credit.append(outLink('查看原图',item.image));
 id('paths').replaceChildren(...item.paths.map(path=>{
   const code=document.createElement('code');
   code.textContent=path;return code;
 }));
 audio.pause();
 if(audio.hasAttribute('src')){audio.removeAttribute('src');audio.load()}
 audio.parentElement.hidden=!sound;plate.hidden=sound;
 if(sound)audio.src=item.preview;
 else{plate.src=item.preview;plate.alt=item.label+' · 预览'}
 document.querySelector('.record').scrollTop=0;
}
function filter(){
 const terms=query.value.trim().toLowerCase().split(/\s+/);
 const visible=all.map(item=>
   (!library.value||item.library===library.value)&&terms.every(word=>item.search.includes(word)));
 for(const button of tabs){
   const state=button.dataset.state;
   button.setAttribute('aria-pressed',String(statusFilter===state));
   button.querySelector('span').textContent=all.filter((item,i)=>visible[i]&&(state==='all'||mediaState(item)===state)).length;
 }
 const matched=all.map((item,i)=>visible[i]&&(statusFilter==='all'||statusFilter===mediaState(item)));
 results=all.filter((_,i)=>matched[i]);
 rows.replaceChildren(...buttons.filter((_,i)=>matched[i]));
 rows.scrollTop=0;
 id('reset').hidden=!query.value&&!library.value;
 document.querySelector('.empty').hidden=!!results.length;
 id('entry').hidden=!results.length;
 id('export').disabled=!results.length;
 id('found').textContent=results.length+' 项来源'+(statusFilter==='all'?'':' · '+(statusFilter==='pending'?'待确认':'有许可记录'));
 if(results.length)select(0,true);
 else audio.pause();
}
for(const tab of tabs)tab.onclick=()=>{statusFilter=tab.dataset.state;filter()};
query.addEventListener('input',filter);
library.onchange=()=>{
 if(library.value&&statusFilter!=='all'&&!all.some(item=>item.library===library.value&&mediaState(item)===statusFilter))
   statusFilter='all';
 filter();
};
id('clear').onclick=id('reset').onclick=()=>{
 query.value='';library.value='';statusFilter='pending';filter();query.focus();
};
id('about').setAttribute('aria-label','核对说明');
id('about').onclick=()=>id('help').showModal();
id('prev').onclick=()=>select(current-1);
id('next').onclick=()=>select(current+1);
id('back').onclick=()=>{
 document.body.classList.remove('open');audio.pause();
 rows.children[current]?.focus();
};
mobile.addEventListener('change',()=>document.body.classList.remove('open'));
document.addEventListener('keydown',event=>{
 if(id('help').open||event.metaKey||event.altKey||event.ctrlKey||event.target.matches('input,select,audio'))return;
 if(mobile.matches&&!document.body.classList.contains('open'))return;
 if(event.key==='Escape'&&mobile.matches){id('back').click();return}
 if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
   event.preventDefault();select(current+(event.key==='ArrowLeft'?-1:1));
 }
});
function cell(value){
 // Keep a supplied artwork title from becoming a spreadsheet formula.
 const s=String(value??'');
 return '"'+(/^[\s]*[=+\-@]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
}
id('export').onclick=()=>{
 const data=[['编号','展名或用途','展区','类别','记录状态','来源','署名','来源标题','来源地址','原文件地址','上游声明','核对范围','关联文件','跟进状态','授权依据','备注']];
 for(const item of results)data.push([item.id,item.label,item.location,item.kind,wording(item),item.library,item.credit,
   item.title,item.url,item.image,item.terms,scope(item),item.paths.join(' | '),'','','']);
 const csv='\ufeff'+data.map(line=>line.map(cell).join(',')).join('\r\n')+'\r\n';
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');
 a.href=url;a.download='馆藏授权核对-'+results.length+'项.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
};
filter();
