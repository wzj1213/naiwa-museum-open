import {$,$$,elem,picture,ico,num,isModal} from './base.js';
import {loupe} from './loupe.js';
import editions from './editions.json' with {type:'json'};
import {works,halls} from './collection.js';
import {bookmarkKey,savedWorks,exhibitLink} from './bookmarks.js';
import credits from './credits.json';
import made from './materials.json';
import surfaces from './finishes.json';
import {exhibits} from './palace.js';
import {sculptureStudy} from './studio.js';
import {setupTools} from './music.js';

function makeLink(p,name,url){
 const a=elem('a','source-link',p);a.target='_blank';a.rel='noreferrer noopener';
 a.href=url;a.textContent=name;a.insertAdjacentHTML('beforeend',ico('diagonal'));
 return a;
}
function colophon(){
 const sheet=$('source-body');
 if(sheet.childElementCount)return;
 sheet.innerHTML='<h2 id="credit-heading">作品来源与鸣谢</h2><p>馆藏包括 124 幅绘画、16 尊立体雕塑与 4 幅雕塑图像，分布在两层共 18 个展区。馆内的展名、题记与分类为本展所拟。每件作品的展签都附有对应的出处。</p>';
 for(const [heading,desc,url] of [
   ['Neta · 奶蛙百科','《创造奶蛙》和《最后的晚餐》的异本，《胜利奶蛙》《御者》《奥古斯都》以及多幅名画选自该馆藏。',credits.nike.url],
   ['Nailong Studio · NaiWa Wallpaper','部分作品和天使表情由此处收录。感谢奶蛙艺术圣殿、WencueCryforme 和 nit5607 等整理者与创作者。','https://github.com/Nailong-Studio/NaiWa-Wallpaper'],
   ['MemeBako · 大笑音轨','奶蛙大笑取自公开收录的网络笑声，节选一段，保留原速和音高。','https://memebako.com/meme/nailong/laugh'],
   ['Naiwa Hub','《报信的天使》《守庭者》《升天之泉》采用社区提供的「奶天使」「奶蛙」与「奶神」三维模型。','https://naiwahub.com/zh/assets'],
 ]){
   makeLink(elem('h3','',sheet),heading,url);elem('p','',sheet).textContent=desc;
 }
 elem('h3','',sheet).textContent='天使与殿堂';
 elem('p','',sheet).textContent='《祈祷的奶蛙天使》依照奶蛙天使表情构思，以程序塑形。展签中的概念图、穹顶壁画、彩窗及部分金工、石材和装饰纹理由 OpenAI 图像生成工具创作。展馆、花卉、喷泉和远处山城均使用三维几何构建。管风琴由浏览器实时合成。';
 elem('h3','',sheet).textContent='重绘与采集原图';
 elem('p','',sheet).textContent='图录的「重绘」收录了 '+Object.keys(editions).length+' 幅由 ImageGen 参照采集原图重绘的作品。部分细节有改动。点开任一幅的「原图对照」，可以拖动金线比较两版画面。';
 elem('h3','',sheet).textContent='材质与工艺';
 elem('p','',sheet).textContent='主殿天使采用仿大理石。三件社区模型经表面修整，加入仿鎏金与眼部镶嵌。木作、皮革和建筑使用以下 CC0 材质，已打包进展馆。';
 makeLink(elem('p','',sheet),'高空卷云　Poly Haven · Jenelle van Heerden','https://polyhaven.com/a/waterkloof_farm');
 for(const [id,author,label] of Object.values(surfaces)){
    const name=author==='ambientCG'?'ambientCG':'Poly Haven · '+author;
    const link=author==='ambientCG'?'https://ambientcg.com/view?id=':'https://polyhaven.com/a/';
    makeLink(elem('p','',sheet),label+'　'+name,link+id);
 }
 elem('p','',sheet).textContent='游戏原创程序与文档采用 MIT 许可。作品、模型、录音与字体各有使用条件，部分素材的再分发许可仍待确认。联机时展馆会同步位置、朝向、同行关系、动作和座位等状态。离线版可单人参观。';
 const prints=Object.fromEntries(Object.entries(editions).map(([id,edition])=>['art/editions/'+id+'-imagegen.webp',edition.prompt]));
 for(const [label,group] of [['生成素材与提示词',{...made,...prints}],['字体、组件及素材许可',window.notices]]){
   const details=elem('details','',sheet);elem('summary','',details).textContent=label;
   for(const [k,v] of Object.entries(group)){
     elem('h4','',details).textContent=k;elem('pre','',details).textContent=v;
   }
 }
}
export function setupViewer(walk,api){
 setupTools(api);
 const {open:zoom}=loupe(),archive=$('archive'),panel=$('exhibit'),bay=$('art-bay'),list=$('art-list');
 let item=null,filter='全部',studio=null,variant=null,series=works,selection=works;
 const search=$('art-search'),area=$('art-area'),unseen=$('unseen'),stamp='naiwa.labels.read';
 $('work-total').textContent=works.length;
 function localWorks(key){
   try{return savedWorks(localStorage.getItem(key),works)}catch{return new Set()}
 }
 const read=localWorks(stamp);
 let pins=localWorks(bookmarkKey),copyTimer;
 const bookmark=$('bookmark'),copy=$('copy-work'),link=$('work-url');
 function updateBookmark(){
   if(!item)return;
   const saved=pins.has(item.id);
   bookmark.setAttribute('aria-pressed',String(saved));
   bookmark.title=saved?'从本机图录的收藏中移除':'收藏到本机图录';
   bookmark.lastElementChild.textContent=saved?'已收藏':'收藏';
 }
 bookmark.onclick=()=>{
   if(pins.has(item.id))pins.delete(item.id);else pins.add(item.id);
   try{
     localStorage.setItem(bookmarkKey,JSON.stringify([...pins]));
     $('bookmark-note').hidden=true;
   }catch{$('bookmark-note').hidden=false}
   updateBookmark();
 };
 window.addEventListener('storage',e=>{
   if(e.key!==bookmarkKey&&e.key!==null)return;
   pins=localWorks(bookmarkKey);
   updateBookmark();
   if(archive.open)filterBy(filter);
 });
 function clearShare(){
   clearTimeout(copyTimer);copy.lastElementChild.textContent='分享';
   link.hidden=true;link.value='';
 }
 copy.hidden=!['http:','https:'].includes(location.protocol);
 copy.onclick=async()=>{
   const work=item,url=exhibitLink(location.href,work.id);
   if(!url)return;
   clearShare();
   try{
     await navigator.clipboard.writeText(url);
     if(item!==work||!panel.open)return;
     copy.lastElementChild.textContent='已复制';
     copyTimer=setTimeout(clearShare,2200);
   }catch{
     if(item!==work||!panel.open)return;
     link.hidden=false;link.value=url;link.focus();link.select();
   }
 };
 const remember=id=>{
   if(read.has(id))return;
   read.add(id);
   try{localStorage.setItem(stamp,JSON.stringify([...read]))}catch{}
 };
 function clearStudio(){if(studio){studio();studio=null}}
 const look=id=>exhibits.find(e=>e.work.id===id);
 function destinations(){
   const heading=(item.level?'二层 · ':'')+halls[item.hall].name;
   $('visit-hall').innerHTML=ico('locate')+'<span>步行前往</span><b>'+heading+'</b>';
   $('visit-hall').title='走到《'+item.title+'》前';
 }
 $('visit-hall').onclick=()=>{
    const dest=look(item.id),name=item.title;
    clearStudio();panel.close();if(archive.open)archive.close();
    walk.routeTo(walk.readingSpot(dest),'《'+name+'》');
 };
 function studyButton(icon,label,fn,lit=false){
   const b=elem('button','action',$('study-tools'));
   b.innerHTML=ico(icon)+label;b.onclick=fn;b.setAttribute('aria-pressed',String(lit));
   return b;
 }
 function studyImage(id,alt,label){
    const figure=elem('figure','study-image',bay);
    const b=elem('button','picture',figure);b.setAttribute('aria-label','放大'+alt);
    picture(id,alt,b);
    b.onclick=()=>zoom(id,alt);
    if(label)elem('figcaption','',figure).textContent=label;
 }
 function showArt(mode=null){
   variant=mode;clearStudio();bay.replaceChildren();$('study-tools').replaceChildren();
   const id=item.id,main=credits[id],comparisons=item.parallel||[];
   bay.classList.toggle('pair',comparisons.includes(mode));
   if(item.figure&&!mode){
     studio=sculptureStudy(api,look(id),bay);
   }else if(comparisons.includes(mode)){
     studyImage(id,item.alt,'馆藏 · '+main.library);
     studyImage(mode,credits[mode].title,'异本 · '+credits[mode].library);
   }else if(mode===item.original&&item.original){
     studyImage(mode,'天使模式','网络表情原型');
   }else{
     studyImage(id,item.alt,id==='angel'?'雕塑概念图':item.authored?'馆藏造像':item.figure?'模型原图':'');
   }
   if(item.figure){
      studyButton('view','立体细看',()=>showArt(),!mode);
      studyButton('zoom',id==='angel'?'概念图':item.authored?'雕塑小像':'模型原图',()=>showArt(id),mode===id);
      if(item.original)studyButton('compare','表情原型',()=>showArt(item.original),mode===item.original);
      if(mode)studyButton('zoom','放大图像',()=>zoom(mode,item.alt));
   }else{
      studyButton('zoom',editions[id]?'放大重绘':'放大原图',()=>zoom(id,item.alt));
      if(editions[id])studyButton('compare','原图对照',()=>zoom(id,item.alt,true));
      comparisons.forEach((other,index)=>{
       const same=mode===other;
       studyButton('compare',same?'结束对照':comparisons.length===1?'对照异本':'对照异本'+['一','二'][index],()=>showArt(same?null:other),same);
      });
   }
   const box=$('credits');box.replaceChildren();
   const pieces=[id==='angel'?item.original:id];
   if(comparisons.includes(mode))pieces.push(mode);
   for(const key of pieces){
     const info=credits[key],row=elem('p','',box);
     elem('span','',row).textContent=editions[key]?'原图来源':key===mode&&comparisons.includes(mode)?'异本来源':id==='angel'?'原型来源':'作品来源';
     if(item.authored)elem('strong','',row).textContent='神圣奶蛙博物馆 · 原创三维造像';
     else makeLink(row,info.credit,info.url);
   }
   if(editions[id]){
     const row=elem('p','',box);
     elem('span','',row).textContent='展出版本';
     row.append('ImageGen 重绘，细节与原图有差异。');
   }
 }
 function present(work){
   item=work;
   clearShare();updateBookmark();
   if(!panel.open){
     walk.interrupt();
     series=archive.open?selection:works;
     $('back').querySelector('span').textContent=archive.open?'返回图录':'返回展厅';
     panel.showModal();
   }
   remember(item.id);
   const h=halls[item.hall];
   $('serial').textContent=h.roman+' · '+h.name+' / '+num(works.indexOf(item)+1);
   $('work-heading').textContent=item.title;
   $('english').textContent=item.en;
   $('medium').textContent=item.medium+'　·　'+item.origin;
   $('note').textContent=item.note;
   $('count').textContent=num(series.indexOf(item)+1)+'　/　'+num(series.length);
   destinations();showArt();panel.querySelector('.view-content').scrollTop=0;panel.querySelector('.label').scrollTop=0;
 }
 function next(offset){present(series[(series.indexOf(item)+offset+series.length)%series.length])}
 $('earlier').onclick=()=>next(-1);$('later').onclick=()=>next(1);
 $('back').onclick=()=>panel.close();
 panel.addEventListener('close',()=>{
   if(!panel.open){clearShare();clearStudio();bay.replaceChildren()}
   if(archive.open)filterBy(filter);
 });
 panel.onkeydown=e=>{
   if(e.target===link)return;
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();next(e.key==='ArrowRight'?1:-1)}
 };
 const normalize=s=>s.toLowerCase().replace(/[\s·《》]/g,'').replaceAll('凡高','梵高');
 const index=works.map(w=>normalize([w.title,w.en,w.medium,w.origin,halls[w.hall].name,w.note,credits[w.id]?.title,editions[w.id]?'AI 重绘 ImageGen':''].join(' ')));
 const matches=(work,kind)=>kind==='收藏'?pins.has(work.id):
   kind==='重绘'?Object.hasOwn(editions,work.id):kind==='全部'||work.kind===kind;
 function filterBy(kind){
   filter=kind;
   const word=normalize(search.value);
   for(const b of $('filters').children)b.setAttribute('aria-pressed',String(b.dataset.kind===kind));
   $('filters').querySelector('[data-kind="收藏"] small').textContent=num(pins.size);
   selection=[];
   for(let i=0;i<works.length;i++){
     const w=works[i],b=list.children[i];
     const seen=read.has(w.id),saved=pins.has(w.id);
     b.hidden=!matches(w,kind)||(area.value==='upper'?w.hall<13:area.value==='lower'?w.hall>=13:area.value!==''&&+area.value!==w.hall)
       ||(word&&!index[i].includes(word))||(unseen.checked&&seen);
     b.classList.toggle('read',seen);
     if(b.classList.contains('pinned')!==saved){
       b.classList.toggle('pinned',saved);
       b.setAttribute('aria-label',b.title+(saved?'，已收藏':''));
     }
     if(!b.hidden)selection.push(w);
   }
   $('art-summary').textContent=(selection.length===works.length?'已读 '+read.size+' / '+works.length:'找到 '+selection.length+' 件');
   $('no-work').hidden=!!selection.length;
   $('no-work').firstElementChild.textContent=kind==='收藏'&&!pins.size?
     '打开一件作品的展签，点「收藏」，下次就能在这里找到它。':'这里没有符合条件的藏品。';
 }
 function fillLibrary(){
   if(list.childElementCount)return;
   const upstairs=works.filter(w=>w.hall>=13).length;
   for(const [value,title] of [['upper','二层与阶厅 · '+upstairs+' 件'],['lower','一层原馆 · '+(works.length-upstairs)+' 件']]){
     const option=elem('option','',area);option.value=value;option.textContent=title;
   }
   halls.forEach((hall,i)=>{
     const option=elem('option','',area);
     option.value=i;option.textContent=hall.roman+'　'+hall.name;
   });
   search.oninput=area.onchange=()=>filterBy(filter);
   unseen.onchange=()=>filterBy(unseen.checked&&filter==='收藏'?'全部':filter);
   search.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'&&selection.length)present(selection[0])};
   $('no-work').querySelector('button').onclick=()=>{
     search.value=area.value='';unseen.checked=false;filterBy('全部');
   };
   for(const kind of ['全部','绘画','重绘','雕塑','雕塑图像','收藏']){
    const n=works.filter(a=>matches(a,kind)).length;
    const b=elem('button','filter',$('filters'));
     b.dataset.kind=kind;b.innerHTML=kind+' <small>'+num(n)+'</small>';
     b.onclick=()=>{if(kind==='收藏')unseen.checked=false;filterBy(kind)};
   }
   for(const [i,w] of works.entries()){
     const b=elem('button','entry',list);
     b.dataset.kind=w.kind;b.dataset.id=w.id;
     b.title=halls[w.hall].name+' · '+w.title;
     b.setAttribute('aria-label',b.title);
     const frame=elem('div','tile',b);picture(w.id,w.alt,frame,true);
     elem('i','pinned-mark',frame).setAttribute('aria-hidden','true');
     const caption=elem('div','record',b);
     elem('span','ref',caption).textContent=num(i+1);
     elem('span','record-title',caption).textContent=w.title;
     elem('small','record-kind',caption).textContent=w.figure?'3D':halls[w.hall].roman;
     b.onclick=()=>present(w);
   }
   filterBy('全部');
 }
 $('sources').onclick=()=>{colophon();$('imprint').showModal()};
 for(const b of $$('[data-dismiss]'))b.onclick=()=>b.closest('dialog').close();
 for(const dlg of $$('dialog'))dlg.addEventListener('close',()=>{
   if(!isModal()){
     $('world').focus({preventScroll:true});
     walk.start();
   }
 });
 walk.catalog=()=>{fillLibrary();filterBy(filter);archive.showModal()};
 walk.openWork=present;
}
