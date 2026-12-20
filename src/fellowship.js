import {floorAt} from './upper.js';
import {Box3,Frustum,Matrix4,Vector3} from 'three';
import {$,announce,multiplayer,visitMode,elem,isModal} from './base.js';
import {avatarName,memberNo,arrivalPose,WAVE,HOMAGE,isPrayer} from './protocol.js';
import {choir,partyKey} from './choir.js';
import {pilgrim,cloth} from './pilgrims.js';
import {liturgy} from './ritual.js';
import {festivities} from './festivities.js';
import {actionWheel} from './wheel.js';
import {neighbours} from './group-shot.js';
import {zones,clear,roomAt,route} from './layout.js';

const degree=Math.PI/180;
const phases={joining:'正在连接展馆',retry:'正在重连，可继续参观',full:'全馆暂满，正在候场',limited:'同游服务繁忙，稍后自动重连',stale:'展馆已更新，请刷新页面',solo:'单人参观',file:'离线参观',static:'单人参观',unavailable:'单人参观 · 暂未开放同游'};

function meeting(pos,peer){
 const candidates=[];
 for(const distance of [2.84,1.91,3.59]){
   for(const off of [0,38,-38,76,-76,135,-135,180]){
     const angle=peer.yaw+off*degree;
     const x=peer.x-distance*Math.sin(angle),z=peer.z-distance*Math.cos(angle);
     if(clear(x,z,.46,false,peer.level)&&roomAt(peer.x,peer.z,peer.level)===roomAt(x,z,peer.level)){
       candidates.push({x,z,level:peer.level,yaw:Math.atan2(x-peer.x,z-peer.z),pitch:-.202});
     }
   }
 }
 return candidates.find(q=>route(pos,q).length);
}

