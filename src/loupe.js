import {$,asset,clamp} from './base.js';
import editions from './editions.json' with {type:'json'};

// Both layers use the same fitted rectangle and camera, even if the collected
// file has a different pixel count. The divider stays in screen space.
export function loupe(){
 const panel=$('lightbox'),pane=$('zoom-pane'),img=$('zoom-img');
 const versions=$('versions'),source=$('zoom-source'),layer=$('source-layer');
 const line=$('split-line'),status=$('edition-status');
 const focus=$('focus-detail'),label=focus.querySelector('span');
 const held=new Map();
 let id,mode,z=1,x=0,y=0,cut=50,span=0,prevTap=0,start=null,drag=null;
 let room;
 const message=s=>{status.textContent=s;status.hidden=!s};
 function place(value){
   cut=clamp(value,0,100);
   pane.style.setProperty('--split',((room.width-span)/2+span*cut/100)+'px');
   line.setAttribute('aria-valuenow',String(Math.round(cut)));
   line.setAttribute('aria-valuetext','左侧原图 '+Math.round(cut)+'%，右侧重绘 '+Math.round(100-cut)+'%');
 }
 function draw(){
   const w=img.naturalWidth,h=img.naturalHeight;
   if(!w||!h||!room?.width)return;
   const scale=Math.min(room.width/w,room.height/h,editions[id]?Infinity:1);
   const width=w*scale,height=h*scale;
   const maxX=Math.max(0,(width*z-room.width)/2),maxY=Math.max(0,(height*z-room.height)/2);
   x=clamp(x,-maxX,maxX);y=clamp(y,-maxY,maxY);
   for(const el of editions[id]?[img,source]:[img]){
     el.style.width=width+'px';el.style.height=height+'px';
     el.style.transform='translate('+x+'px,'+y+'px) scale('+z+')';
   }
   if(mode==='split'){
     span=Math.min(width*z,room.width);
     line.style.height=Math.min(height*z,room.height)+'px';
     place(cut);
   }
   $('zoom-reset').textContent=Math.round(z*100)+'%';
   $('zoom-out').disabled=z<=1;$('zoom-in').disabled=z>=7;
   const enlarged=z>1.002;
   pane.classList.toggle('enlarged',enlarged);
   if(!focus.hidden){
     const action=enlarged?'回到全图':'看细节';
     if(label.textContent!==action)label.textContent=action;
     focus.disabled=false;
   }
 }
 function choose(next){
   mode=next;
   for(const b of versions.children)b.setAttribute('aria-pressed',String(b.dataset.edition===next));
   // No second file or bitmap until a visitor explicitly asks to compare.
   if(next!=='paint'&&!source.hasAttribute('src'))source.src=asset(id+'-source');
   const waiting=next!=='paint'&&!source.naturalWidth;
   message(waiting?'正在载入采集原图…':'');
   layer.hidden=next==='paint'||waiting;
   layer.classList.toggle('split',next==='split');
   line.hidden=next!=='split'||waiting;
   draw();
 }
 function resize(){room=pane.getBoundingClientRect();draw()}
 function zoom(f,px=0,py=0){
   const k=clamp(z*f,1,7)/z;
   x=(x-px)*k+px;y=(y-py)*k+py;
   z=clamp(z*k,1,7);draw();
 }
 function zoomAt(f,px,py){
   const box=pane.getBoundingClientRect();
   zoom(f,px-box.left-box.width/2,py-box.top-box.height/2);
 }
 function reset(){x=y=0;z=1;cut=editions[id]?.divide??50;draw()}
 function detail(){
   const art=editions[id];
   if(!art||!img.naturalWidth)return;
   const [px,py]=art.focus;
   const factor=Math.min(room.width/img.naturalWidth,room.height/img.naturalHeight);
   z=2.6;
   const width=img.naturalWidth*factor*z;
   const target=(.5-px)*width;
   x=target;y=(.5-py)*img.naturalHeight*factor*z;
   choose('split');
   // If the subject sits near a border, panning clamps before it reaches
   // the centre. Carry the ruler over to the detail instead.
   if(span)place(clamp(50+100*(x-target)/span,20,80));
 }
 for(const button of versions.children)button.onclick=()=>choose(button.dataset.edition);
 focus.onclick=()=>z>1.002?reset():detail();
 img.onload=resize;
 img.onerror=()=>message('画作暂时无法载入，请稍后重试。');
 source.onload=()=>choose(mode);
 source.onerror=()=>{
   source.removeAttribute('src');
   if(mode!=='paint'){choose('paint');message('采集原图暂时无法载入，可再次点按对照。')}
 };
 line.onpointerdown=e=>{
   if(held.size||drag!==null||e.button!==0)return;
   line.setPointerCapture(e.pointerId);drag=e.pointerId;
 };
 line.onpointermove=e=>{
   if(drag!==e.pointerId||!span)return;
   place(50+100*(e.clientX-pane.getBoundingClientRect().left-room.width/2)/span);
 };
 line.onlostpointercapture=line.onpointercancel=()=>{drag=null};
 line.onkeydown=e=>{
   const step=e.shiftKey?10:1;
   const value={ArrowLeft:cut-step,ArrowRight:cut+step,ArrowDown:cut-step,ArrowUp:cut+step,Home:0,End:100}[e.key];
   if(typeof value==='number'){e.preventDefault();place(value)}
 };
 pane.addEventListener('wheel',e=>{
   e.preventDefault();zoomAt(Math.exp(clamp(-e.deltaY,-320,320)*.00235),e.clientX,e.clientY);
 },{passive:false});
 pane.onpointerdown=e=>{
   if(line.contains(e.target)||drag!==null||e.button!==0)return;
   pane.setPointerCapture(e.pointerId);held.set(e.pointerId,[e.clientX,e.clientY]);
   start=held.size===1?{x:e.clientX,y:e.clientY,time:performance.now()}:null;
 };
 pane.onpointermove=e=>{
   if(!held.has(e.pointerId))return;
   const old=held.get(e.pointerId),next=[e.clientX,e.clientY];
   if(held.size===1){x+=e.clientX-old[0];y+=e.clientY-old[1];draw()}
   if(held.size===2){
     const base=[...held.entries()].find(q=>q[0]!==e.pointerId)[1];
     const dist=p=>Math.hypot(base[0]-p[0],base[1]-p[1]);
     zoomAt(dist(next)/Math.max(1,dist(old)),(base[0]+e.clientX)/2,(base[1]+e.clientY)/2);
   }
   held.set(e.pointerId,next);
 };
 pane.onpointerup=e=>{
   if(!held.has(e.pointerId))return;
   if(held.size===1&&start&&Math.hypot(start.x-e.clientX,start.y-e.clientY)<6&&performance.now()-start.time<360){
     const t=performance.now();
     if(e.pointerType==='mouse'||prevTap&&t-prevTap<330){
       if(z>1.1)reset();else zoomAt(2.46,e.clientX,e.clientY);
     }
     prevTap=t;
   }
   held.delete(e.pointerId);
 };
 pane.onpointercancel=pane.onlostpointercapture=e=>held.delete(e.pointerId);
 $('zoom-in').onclick=()=>zoom(1.32);$('zoom-out').onclick=()=>zoom(1/1.32);$('zoom-reset').onclick=reset;
 panel.onkeydown=e=>{
   if(['+','=','-','0'].includes(e.key)){
     e.preventDefault();if(e.key==='0')reset();else zoom(e.key==='-'?1/1.28:1.28);
   }
 };
 new ResizeObserver(resize).observe(pane);
 function clear(){
   held.clear();start=drag=null;prevTap=0;
   source.removeAttribute('src');img.removeAttribute('src');
   line.hidden=layer.hidden=true;
 }
 panel.addEventListener('close',clear);
 function open(key,alt,compare=false){
   clear();id=key;
   versions.hidden=focus.hidden=!editions[id];
   focus.disabled=true;
   focus.title=editions[id]?.detail||'';
   img.src=asset(id);img.alt=alt;
   source.alt=editions[id]?alt+'（采集原图）':'';
   if(panel.showModal&&!panel.open)panel.showModal();
   room=pane.getBoundingClientRect();reset();
   choose(compare&&editions[id]?'split':'paint');
 }
 return {open,reset};
}
