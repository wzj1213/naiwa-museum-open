import {OFFSET,wireX,ENTRANCES,CODE,MAX_FRIENDS,STRIDE,FRAME,DELTA,PRAYERS,STATUS,VERSION,SITES,
 BOW_TIME,REPLY_MS,COOLDOWN,isEmote,isPrayer,actionTime,EMOTE_GAP,radian,SEAT_BITS,STATUS_TOTAL,BUSY,
 HOMAGE,RETURN_MS,inBowRange,facingVisitor,SYNC_MS} from '../src/protocol.js';
import {Buffer} from 'node:buffer';
import {readPose} from './pose.mjs';
import {seats,hallCount} from '../src/rooms.js';

const CELL=7, INDEX=24, DISTANCE=18, SAMPLE=28;
const cell=(u,v)=>u+INDEX*v;
const home=(x,z)=>cell(Math.floor(x/CELL)+11,Math.floor(z/CELL)+8);
const limit=(x,a,b)=>Math.min(b,Math.max(a,x));
const fastLimit=128;

// Keep the 8 Hz client budget and all original status/ceremony timers.
// With a moderate crowd a second dispatch opportunity halves queueing
// delay. Above that budget stick to the original, larger batches.
export function startRelay(world){
 let middle;
 const interval=setInterval(()=>{
   clearTimeout(middle);
   world.tick();
   if(world.members.size&&world.members.size<=fastLimit)
     middle=setTimeout(()=>world.motion(),SYNC_MS/2);
 },SYNC_MS);
 return ()=>{clearInterval(interval);clearTimeout(middle)};
}

