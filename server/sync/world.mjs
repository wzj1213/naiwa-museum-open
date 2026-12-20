import {hallLevel} from '../../src/upper.js';
import {OFFSET,BOW_TIME,COOLDOWN,ENTRANCES,hallCount,MAX_FRIENDS,REPLY_MS,VERSION,WAVE,SIGN,LAUGH,actionTime,isEmote,isPrayer,EMOTE_GAP,
 HOMAGE,RETURN_MS,maxVisitDistance,radian} from '../../src/protocol.js';

export const LEASE_MS=15000;
const sql=(sql,...args)=>({sql,args});

// Rank a bounded set, keeping a whole party and the other two members of
// the same bench even when the entrance is densely occupied. Coordinates
// in storage and on this wire are integral centimetres.
const nearby=`SELECT q.id,q.hall,q.x,q.z,q.yaw,q.pitch,q.altitude,q.waved,q.bowed,q.shrine,h.recipient,h.sent,
  coalesce(h.recipient=me.id,0) AS incoming,
  (q.party<>'' AND q.party=me.party) AS friend,
  coalesce((q.seat-1)/3=(me.seat-1)/3,0) AS on_bench,
  ((q.x-me.x)*(q.x-me.x)+(q.z-me.z)*(q.z-me.z)+
   CASE WHEN q.hall<>me.hall AND
     (q.hall>=13 AND (q.hall<=15 OR q.z<2200))<>
     (me.hall>=13 AND (me.hall<=15 OR me.z<2200)) THEN 360000 ELSE 0 END) AS d
 FROM museum_visitors AS me JOIN museum_visitors AS q ON q.id<>me.id
 LEFT JOIN museum_homages h ON h.sender=q.id AND h.sent>?
 WHERE me.token=? AND q.seq>0 AND
   (friend OR on_bench OR (d BETWEEN 8800 AND 3240000))
 ORDER BY on_bench DESC,incoming DESC,friend DESC,d,q.id LIMIT 48`;

// Keep the existing INTEGER and its time ordering on both D1 and Turso.
// Four milliseconds is below our 20 ms animation tick. Use the two low
// bits for the gesture, without 32-bit operations on epoch timestamps.
const gestures=[WAVE,SIGN,LAUGH,WAVE];
const stamp=(time,action)=>time-time%4+gestures.indexOf(action);
function peers(rows,cap,now){
 const people=[];
 for(const p of rows){
   const wire=p.x+OFFSET*hallLevel(p.hall,p.z/100);
   if(!p.friend&&!p.on_bench&&people.some(q=>(q[1]-wire)**2+(q[2]-p.z)**2<7300))continue;
   let action=0,age=0;
   const emote=gestures[p.waved%4],start=p.waved-p.waved%4;
   if(p.sent&&p.sent>Math.max(p.bowed,start)){action=HOMAGE;age=now-p.sent}
   else if(start>p.bowed&&now-start<actionTime(emote)){action=emote;age=now-start}
   else if(p.shrine&&now-p.bowed<BOW_TIME){action=p.shrine;age=now-p.bowed}
   people.push([p.id,wire,p.z,p.yaw,p.pitch,p.altitude,p.friend,action,Math.max(0,age)]);
   if(action===HOMAGE)people.at(-1).push(p.recipient);
   if(people.length>=cap)break;
 }
 return people;
}