export function fellowship(api){
 const {walkUI,pos,request,scene}=api;
 const panel=$('companions'),button=$('together');
 const links=$('group-body'),join=$('join-code'),notice=$('link-notice');
 const roster=$('party-rows'),solo=$('switch-solo');
 const start={...pos};
 let channel,guestKey='',last=0,mapTime=0,mapTimer;
 const rite=liturgy(api,()=>channel,(a,recipient)=>{
   const sent=channel.send(a,true,recipient);
   if(a===HOMAGE)return sent;
   events.own(a);
   if(!sent&&isPrayer(a)){
      channel.counts.total++;
      channel.counts.scores[a-1]++;
      channel.refresh();
   }
 });
 const events=festivities(api,rite,()=>channel);
 function friends(){
    if(!panel.open)return;
    const eligible=neighbours(pos,channel.peers).length;
    $('gather').disabled=!eligible;
    const how=eligible?'可拍 '+(eligible+1)+' 人 · 3 秒倒计时，仅你保存照片':'和同厅访客走到 8 米内，就能一起拍照';
    if($('gather-note').textContent!==how)$('gather-note').textContent=how;
    const rows=[...channel.peers.values()].filter(q=>q.friend);
    const key=rows.map(q=>q.id+'-'+roomAt(q.into.x,q.into.z,q.into.level)).join('/');
    if(key===guestKey)return;
    guestKey=key;roster.replaceChildren();
    for(const member of rows){
       const go=elem('button','',roster);
       const icon=elem('i','',go);icon.style.background=cloth(member.id);
       elem('b','',go).textContent=avatarName(member.id);
       elem('small','',go).textContent=zones[roomAt(member.into.x,member.into.z,member.into.level)].name;
       elem('span','',go).textContent='去会合　↗';
       go.title='走到 '+avatarName(member.id)+' 所在的位置';
       go.onclick=()=>{
         const at=meeting(pos,member.into);
         if(!at){message('同伴身边有些拥挤，请稍后再试');return}
         panel.close();walkUI.routeTo(at,avatarName(member.id)+' 身边');
       };
    }
 }
 function refreshMap(){
   if(!$('directory').open||mapTimer)return;
   const draw=()=>{
     mapTimer=0;mapTime=performance.now();
     if($('directory').open)$('directory').dispatchEvent(new Event('pilgrims'));
   };
   const wait=mapTime+255-performance.now();
   if(wait>0)mapTimer=setTimeout(draw,wait);else draw();
 }
 function status(data,peers){
   if(data.phase!=='live'){events.reset();rite.guests.reset()}
   walkUI.refreshSeats();
   refreshMap();
   const live=data.phase==='live';
   const local=visitMode==='appwrite';
   const count=$('online-count'),here=roomAt(pos.x,pos.z,pos.level);
   count.hidden=!live;
   if(live)count.textContent=data.number;
   button.title=live?'同游 · 全馆'+(local?'约 ':' ')+data.number+' 人':phases[data.phase];
   button.setAttribute('aria-label',button.title);
   if(!panel.open)return;
   $('online-state').textContent=!live?phases[data.phase]:local
     ?'全馆约 '+data.number+' 人 · 本厅约 '+(data.halls[here]||1)+' 人 · 同步 '+peers.size+' 人'
     :'全馆 '+data.number+' 人　·　这里 '+data.halls[here]+' 人　·　共 '+data.total+' 拜';
   links.hidden=!live;solo.hidden=!multiplayer||data.phase==='stale';
   solo.textContent=data.phase==='unavailable'?'重新连接':data.phase==='solo'?'加入同游':'单人参观';
   $('exit-party').hidden=!live||(![...peers.values()].some(q=>q.friend)&&!location.hash.includes('join=')&&data.party);
   $('invitation').textContent=!multiplayer||data.phase==='unavailable'
     ?'本次可独自漫游、坐下赏画、膜拜和拍摄 4K 照片。多人同游开放后，可与朋友一起参观。'
     :live?(local?'用同行链接相约，跨展厅也能找到同伴。':'用同行链接相约，优先看见最多七位同伴。')+
       '对准访客膜拜，8 秒内回礼点亮双人光环。4 秒内膜拜同一件作品，2 人共鸣，5 人唤起圣光。'+(local?'人数会定时更新。':visitMode==='http'?'同伴的位置会定时更新。':'')
     :'你可以继续在馆内走动、膜拜和看展。重新加入后就能看见身边的访客。';
   if(live){
     $('my-name').textContent=avatarName(data.id)+'（你）';
     $('my-id').textContent='№ '+memberNo(data.id);
     $('my-cloak').style.background=cloth(data.id);
     $('pass-code').textContent=data.party?data.party.slice(0,4)+' '+data.party.slice(4):'小组已满';
     $('invite').disabled=!data.party;
     $('address-tip').textContent=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
       ?'当前为本机地址。可另开窗口测试，异地邀请请使用部署后的域名。'
       :'导览地图上的蓝绿色圆点是同伴。普通观众直接打开不带同行码的网址即可。';
     friends();
   }
 }
 function arrive(slot){
   if(!slot||api.fixedEntrance||walkUI.portrait.active||pos.seat||isModal()||walkUI.guiding())return;
   if(Math.abs(walkUI.view.yaw-start.yaw)>.1||Math.abs(walkUI.view.pitch-start.pitch)>.1)return;
   if(Math.hypot(pos.x-start.x,pos.z-start.z)>.1||Math.abs(pos.yaw-start.yaw)>.1||Math.abs(pos.pitch-start.pitch)>.1)return;
   // The first visitor keeps the original art-directed view. Small offsets
   // place later guests in sight of each other without blocking the aisle.
   const point=arrivalPose(slot,innerWidth/innerHeight);
   if(point&&clear(point.x,point.z,.44)){
     Object.assign(pos,point);
     walkUI.refresh();
   }
 }
 function message(str){if(panel.open){notice.hidden=false;notice.textContent=str}else announce(str)}
 channel=choir(api,{
    enter(peer){peer.actor=null},
    leave(peer){events.leave(peer.id);rite.guests.forget(peer.id);peer.actor?.dispose()},
    arrive,status,message,
    prayer(code,count,score,t){rite.receive(code,count,score,t);events.prayer(code,count,t)},
    positions(){
       refreshMap();
       if(panel.open)friends();
    },
    gesture(p,q){
       if(q.action===HOMAGE){rite.guests.observe(q.id,q.recipient,p.since,q);return}
       events.remote(p,q);
       if(q.action===WAVE&&(q.friend||Math.hypot(q.x-pos.x,q.z-pos.z)<8)&&!isModal()&&!walkUI.portrait.group&&$('discovery').hidden){
         if(performance.now()-(gestureAt||0)>3500){announce(avatarName(q.id)+' 朝你招了招手');gestureAt=performance.now()}
       }
    }
 });
 let gestureAt=-1e6;
 let showStats;
 if(visitMode==='appwrite'&&new URLSearchParams(location.search).get('syncStats')==='1'){
   const line=elem('p','group-tip');line.id='sync-stats';links.before(line);
   let timer;
   function update(){
     const data=channel.diagnostics();
     if(!data){line.textContent='正在准备同游诊断…';return}
     const p95=data.p95===null?'—':data.p95+' ms';
     line.textContent='近 30 秒　写入成功 '+data.writes+' 次 · 写入 P95 '+p95+
       ' · 名单请求 '+data.reads+' 次 · 订阅 '+data.subscribed+' 人 · 收到 '+data.received+
       ' 条 · 补读更新 '+data.recovered+' 条 · 限流 '+data.limited+' 次'+
       (data.slowSeconds?' · 降频剩余 '+data.slowSeconds+' 秒':'')+
       (data.lastError?' · 最近错误 '+(data.lastError<0?'连接失败':data.lastError):'');
   }
   showStats=()=>{update();clearInterval(timer);timer=setInterval(update,1000)};
   panel.addEventListener('close',()=>clearInterval(timer));
 }
 function hud(){rite.updateHUD()}
 // Reject visitors before constructing their rig or evaluating 35 bones.
 // Include the reflection below the floor, a raised nameplate and the
 // full projection of the afternoon shadow in the conservative bounds.
 const view=new Frustum(),vp=new Matrix4(),bounds=new Box3();
 // Name sprites have a fixed pixel size. Stagger two rows in crowded
 // scenes, reserving space for waves and companions before other names.
 const screenPoint=new Vector3(),labels=[],boxes=[];
 function arrangeNames(scale){
   labels.sort((a,b)=>Number(b.action===WAVE)-Number(a.action===WAVE)||
     Number(b.friend)-Number(a.friend)||a.id-b.id);
   let placed=0;
   for(const peer of labels){
     const {p,name}=peer.actor;
     screenPoint.copy(p.position).add(name.position).applyMatrix4(vp);
     const x=(1+screenPoint.x)*innerWidth*.5,y=(1-screenPoint.y)*innerHeight*.5;
     const w=name.scale.x/scale,h=name.scale.y/scale;
     name.visible=false;
     if(screenPoint.z<0||screenPoint.z>1||x<w*.5||x>innerWidth-w*.5||name.material.opacity<.07)continue;
     for(let row=0;row<2;row++){
       const cy=y-row*29;
       if(cy<h*.5||cy>innerHeight-h*.5)continue;
       let free=true;
       for(let i=0;i<placed;i++){
         const b=boxes[i];
         if(Math.abs(x-b.x)<(w+b.w)*.5+4&&Math.abs(cy-b.y)<(h+b.h)*.5+3){free=false;break}
       }
       if(!free)continue;
       const b=boxes[placed]??={};placed++;
       b.x=x;b.y=cy;b.w=w;b.h=h;
       name.center.y=.5-row*29/h;name.visible=true;break;
     }
   }
   labels.length=0;
 }
 function inView(peer,range,photo){
   const {x,z}=peer;
   const pad=photo||range<8.12?3.42:1.54;
   bounds.min.set(x-1.54,-2.47-peer.lift,z-1.54);
   bounds.max.set(x+pad,floorAt(peer)+2.47+peer.lift,z+pad);
   return view.intersectsBox(bounds);
 }
 function before(t){
   const moving=channel.update(t);
   const active=rite.motion(t),showing=events.draw(t);
   const dt=Math.min(.1,Math.max(.0001,t-last));last=t;
   if(walkUI.portrait.checkGroup()){
     for(const p of channel.peers.values()){
       if(p.actor)p.actor.p.visible=false;
       p.prev=null;
     }
     walkUI.portrait.draw(t,dt,channel,rite);
     if(moving||showing)api.peerMove();
     return active;
   }
   let animate=false;
   let labelled=0;
   const {camera}=api;
   const scale=2*Math.tan(camera.fov*Math.PI/360)/camera.zoom/Math.max(160,innerHeight);
   const detail=api.photographing||walkUI.portrait.active?.57:api.quality.mode==='ultra'?.741:
     api.quality.mode==='eco'||api.quality.low?1.43:1;
   const showNames=!walkUI.portrait.active&&!rite.bowing&&!api.photographing&&!$('museum').classList.contains('hidden-hud');
   const dx=-Math.sin(walkUI.view.yaw),dz=-Math.cos(walkUI.view.yaw);
   if(channel.peers.size){
     camera.updateMatrixWorld();
     view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   }
   const still=walkUI.portrait.still;
   const origin=still?.pose??pos;
   for(const peer of channel.peers.values()){
     const frozen=still?.partners.get(peer.id),pose=frozen||peer;
     const dy=floorAt(pose)-floorAt(origin),d=Math.hypot(pose.x-origin.x,pose.z-origin.z,dy);
     const distance=walkUI.exterior?Math.hypot(pose.x-camera.position.x,pose.z-camera.position.z,dy):d;
     if(still&&!frozen||walkUI.third&&d<.55||distance<=(pose.seat?.68:1.08)||distance>=20.5||!inView(pose,distance*detail,api.photographing)){
       if(peer.actor)peer.actor.p.visible=false;
       if(!still)peer.prev=null;
       continue;
     }
     if(!peer.actor)peer.actor=pilgrim(scene,peer,api.atmosphere.moon);
     const aim=(peer.x-pos.x)*dx+(peer.z-pos.z)*dz;
     peer.glowAt=rite.guests.glow(peer.id);
     const visible=showNames&&peer.glowAt===undefined&&(peer.friend||peer.action===WAVE||
       (d>1.65&&d<6.6&&aim>d*.8&&labelled++<(channel.peers.size>5?1:2)));
     const speed=peer.prev?Math.hypot(peer.x-peer.prev.x,peer.z-peer.prev.z)/dt:0;
     if(peer.actor.animate(pose,frozen?still.t:t,dt,distance,frozen?0:speed,visible,scale,detail,api.photographing,channel.taken))animate=true;
     if(peer.actor.name?.visible)labels.push(peer);
     if(still)continue;
     if(!peer.prev)peer.prev={};
     peer.prev.x=peer.x;peer.prev.z=peer.z;
   }
   if(labels.length)arrangeNames(scale);
   if(moving||animate||showing)api.peerMove();
   const own=walkUI.exterior&&walkUI.portrait.draw(t,dt,channel,rite);
   if(still)return false;
   // A walking guest can enter or leave the reticle even when the local
   // player and camera have been completely still for several seconds.
   if(channel.peers.size||rite.focus?.recipient)rite.updateHUD();
   rite.guests.draw(t,rite.focus,rite.waitTime('pray',t));
   return active||own;
 }
 button.onclick=()=>{
   walkUI.interrupt();
   notice.hidden=true;$('copy-url').hidden=true;join.value='';
   guestKey='init';panel.showModal();$('together-title').focus({preventScroll:true});channel.refresh();showStats?.();
 };
 $('selfie').onclick=()=>{panel.close();walkUI.togglePortrait()};
 $('gather').onclick=()=>{panel.close();walkUI.portrait.gather()};
 const openWheel=actionWheel(api,rite,channel);
 $('acts').onclick=()=>openWheel();
 $('group-acts').onclick=()=>{panel.close();openWheel()};
 $('invite').onclick=async()=>{
    const link=new URL(location.href);
    link.hash='join='+channel.counts.party;
    link.search='';
    try{
      await navigator.clipboard.writeText(link.href);message('同行链接已复制');
    }catch{
      const input=$('copy-url');input.value=link.href;input.hidden=false;input.focus();input.select();
      message('请复制下方的同行链接');
    }
 };
 $('join-form').onsubmit=e=>{
    e.preventDefault();
    const code=partyKey(join.value);
    if(!code){message('请粘贴同行链接或八位同行码');return}
    history.replaceState(null,'',location.pathname+location.search+'#join='+code);
    channel.join(code);join.value='';$('copy-url').hidden=true;notice.hidden=true;
 };
 solo.onclick=()=>{notice.hidden=true;channel.separate()};
 $('exit-party').onclick=()=>{notice.hidden=true;$('copy-url').hidden=true;channel.leaveGroup()};
 channel.refresh();
 return {channel,before,openWheel,perform:rite.perform,pray:rite.pray,wave:rite.wave,cancel:rite.cancel,hud,rite,events};
}