// One spatial index for the entire museum. The party link only determines
// priority. It never requires another world simulation or a global roster.
export class Ensemble{
 constructor({near=10,clock=Date.now}={}){
   this.clock=clock;this.near=limit(near,MAX_FRIENDS,18);
   this.members=new Map();this.groups=new Map();this.halls=Array(hallCount).fill(0);
   this.occupied=new Map();
   this.cells=Array.from({length:INDEX*INDEX},()=>[]);
   this.slots=new Uint16Array(ENTRANCES);
   this.next=1;this.step=0;this.changed=false;this.motionPending=false;
   this.prayers=SITES.map(()=>({recent:new Map(),total:0,changed:false}));
   this.total=0;this.bytes=0;this.packets=0;
 }
 join(socket,info){
   if(info?.v!==VERSION||typeof info.party!=='string'||(info.party&&!CODE.test(info.party)))return null;
   let party=info.party,full=false;
   if((this.groups.get(party)?.size||0)>=MAX_FRIENDS){party='';full=true}
   while(this.members.has(this.next))this.next=this.next%65535+1;
   const id=this.next;this.next=id%65535+1;
   const occupied=this.groups.get(party);
   const taken=new Set(occupied?[...occupied].map(p=>p.slot):[]);
   let slot=0,best=Infinity;
   for(let s=0;s<this.slots.length;s++){
     if(!taken.has(s)&&this.slots[s]<best){slot=s;best=this.slots[s]}
   }
   this.slots[slot]++;
   const p={socket,id,party,slot,x:6.56,z:7.69,yaw:13,pitch:13,altitude:0,level:0,seat:0,hall:0,cell:-1,
     action:0,started:-Infinity,bow:-Infinity,emoted:-Infinity,recipient:0,partner:0,keepUntil:0,
     rev:1,rankAt:0,roster:[],sent:new Map(),replace:true,
     cap:info.lite?Math.min(this.near,MAX_FRIENDS):this.near,
     tokens:28,credit:this.clock(),lag:0,active:false};
   this.members.set(id,p);this.halls[0]++;this.changed=true;
   if(party){
     if(!this.groups.has(party))this.groups.set(party,new Set());
     const group=this.groups.get(party);group.add(p);
     for(const guest of group)guest.rankAt=0;
   }
   socket.send(JSON.stringify({v:VERSION,id,party,full,epoch:this.clock(),number:this.members.size,
    slot,total:this.total,halls:this.halls,taken:[...this.occupied.keys()],
    scores:this.prayers.map(r=>r.total)}));
   return p;
 }
 relocate(p){
   const key=home(p.x,p.z);
   if(p.cell===key)return;
   this.unindex(p);p.cell=key;this.cells[key].push(p);p.rankAt=0;
 }
 unindex(p){
   if(p.cell<0)return;
   const list=this.cells[p.cell],i=list.indexOf(p);
   if(i!==-1){list[i]=list.at(-1);list.pop()}
   p.cell=-1;
 }
 leave(p){
   if(!p||!this.members.delete(p.id))return;
   if(p.seat)this.occupied.delete(p.seat);
   this.slots[p.slot]--;p.active=false;this.unindex(p);this.halls[p.hall]--;this.changed=true;
   if(p.party){
     const group=this.groups.get(p.party);
     group.delete(p);
     for(const q of group)q.rankAt=0;
     if(!group.size)this.groups.delete(p.party);
   }
 }
 receive(p,msg){
   const now=this.clock();
   p.tokens=Math.min(28,p.tokens+Math.max(0,now-p.credit)*.018);
   p.credit=now;
   if(--p.tokens<0)return false;
   const pose=readPose(msg);
   if(!pose)return false;
   const {x,z,level,yaw,pitch,action:a,altitude,seat,hall:h}=pose;
   // Claim and release on the same tick as the position, so a late
   // viewer never appears to sit in a second visitor's lap.
   if(seat!==p.seat){
     if(seat&&this.occupied.has(seat)){
       this.send(p,Buffer.from([BUSY,seat]));return true;
     }
     if(p.seat)this.occupied.delete(p.seat);
     if(seat)this.occupied.set(seat,p.id);
     p.seat=seat;this.changed=true;p.rankAt=0;
   }
   if(h!==p.hall){this.halls[p.hall]--;this.halls[h]++;p.hall=h}
   if(p.x!==x||p.z!==z||p.level!==level||p.yaw!==yaw||p.pitch!==pitch||p.altitude!==altitude){
     p.x=x;p.z=z;p.level=level;p.yaw=yaw;p.pitch=pitch;p.altitude=altitude;p.rev++;
     this.motionPending=true;
   }
   if(!p.active||a)this.motionPending=true;
   p.active=true;this.relocate(p);
   if(a===HOMAGE&&now-p.bow>=COOLDOWN-60){
     const q=this.members.get(pose.recipient);
     // An addressee must be an actual actor from this visitor's nearby
     // roster. Never turn a missing or distant guest into an artwork ID.
     if(!q?.active||q===p||!p.sent.has(q.id)||!inBowRange(p,q)||!facingVisitor(p,q,yaw*radian))return true;
     p.bow=p.started=now;p.action=HOMAGE;p.recipient=q.id;p.rev++;
     p.partner=q.id;q.partner=p.id;
     p.keepUntil=q.keepUntil=now+RETURN_MS;p.rankAt=q.rankAt=0;
   }else if(isEmote(a)&&now-p.emoted>=EMOTE_GAP&&now-p.bow>=BOW_TIME){
     p.emoted=now;p.action=a;p.started=now;p.rev++;
   }else if(isPrayer(a)&&now-p.bow>=COOLDOWN-60){
     p.bow=now;p.action=a;p.started=now;p.rev++;
     const shrine=this.prayers[a-1];
     shrine.recent.set(p.id,now);
     shrine.total++;this.total++;shrine.changed=true;
   }
   return true;
 }
 rank(p,now){
   const choices=[],ranks=[],friends=p.party?this.groups.get(p.party):null;
   // A full spatial cell is only sampled. Resolve bench neighbours from
   // the reservation table first so both partners stay in a group photo.
   const bench=p.seat?seats[p.seat-1].bench:null;
   if(bench)for(const s of bench.slots){
     const q=this.members.get(this.occupied.get(s.id));
     if(q&&q!==p&&q.active){choices.push(q);ranks.push(-2)}
   }
   const partner=now<p.keepUntil&&this.members.get(p.partner);
   if(partner?.active&&inBowRange(p,partner)&&!choices.includes(partner)){
     choices.push(partner);ranks.push(-1.5);
   }
   if(friends)for(const q of friends){
     if(choices.length===p.cap)break;
     if(q!==p&&q.active&&!choices.includes(q)){choices.push(q);ranks.push(-1)}
   }
   const first=choices.length;
   const dx=-Math.sin(p.yaw*radian),dz=-Math.cos(p.yaw*radian);
   const range=Math.ceil(DISTANCE/CELL);
   for(let v=-range;v<=range;v++)for(let u=-range;u<=range;u++){
     const list=this.cells[p.cell+cell(u,v)],n=list?.length||0;
     if(!n)continue;
     // Bound even the pathological case of hundreds of arrivals at one spot.
     const offset=n>SAMPLE?Math.imul(p.id,3413)%n:0;
     for(let k=0;k<Math.min(n,SAMPLE);k++){
       const q=list[(offset+k)%n];
       if(q===p||q===partner&&choices.includes(q)||friends?.has(q)||(bench&&q.seat&&seats[q.seat-1].bench===bench))continue;
       const x=q.x-p.x,z=q.z-p.z,d=x*x+z*z+(q.level===p.level||q.hall===p.hall?0:36);
       if(d>DISTANCE**2||d<(q.seat?.31:.88))continue;
       const side=q.hall!==p.hall?42:0;
       const personalSpace=q.seat?0:Math.max(0,7.2-d)*8.1;
       const score=(d+side+personalSpace)*(p.sent.has(q.id)?.73:1)*(x*dx+z*dz<0?1.93:1);
       if(choices.length>=p.cap&&score>=ranks[p.cap-1])continue;
       // Multiple visitors may have the same spawn or stand at the same
       // viewing point. Keep a single stable silhouette there. Friends stay
       // visible even if they are in a different hall.
       let conflict=-1;
       for(let i=0;i<choices.length;i++){
         const near=choices[i];
         if(q.level===near.level&&(q.x-near.x)**2+(q.z-near.z)**2<(q.seat&&near.seat?.435:.79)){conflict=i;break}
       }
       if(conflict!==-1){
         if(conflict<first||score>=ranks[conflict])continue;
         choices.splice(conflict,1);ranks.splice(conflict,1);
       }
       let j=first;
       while(j<choices.length&&(score>ranks[j]||(score===ranks[j]&&q.id>choices[j].id)))j++;
       if(j>=p.cap)continue;
       choices.splice(j,0,q);ranks.splice(j,0,score);
       if(choices.length>p.cap){choices.pop();ranks.pop()}
     }
   }
   if(p.sent.size!==choices.length||choices.some(q=>!p.sent.has(q.id)))p.replace=true;
   p.roster=choices;
   p.rankAt=now+385+((p.id*73)%166);
 }
 send(p,frame){
   const sock=p.socket;
   if(sock.readyState!==1)return;
   sock.send(frame,{binary:true,compress:false});
   this.bytes+=frame.length;this.packets++;
 }
 poses(p,now){
   if(now>=p.rankAt||p.roster.some(q=>!q.active))this.rank(p,now);
   const list=p.roster,full=p.replace;
   let n=0,extra=0;
   for(const q of list)if(full||p.sent.get(q.id)!==q.rev){
     n++;if(q.action===HOMAGE)extra+=2;
   }
   if(!full&&!n)return;
   const buf=Buffer.allocUnsafe(1+n*STRIDE+extra);buf[0]=full?FRAME:DELTA;
   if(full)p.sent.clear();
   let i=1;
   for(const q of list){
     if(!full&&p.sent.get(q.id)===q.rev)continue;
     buf.writeUInt16LE(q.id,i);buf.writeInt16LE(wireX(q),i+2);
     buf.writeInt16LE(Math.round(q.z*100)+(p.party&&p.party===q.party?OFFSET:0),i+4);
     buf[i+6]=q.yaw;buf.writeInt8(q.pitch,i+7);
     buf[i+8]=q.action;
     buf[i+9]=q.action?limit(Math.round((now-q.started)/20),0,255):0;
     buf[i+10]=q.altitude;
     p.sent.set(q.id,q.rev);i+=STRIDE;
     if(q.action===HOMAGE){buf.writeUInt16LE(q.recipient,i);i+=2}
   }
   p.replace=false;this.send(p,buf);
 }
 // Many simultaneous bows in the same hall become one small event per
 // active work. Listeners never receive the identities of the whole crowd.
 chorus(now){
   let list=[];
   for(let i=0;i<this.prayers.length;i++){
     const q=this.prayers[i];if(!q.changed&&(this.step%16||!q.recent.size))continue;
     for(const [id,at] of q.recent)if(now-at>=REPLY_MS)q.recent.delete(id);
     if(q.changed){q.changed=false;list.push(i)}
   }
   if(!list.length)return;
   const buf=Buffer.allocUnsafe(5+list.length*7);
   buf[0]=PRAYERS;buf.writeUInt32LE(this.total>>>0,1);
   let offset=5;
   for(const i of list){
     const q=this.prayers[i];buf[offset]=i+1;
     buf.writeUInt16LE(q.recent.size,offset+1);buf.writeUInt32LE(q.total>>>0,offset+3);offset+=7;
   }
   return buf;
 }
 status(){
   const buf=Buffer.alloc(SEAT_BITS+Math.ceil(seats.length/8));buf[0]=STATUS;
   buf.writeUInt16LE(this.members.size,1);
   this.halls.forEach((v,i)=>buf.writeUInt16LE(v,3+2*i));
   buf.writeUInt32LE(this.total>>>0,STATUS_TOTAL);
   for(const seat of this.occupied.keys())buf[SEAT_BITS+((seat-1)>>3)]|=1<<((seat-1)&7);
   this.changed=false;
   return buf;
 }
 // The intermediate send never advances the server clock or the lag
 // counter. All data still goes through poses(), including delta suppression.
 motion(){
   if(!this.motionPending||this.members.size>fastLimit)return;
   this.motionPending=false;
   const now=this.clock();
   for(const p of this.members.values()){
     if(p.active&&!p.lag&&p.socket.bufferedAmount<=8192)this.poses(p,now);
   }
 }
 tick(){
   this.motionPending=false;
   if(!this.members.size){
     if(this.step){this.step=0;for(const q of this.prayers){q.recent.clear();q.changed=false}}
     return;
   }
   const now=this.clock();this.step++;
   const status=(this.changed&&this.step%2===0)||this.step%16===0?this.status():null;
   const events=this.step%2===0?this.chorus(now):null;
   for(const p of this.members.values()){
     if(p.action&&now-p.started>=actionTime(p.action)){p.action=0;p.rev++}
   }
   for(const p of this.members.values()){
     if(p.socket.bufferedAmount>8192){
       p.replace=true;
       if(++p.lag>=80)p.socket.terminate();
       continue;
     }
     p.lag=0;
     if(status)this.send(p,status);
     if(events)this.send(p,events);
     if(p.active)this.poses(p,now);
   }
 }
}
