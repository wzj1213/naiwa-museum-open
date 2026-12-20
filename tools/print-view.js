import {$} from '../src/base.js';
import {loupe} from '../src/loupe.js';
import editions from '../src/editions.json' with {type:'json'};

const viewer=loupe(),nav=$('prints'),methods=$('methods');
const text=(id,value)=>$(id).textContent=value;
const number=n=>String(n).padStart(2,'0');
const count=window.catalog.length;
if(matchMedia('(pointer: coarse)').matches)text('enlarge-hint','双指缩放画面');
let index=-1;
function reveal(){
 const b=nav.children[index];
 // Keep the strip in view without scrolling the whole page on touchscreens.
 if(b)nav.scrollLeft=b.offsetLeft+(b.offsetWidth-nav.clientWidth)/2;
}
function select(n,update=true){
 if(n===index)return;
 index=n;
 const {id,title,alt,english,hall,credit,url,original}=window.catalog[index];
 const edition=editions[id];
 for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.id===id));
 text('room',hall);text('number',number(index+1)+' / '+number(count));
 text('painting-title',title);text('english',english);text('edit-note',edition.detail);
 text('source-size','…');text('paint-size','…');
 const link=methods.querySelector('a');link.href=url;link.textContent=credit;
 methods.querySelector('h3').textContent='《'+title+'》';
 text('paths',original+'\nart/editions/'+id+'-imagegen.webp');
 text('prompt',edition.prompt);
 viewer.open(id,alt,true);
 reveal();
 if(update)history.replaceState(null,'','#'+id);
}
for(const [id,out] of [['zoom-img','paint-size'],['zoom-source','source-size']]){
 const img=$(id);
 img.addEventListener('load',()=>{
   text(out,img.naturalWidth+' × '+img.naturalHeight);
   if(id==='zoom-img')document.documentElement.style.setProperty('--ratio',img.naturalWidth/img.naturalHeight);
 });
}
[...nav.children].forEach((b,n)=>{b.onclick=()=>select(n)});
new ResizeObserver(reveal).observe(nav);
const turn=dir=>select((index+dir+count)%count);
$('previous-print').onclick=()=>turn(-1);
$('next-print').onclick=()=>turn(1);
$('record').onclick=()=>{methods.showModal();methods.scrollTop=0};
methods.querySelector('button').onclick=()=>methods.close();
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||methods.open||e.altKey||e.ctrlKey||e.metaKey)return;
 const dir=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
 if(dir){
   e.preventDefault();
   turn(dir);
   if(nav.contains(document.activeElement))nav.children[index].focus({preventScroll:true});
 }else if(e.key==='Escape')viewer.reset();
});
function followHash(){
 const found=window.catalog.findIndex(w=>w.id===location.hash.slice(1));
 select(Math.max(found,0),false);
}
window.addEventListener('hashchange',followHash);
followHash();