// The store must execute the batch in one write transaction. The UNIQUE
// seat index elects one winner. A replayed sequence cannot move a visitor
// back in time or fire the prayer trigger twice.
export async function syncWorld(store,{token,seq,party,lite,pose,leave,known},{now,capacity,near}){
 if(leave){
   await store([sql('DELETE FROM museum_visitors WHERE token=?',token)]);
   return {left:true};
 }
 const {x,z,yaw,pitch,seat,altitude,hall,action}=pose;
 const batch=[sql('DELETE FROM museum_visitors WHERE seen<?',now-LEASE_MS)];
 if(seq===1)batch.push(sql(`INSERT OR IGNORE INTO museum_visitors(token,seen,party,slot)
    SELECT ?,?,CASE WHEN (SELECT count(*) FROM museum_visitors WHERE party=?)>=? THEN '' ELSE ? END,
      n % ? FROM (SELECT count(*) AS n FROM museum_visitors) WHERE n<?`,
    token,now,party,MAX_FRIENDS,party,ENTRANCES,capacity));
 let gesture='',params=[];
 const ready='NOT EXISTS (SELECT 1 FROM museum_homages WHERE sender=museum_visitors.id AND sent>?)';
 if(action===HOMAGE){
   const cx=Math.round(x*100),cz=Math.round(z*100),cut=now-COOLDOWN+60;
   // Keep both the sequence guard and the distance/heading checks inside
   // this transaction, using the other visitor's actual stored position.
   batch.push(sql('DELETE FROM museum_homages WHERE sent<=?',now-RETURN_MS));
   batch.push(sql(`INSERT OR REPLACE INTO museum_homages(sender,recipient,sent)
     SELECT me.id,q.id,? FROM museum_visitors me JOIN museum_visitors q
       ON q.id=? AND q.id<>me.id AND q.hall=? AND q.seq>0
     WHERE me.token=? AND me.seq<? AND me.bowed<=?
       AND NOT EXISTS (SELECT 1 FROM museum_homages WHERE sender=me.id AND sent>?)
       AND NOT EXISTS (SELECT 1 FROM museum_visitors WHERE seat=? AND id<>me.id)
       AND ((?-q.x)*(?-q.x)+(?-q.z)*(?-q.z)) BETWEEN 4225 AND ?
       AND ((?-q.x)*?+(?-q.z)*?)>=abs((?-q.x)*?-(?-q.z)*?)*?`,
     now,pose.recipient,hall,token,seq,cut,cut,seat||null,cx,cx,cz,cz,(maxVisitDistance*100)**2,
     cx,Math.sin(yaw*radian),cz,Math.cos(yaw*radian),cx,Math.cos(yaw*radian),cz,Math.sin(yaw*radian),1/Math.tan(Math.PI/7)));
 }else if(isEmote(action)){
   gesture=`, waved=CASE WHEN waved<=? AND bowed<=? AND ${ready} THEN ? ELSE waved END`;
   params=[now-EMOTE_GAP,now-BOW_TIME,now-BOW_TIME,stamp(now,action)];
 }else if(isPrayer(action)){
   gesture=`, shrine=CASE WHEN bowed<=? AND ${ready} THEN ? ELSE shrine END,
      bowed=CASE WHEN bowed<=? AND ${ready} THEN ? ELSE bowed END`;
   const last=now-COOLDOWN+60;
   params=[last,last,action,last,last,now];
 }
 batch.push(sql(`UPDATE OR IGNORE museum_visitors SET seq=?,seen=?,x=?,z=?,yaw=?,pitch=?,
     altitude=?,hall=?,seat=?${gesture} WHERE token=? AND seq<?`,
    seq,now,Math.round(x*100),Math.round(z*100),yaw,pitch,altitude,hall,seat||null,...params,token,seq));
 // A losing seat request also consumes its sequence. Replaying the old
 // request after the winner gets up must not take the newly free seat.
 if(seat)batch.push(sql('UPDATE museum_visitors SET seq=?,seen=? WHERE token=? AND seq<?',seq,now,token,seq));
 // Only the prayer trigger increments totals. The sum is a monotone
 // revision checked inside this transaction, after any accepted prayer.
 // Clients use voices only on a score change. Old clients omit the hint.
 const changed=known?'WHERE (SELECT sum(total) FROM museum_prayers)<>?':'';
 batch.push(
   sql('SELECT id,party,slot,seat,seq FROM museum_visitors WHERE token=?',token),
   sql('SELECT hall,count(*) AS n FROM museum_visitors GROUP BY hall'),
   sql('SELECT seat FROM museum_visitors WHERE seat IS NOT NULL'),
   sql(`SELECT p.code,p.total,coalesce(r.voices,0) AS voices FROM museum_prayers p
     LEFT JOIN (SELECT shrine,count(*) AS voices FROM museum_visitors
        WHERE bowed>? GROUP BY shrine) r ON p.code=r.shrine
     ${changed}`,now-REPLY_MS,...(known?[known]:[])),
   sql(nearby,now-RETURN_MS,token)
 );
 const [[self],counts,seats,scores,rows]=(await store(batch)).slice(-5);
 if(!self)return {reason:seq===1?'full':'expired'};
 const halls=Array(hallCount).fill(0);
 for(const {hall,n} of counts)halls[hall]=n;
 return {v:VERSION,epoch:now,id:self.id,slot:self.slot,full:!!party&&!self.party,
   halls,taken:seats.map(r=>r.seat),busy:seat&&self.seat!==seat?seat:0,
   scores:scores.map(s=>[s.code,s.total,s.voices]),
   peers:peers(rows,lite?Math.min(MAX_FRIENDS,near):near,now)};
}
