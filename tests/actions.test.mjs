import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {actions,commands,sector,actionKeys,assignKey,restoreKeys,actionFor,keyName} from '../src/bindings.js';
import {chuckles,laughBeat,laughTime,signTime} from '../src/gestures.js';
import {SITES,WAVE,SIGN,LAUGH,actionTime,isPrayer,isEmote} from '../src/protocol.js';

test('the wheel and four custom keys remain usable, unique and separate from movement and other commands',()=>{
 const defaults={pray:'KeyF',wave:'KeyJ',sign:'KeyT',laugh:'KeyL',wheel:'KeyR'};
 assert.deepEqual(restoreKeys(),defaults);
 const keys=restoreKeys();
 for(const code of [...'WASDQZCEXPKMGNHBV'].map(key=>'Key'+key).concat(['Home','Space','ShiftLeft','ControlRight','Slash','ArrowLeft','Escape','__proto__','',undefined])){
   assert.equal(assignKey(keys,'pray',code),false);
   assert.equal(actionFor(keys,code),undefined);
   assert.deepEqual(restoreKeys({...keys,wave:code}),defaults);
 }
 assert.deepEqual(keys,defaults);
 assert.deepEqual(restoreKeys({...keys,pray:keys.wave}),defaults);
 assert.equal(assignKey(keys,'pray','KeyT'),true);
 assert.equal(keys.sign,'KeyF');assert.equal(keys.pray,'KeyT');
 for(const [id] of commands)for(const code of actionKeys){
   const before=keys[id],other=actionFor(keys,code);
   assert.equal(assignKey(keys,id,code),true);
   assert.equal(new Set(Object.values(keys)).size,5);
   if(other&&other!==id)assert.equal(keys[other],before);
   assert.equal(actionFor(keys,code),id);
   assert.match(keyName(code),/^[A-Z0-9]$/);
   assert.deepEqual(restoreKeys(JSON.parse(JSON.stringify(keys))),keys);
 }
});

test('upgrading a four-key save keeps custom bindings even with J already taken',()=>{
 const old={pray:'KeyF',wave:'KeyR',sign:'KeyT',laugh:'KeyL'};
 assert.deepEqual(restoreKeys(old),restoreKeys());
 const keyed=restoreKeys({...old,pray:'KeyJ',sign:'Digit9'});
 assert.equal(keyed.pray,'KeyJ');assert.equal(keyed.sign,'Digit9');
 assert.equal(keyed.wheel,'KeyR');assert.equal(keyed.laugh,'KeyL');
 assert.equal(new Set(Object.values(keyed)).size,5);
 const free={...old,wave:'Digit5'};
 assert.deepEqual(restoreKeys(free),{...free,wheel:'KeyR'});
 assert.equal(old.wave,'KeyR');
 assert.equal(actions.some(([name])=>name==='wheel'),false);
});

test('the hub, the outer backdrop, and an unsteered flick cannot select a gesture',()=>{
 for(const [x,y] of [[0,0],[8,2],[0,-14],[0,101],[88,86]])assert.equal(sector(x,y,15,100),null);
 for(const [x,y,name] of [[0,-45,'wave'],[22,3,'laugh'],[9,24,'pray'],[-63,-55,'sign']]){
   assert.equal(sector(x,y,15,100),name);
   assert.equal(sector(x*30,y*30,15),name);
 }
});

test('action IDs are unambiguous and speech, hands and lips stay within the animation',()=>{
 assert.ok(SITES.length<Math.min(WAVE,SIGN,LAUGH));
 assert.equal(actionTime(0),0);
 for(let code=0;code<256;code++){
   assert.equal(isPrayer(code),SITES.some(site=>site.code===code));
   assert.equal(isEmote(code),[WAVE,SIGN,LAUGH].includes(code));
 }
 for(const [code,weight] of [[SIGN,signTime],[LAUGH,laughTime]]){
   const end=actionTime(code)/1000;
   assert.equal(weight(-.001),0);assert.equal(weight(0),0);
   assert.equal(weight(end),0);assert.equal(weight(end+.5),0);
   assert.equal(weight(end/2),1);
   for(let t=0;t<end;t+=1/120)assert.ok(weight(t)>=0&&weight(t)<=1);
 }
 assert.equal(laughBeat(.11),0); // the opening intake of breath
 for(const at of chuckles){
   assert.equal(laughBeat(at),1);
   assert.ok(laughBeat(at+.108)<.02);
 }
 assert.equal(laughBeat(actionTime(LAUGH)/1000),0);
});

test('the local laugh is one complete mono MP3 phrase with enough time for the jaw to settle',()=>{
 const data=readFileSync(new URL('../assets/audio/laughter.mp3',import.meta.url));
 assert.ok(data.length<50000);
 // Walk MPEG-1 Layer III frames without introducing a codec dependency.
 let offset=data.toString('ascii',0,3)==='ID3'?10+data.subarray(6,10).reduce((n,b)=>128*n+b,0):0;
 let seconds=0;
 while(offset<data.length){
   const header=data.readUInt32BE(offset);
   assert.equal(header>>>17,0x7ffd);
   const rate=[44100,48000,32000][(header>>10)&3];
   const kbps=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320][(header>>12)&15];
   assert.ok(rate&&kbps);
   assert.equal(header>>6&3,3);
   offset+=Math.floor(144000*kbps/rate)+(header>>9&1);
   seconds+=1152/rate;
 }
 assert.equal(offset,data.length);
 assert.ok(seconds>chuckles.at(-1)+.1&&seconds<actionTime(LAUGH)/1000);
});
