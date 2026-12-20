// Compare uncompressed JSON returned for the same room and the same poses.
// Seed all exhibits in a disposable in-memory database. Never contact a host.
import assert from 'node:assert/strict';
import {localDB} from './sqlite.mjs';
import {handleSync} from '../server/sync/http.mjs';
import {SITES,VERSION,packPose} from '../src/protocol.js';

const visitors=100,db=localDB(),origin='https://museum.invalid';
const known=SITES.length;
const pose=(i,action=0)=>Array.from(new Uint8Array(packPose(action?
 {x:.56,z:2.01,yaw:.32,pitch:0}:{x:(i%13-6)*1.05,z:Math.floor(i/13)-4,yaw:.25,pitch:.1},action)));
let bytesIn=0,bytesOut=0;
async function query(i,seq,hint,action=0){
 const body=JSON.stringify({v:VERSION,session:(i+1).toString(16).padStart(48,'0'),
   party:'',lite:false,pose:pose(i,action),seq,known:hint});
 const response=await handleSync(new Request(origin+'/api/sync',{method:'POST',
   headers:{origin,'content-type':'application/json'},body}),{DB:db});
 assert.equal(response.status,200);
 const data=await response.text();
 bytesIn+=Buffer.byteLength(body);bytesOut+=Buffer.byteLength(data);
 return JSON.parse(data);
}
try{
 const insert=db.db.prepare('INSERT INTO museum_prayers(code,total) VALUES (?,1)');
 for(let code=1;code<=known;code++)insert.run(code);
 for(let i=0;i<visitors;i++)assert.equal((await query(i,1)).scores.length,known);
 const samples=[];
 for(const [seq,receipt] of [[2,undefined],[3,known]]){
   bytesIn=bytesOut=0;
   for(let i=0;i<visitors;i++){
     const {scores,peers,halls}=await query(i,seq,receipt);
     assert.equal(scores.length,receipt?0:known);
     assert.equal(halls.reduce((n,x)=>n+x,0),visitors);
     if(!receipt)samples.push(peers);
     else assert.deepEqual(peers,samples[i]);
   }
   console.log(JSON.stringify({visitors,exhibits:known,mode:receipt?'unchanged':'full',
     requestBytes:bytesIn,responseBytes:bytesOut}));
 }
 const vote=await query(0,4,known,1);
 assert.equal(vote.scores.length,known);
 assert.equal(vote.scores.find(r=>r[0]===1)[1],2);
 for(let i=1;i<visitors;i++){
   const {scores}=await query(i,4,known);
   assert.equal(scores.reduce((sum,s)=>s[1]+sum,0),known+1);
 }
 console.log('All visitors received the new total.');
}finally{db.close()}
