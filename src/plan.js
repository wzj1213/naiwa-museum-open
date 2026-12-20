import {ring as rim,bridge,statuary,stair,stairLevel} from './upper.js';
import {homeView,arrivalView,zones,solids,route,roomAt} from './layout.js';
import {exhibits} from './palace.js';
import {halls} from './collection.js';
import {benches,inside} from './rooms.js';
import {beside,freeSeat} from './seating.js';
import {$,elem,ico} from './base.js';

export function mapOfPalace(pos,go,companions,rest,taken,readingSpot) {
 const map=$('floor-plan'),panel=$('directory'),ctx=map.getContext('2d');
 const legend=panel.querySelector('.key'),caption=elem('span','plan-caption',legend.parentElement);
 caption.hidden=true;
 const origin=525,tabs=[...$('plan-levels').children];
 let hovered,level=0,scale,top;
 const onLevel=i=>i>=16||level===+(i>=13);
 const visible=ex=>ex.work.level===level||ex.work.authored&&ex.work.hall>=16;
 const labels=[[0,3.91],[-20,1],[17.42,1.82],[0,22],[0,-21.86],...zones.slice(5).map(q=>[q.x,q.z])];
 labels.splice(13,5,[0,1],[-38.53,.59],[38.53,.59],[-32.013,22],[32.013,22]);
 const places=zones.map((area,i)=>({
   get point(){
     if(!i)return homeView();
     if(i>=16&&level){
       const s=i===16?-1:1;
       return {x:s<0?-31.5:30.68,z:18.417,yaw:s<0?2.071:-2.05,pitch:s<0?-.152:-.085,level:1};
     }
     if(i===14||i===15)return arrivalView(area.vault);
     if(area.focus){
       const target=exhibits.find(e=>e.work.id===area.focus);
       if(innerWidth<innerHeight*.81)return target.spot;
       const dx=target.pt.x-area.x,dz=target.pt.z-area.z;
       const x=area.x-(Math.abs(dx)>11?Math.sign(dx)*3.92:0);
       const z=area.z-(Math.abs(dz)>11?Math.sign(dz)*3.92:0);
       return {x,z,yaw:Math.atan2(x-target.pt.x,z-target.pt.z),pitch:Math.atan2(target.pt.y-1.67,Math.hypot(x-target.pt.x,z-target.pt.z))};
     }
     const work=innerWidth<.7*innerHeight?['','creation','herald','supper','ascension'][i]:null;
     return work?exhibits.find(e=>e.work.id===work).spot:area;
   },
   title:area.name,index:i
 }));
 const displays=exhibits.map(ex=>({
   ex,get point(){return readingSpot(ex)},title:'《'+ex.work.title+'》',index:ex.work.hall
 }));
 const cushions=benches.map(b=>({
    seat:b.slots[1],index:roomAt(b.x,b.z,b.level),
    get point(){
      const target=freeSeat(this.seat,taken());
      return target?beside(target,pos):null;
    },
    get title(){
      if(b.slots.some(s=>pos.seat===s.id))return '长凳 · 你坐在这里';
      const n=b.slots.filter(s=>!taken()?.has(s.id)).length;
      const art=b.work&&exhibits.find(e=>e.work.id===b.work);
      return (art?'面向《'+art.work.title+'》':b.level?'露台观景席':'花园观景席')+(n?' · 空位 '+n+'/3':' · 已坐满');
    }
 }));
 function disc(x,z,r,fill,line=null){
   ctx.beginPath();ctx.arc(x,z,r,0,Math.PI*2);
   ctx.fillStyle=fill;ctx.fill();
   if(line){ctx.strokeStyle=line;ctx.lineWidth=.18;ctx.stroke()}
 }
 function stairs(){
   for(const s of [-1,1]){
     ctx.save();ctx.translate(s*stair.x,stair.z);ctx.scale(s,1);
     ctx.fillStyle='#d8bd86';ctx.strokeStyle='#956b39';ctx.lineWidth=.148;
     ctx.beginPath();
     ctx.moveTo(-8.43,6.55);ctx.lineTo(0,6.55);
     ctx.arc(0,0,6.55,Math.PI*.5,-Math.PI*.5,true);ctx.lineTo(-8.43,-6.55);
     ctx.lineTo(-8.43,-3);ctx.lineTo(0,-3);
     ctx.arc(0,0,3,-Math.PI*.5,Math.PI*.5);ctx.lineTo(-8.43,3);ctx.closePath();ctx.fill();ctx.stroke();
     for(let i=0;i<=18;i++){
       const a=i*Math.PI/18;
       ctx.beginPath();ctx.moveTo(3*Math.sin(a),3*Math.cos(a));ctx.lineTo(6.55*Math.sin(a),6.55*Math.cos(a));ctx.stroke();
     }
     ctx.restore();
   }
 }
 function upperPlate(dest){
   const {west:w,north:n,south:s,edge:e,head:h,tail:t}=rim;
   ctx.save();
   ctx.fillStyle='#f4e7cc';ctx.strokeStyle='#967449';ctx.lineWidth=.286;
   const tile=(x,z,a,b)=>{ctx.fillRect(x,z,a,b);ctx.strokeRect(x,z,a,b)};
   tile(-e,h,2*e,t-h);
   ctx.fillStyle='#fffaf2';tile(-w,n,2*w,s-n);
   ctx.beginPath();ctx.arc(0,0,5.67,0,2*Math.PI);ctx.setLineDash([.38,.32]);ctx.stroke();ctx.setLineDash([]);
   ctx.textAlign='center';ctx.font='550 2.04px Palace';ctx.fillStyle='#88643a';ctx.fillText('中殿挑空',0,4.14);
   for(const sign of [-1,1]){
     ctx.save();ctx.scale(sign,1);
     ctx.fillStyle='#f4e7cc';
     tile(10.6,bridge.near,18.53,bridge.far-bridge.near);
     tile(bridge.inner,bridge.balcony,bridge.outer-bridge.inner,bridge.near-bridge.balcony+.18);
     ctx.fillStyle=sign<0?'#f2dfd0':'#e0eeee';tile(29,-12,19,26);
     ctx.fillStyle='#dfebdc';tile(29,-18,19,6);
     ctx.fillStyle='#f4ead5';tile(29,14,19,16);
     ctx.restore();
   }
   ctx.restore();
 }
 function draw(dest){
  ctx.clearRect(0,0,1050,1050);ctx.save();
  ctx.translate(origin,top);ctx.scale(scale,scale);ctx.lineJoin='round';
  const colors=['#fcf4df','#f3e0d6','#e6efee','#f4ecdc','#dce8d9','#f6e8c8','#eedbd4','#eae4d5','#dfebe3','#f8efd9','#dae6eb','#efddd1','#e2ebeb'];
  if(level)upperPlate(dest);
  else{
  ctx.beginPath();
  for(const [x,z] of [[-29,-30],[29,-30],[29,14],[48,14],[48,78],[-48,78],[-48,14],[-29,14]])ctx.lineTo(x,z);
  ctx.closePath();ctx.lineWidth=1.7;ctx.strokeStyle='#c4aa7d';ctx.stroke();
  zones.forEach((area,i)=>{
    if(!onLevel(i))return;
    ctx.fillStyle=colors[i]||'#f3e7cc';ctx.fillRect(...area.area);
    if(dest?.index===i){
      ctx.fillStyle='#fffdf2aa';ctx.fillRect(...area.area);
      ctx.lineWidth=.32;ctx.strokeStyle='#b88231';ctx.strokeRect(...area.area);
    }
  });
  }
  stairs();
  ctx.save();
  if(level)ctx.translate(-39,1.23);
  const night=document.body.hasAttribute('data-night');
  ctx.fillStyle=night?'#e0c89c':'#85613b';
  ctx.textAlign='center';ctx.font='600 2.75px Inscription';ctx.fillText('N',39,-24.2);
  ctx.beginPath();ctx.moveTo(39,-22.8);ctx.lineTo(40.33,-14.8);ctx.lineTo(39,-16.15);ctx.lineTo(37.67,-14.8);ctx.closePath();ctx.fill();
  ctx.restore();
  for(const o of solids){
    if(o.level!==-1&&o.level!==level)continue;
    ctx.save();ctx.translate(o.x,o.z);
    if(o.r){
      if(o.kind==='pool'||o.r>3){
        disc(0,0,o.r,'#aad2cf','#bda875');
        disc(0,0,o.r*.593,'#bc873c','#fffbf0');
      }else{
        const color=({column:'#95754c',stand:'#c4a16d',statue:'#c9903d',plant:'#6c865c'})[o.kind];
        disc(0,0,o.r,color,o.kind==='statue'?'#fffced':null);
      }
    }else{
      ctx.rotate(-o.rot);
      ctx.fillStyle=({wall:'#8b6e4b',gallery:'#8b6e4b',rail:'#b39361',frame:'#b36d20',bench:'#43807d',hedge:'#abc194'})[o.kind];
      ctx.fillRect(-o.w,-o.d,2*o.w,2*o.d);
      if(o.kind==='hedge'){
        ctx.strokeStyle='#739064';ctx.lineWidth=.18;ctx.strokeRect(-o.w+.33,-o.d+.33,2*o.w-.66,2*o.d-.66);
        for(const u of [-1,1])for(const v of [-1,1])disc((o.w-.89)*u,2.8*v,.65,'#6c855b');
      }
    }
    ctx.restore();
  }
  for(const mark of displays){
    const {ex}=mark;if(!visible(ex))continue;
    ctx.save();ctx.translate(ex.pt.x,ex.pt.z);ctx.rotate(-ex.yaw);
    if(!ex.figure){
      ctx.fillStyle=mark===dest?'#a62710':'#b36d20';
      const len=ex.hit.geometry.parameters.width*.82;
      ctx.fillRect(-len/2,.036,len,mark===dest?.75:.39);
    }
    ctx.restore();
  }
  for(const b of benches){
    if(b.level!==level)continue;
    const full=b.slots.every(s=>taken()?.has(s.id));
    if(full){
       ctx.save();ctx.translate(b.x,b.z);ctx.rotate(-b.yaw);
       ctx.fillStyle='#967a63';ctx.fillRect(-b.length*.5,-.438,b.length,.876);
       ctx.restore();
    }
    for(const s of b.slots)if(taken()?.has(s.id))disc(s.x,s.z,.357,'#fffbec');
  }
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='610 2.92px Inscription';
  labels.forEach(([x,z],i)=>{
    if(!onLevel(i))return;
    if(i>=16)ctx.font="610 2.056px Inscription";
    if(i===4)disc(x,z-.11,2.075,'#bc873c');
    ctx.fillStyle=i===4?'#fffbed':'#5e472d';ctx.fillText(zones[i].roman,x,z);
  });
  if(dest){
    const point=dest.point;
    const key=[pos.x,pos.z,pos.level,point?.x,point?.z,point?.level].join('|');
    if(dest.start!==key){dest.path=point?route(pos,point):[];dest.start=key}
    const cross=(point?.level||0)!==(pos.level||0);
    const via=cross&&dest.path.find(p=>(p.level||0)!==(pos.level||0));
    const note=via?'经'+(via.x<0?'圣乐':'天球')+'阶厅'+(point.level?'上楼':'下楼')+' · ':'';
    caption.textContent=note+dest.title;
    const path=dest.path;
    if(path.length){
      const end=path.at(-1);
      ctx.save();
      ctx.beginPath();let prev=pos;
      for(const s of path){
        if((s.level||0)===level||(prev.level||0)===level){
          ctx.moveTo(prev.x,prev.z);ctx.lineTo(s.x,s.z);
        }
        prev=s;
      }
      ctx.lineWidth=.61;ctx.strokeStyle='#fffcf4';ctx.stroke();
      ctx.lineWidth=.262;ctx.strokeStyle='#9c3e20';ctx.setLineDash([.79,.36]);ctx.stroke();
      ctx.restore();
      const pin=(end.level||0)===level?end:via;
      if(pin){disc(pin.x,pin.z,.712,'#a84223','#fffcf2');disc(pin.x,pin.z,.245,'#fffcf2')}
    }
  }
  const peers=companions?.();
  if(peers)for(const q of peers.values()){
    if(!q.friend)continue;
    const v=q.into||q;if((v.level||0)!==level)continue;
    disc(v.x,v.z,.776,'#21777f','#fff8e8');
    disc(v.x,v.z,.235,'#fffced');
  }
  $('map-peers').hidden=!peers||![...peers.values()].some(q=>q.friend&&(q.into?.level||0)===level);
  legend.firstElementChild.hidden=(pos.level||0)!==level;
  if((pos.level||0)!==level){ctx.restore();return}
  ctx.translate(pos.x,pos.z);ctx.rotate(-pos.yaw);
  ctx.beginPath();ctx.moveTo(0,-1.31);ctx.lineTo(.879,.787);ctx.lineTo(0,.38);ctx.lineTo(-.879,.787);ctx.closePath();
  ctx.strokeStyle='#fffdfa';ctx.lineWidth=.35;ctx.stroke();ctx.fillStyle='#982d15';ctx.fill();
  ctx.restore();
 }
 function preview(dest=null){
   if(hovered===dest)return;
   hovered=dest;
   draw(dest);
   legend.hidden=!!dest;caption.hidden=!dest;
   places.forEach(place=>place.button?.classList.toggle('marked',place.index===dest?.index));
   map.style.cursor=dest?'pointer':'crosshair';
 }
 function select(destination){
  panel.close();
  if(destination.seat)rest(destination.seat);
  else go(destination.point,destination.title);
 }
 const decks=[-1,1].map(s=>({
    title:s<0?'西观景台':'东观景台',index:s<0?14:15,
    point:{x:38.5*s,z:-16.843,yaw:s<0?-.4:.198,pitch:-.226,level:1}
 }));
 function link(place,symbol=zones[place.index].roman){
   const b=elem('button','zone-link',$('destinations'));
   b.innerHTML='<small>'+symbol+'</small><span>'+place.title+'</span>'+ico('arrow');
   b.title='步行前往'+place.title;
   place.button=b;
   b.onpointerenter=b.onfocus=()=>preview(place);
   b.onpointerleave=b.onblur=()=>preview();
   b.onclick=()=>select(place);
   if(places.includes(place)&&place.index===roomAt(pos.x,pos.z,pos.level))b.setAttribute('aria-current','location');
 }
 function group(title,indices,detail=''){
   const h=elem('div','map-region',$('destinations'));
   const n=indices.reduce((sum,i)=>sum+halls[i].works.length,0);
   h.innerHTML='<span>'+title+'</span><small>'+(detail||n+' 件')+'</small>';
   for(const i of indices)link(places[i]);
 }
 function show(at){
   level=at;scale=level?10.32:9.2;
   map.height=level?623:1050;top=map.height*.5-(level?6:24)*scale;
   map.setAttribute('aria-label',(level?'二层回廊':'一层主馆')+'平面图');
   panel.classList.toggle('upstairs',!!level);
   tabs.forEach((tab,i)=>{
     tab.setAttribute('aria-pressed',String(i===at));
     tab.classList.toggle('here',(pos.level||0)===i);
   });
   $('destinations').replaceChildren();
   $('plan-note').textContent=level?'沿回廊俯瞰中殿，穿过雕塑馆可到露台。选中目的地后会自动沿楼梯步行前往。':'圣餐礼堂东西两端的弧梯通往二层。点展厅或藏品步行前往，点绿色长凳入座。';
   if(level){
     group('二层展厅',[13,14,15]);
     group('贯通两层',[16,17]);
     const h=elem('div','map-region',$('destinations'));
     h.textContent='花园上方';
     for(const d of decks)link(d,ico('locate'));
   }else{
     group('主馆与花园',[0,1,2,3,4]);
     group('南翼画廊',[5,6,7,8,9,10,11,12]);
     group('上楼入口',[16,17],'通往二层');
   }
   hovered=undefined;preview();panel.querySelector('.map-sheet').scrollTop=0;
 }
 tabs.forEach((tab,i)=>tab.onclick=()=>show(i));
 function project(e){
  const r=map.getBoundingClientRect();
  const x=((e.clientX-r.left)*1050/r.width-origin)/scale,z=((e.clientY-r.top)*map.height/r.height-top)/scale;
  return {x,z,level};
 }
 function target({x,z}){
   let nearest=null,delta=1.16;
   for(const marker of displays){
    const {ex}=marker;if(!visible(ex))continue;
    const dx=x-ex.pt.x,dz=z-ex.pt.z;
    if(ex.figure){
      const r=statuary.get(ex.work.id)?.radius||({angel:3.65,ascension:3.48,herald:1.99,sentinel:1.59})[ex.work.id];
      if(dx*dx+dz*dz<r*r)return marker;
    }else{
      const a=Math.cos(ex.yaw),b=Math.sin(ex.yaw);
      const depth=Math.abs(dx*b+dz*a);
      if(Math.abs(dx*a-dz*b)<ex.hit.geometry.parameters.width*.53&&depth<delta){
        nearest=marker;delta=depth;
      }
    }
   }
   if(nearest)return nearest;
   for(const marker of cushions){
     const b=marker.seat.bench;if(b.level!==level)continue;
     const dx=x-b.x,dz=z-b.z;
     if(Math.abs(dx*b.c-dz*b.s)<b.length/2+.38&&Math.abs(dx*b.s+dz*b.c)<1.03)return marker;
   }
   if(level&&Math.abs(x)>29&&Math.abs(x)<48&&z< -12&&z> -18)return decks[+(x>0)];
   const i=labels.findIndex(([u,v],k)=>onLevel(k)&&Math.hypot(u-x,v-z)<2.43);
   return i<0?null:places[i];
 }
 map.onpointermove=e=>{if(e.pointerType!=='touch')preview(target(project(e)))};
 map.onpointerleave=()=>preview();
 panel.addEventListener('pilgrims',()=>{if(panel.open)draw(hovered)});
 map.onclick=e=>{
   const p=project(e);
   const mark=target(p);
   if(mark)select(mark);
   else if(Math.abs(p.x)>29&&p.z>=14&&p.z<30){
      const i=p.x<0?16:17;
      const side=stairLevel(p.x,p.z,+(p.z<stair.z));
      if(inside(p.x,p.z,.4,side))select({point:{...p,level:side},title:zones[i].name+' · 弧梯',index:i});
      else select(places[i]);
   }else if(inside(p.x,p.z,0,level))select({point:p,title:'地图标记'});
 };
 return ()=>{
   show(pos.level||0);
   panel.showModal();$('guide-title').focus({preventScroll:true});
 };
}
