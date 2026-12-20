// KeyboardEvent.code keeps the physical keys stable across input methods.
export const actions=[
 ['pray','膜拜','prayer','KeyF'],
 ['wave','招手','hand-wave','KeyJ'],
 ['sign','以下犯上','two-fingers','KeyT'],
 ['laugh','奶蛙大笑','frog-smile','KeyL']
];
// Clockwise directions. Both a physical cursor and a locked FPS flick
// use the same dead zone and sector boundaries.
export const directions=['wave','laugh','pray','sign'];
export function sector(dx,dy,inner,outer=Infinity){
 const r=Math.hypot(dx,dy);
 if(r<inner||r>outer||!r)return null;
 return directions[Math.abs(dx)>Math.abs(dy)?dx>0?1:3:dy>0?2:0];
}
// The wheel is local input only. It must never produce a network gesture.
export const commands=[['wheel','动作轮盘','dial','KeyR'],...actions];
export const actionKeys=[
 ...Array.from('FIJLORTUY',letter=>'Key'+letter),
 ...Array.from('1234567890',number=>'Digit'+number)
];
export const keyName=code=>code.slice(-1);
export const actionFor=(bindings,code)=>commands.find(([name])=>bindings[name]===code)?.[0];
export function restoreKeys(saved){
 const defaults=Object.fromEntries(commands.map(([id,,,code])=>[id,code]));
 if(!saved)return defaults;
 const legacy=!Object.hasOwn(saved,'wheel');
 const ids=legacy?actions:commands;
 const codes=ids.map(([id])=>saved[id]);
 if(!codes.every(c=>actionKeys.includes(c))||new Set(codes).size!==ids.length)return defaults;
 const keys={...defaults};
 for(const [id] of ids){
   // Prior builds used R for waving. Move only the displaced key. A
   // customised J can still belong to another gesture.
   keys[id]=legacy&&saved[id]===defaults.wheel
     ?[defaults.wave,...actionKeys].find(c=>!codes.includes(c))
     :saved[id];
 }
 return keys;
}
export function assignKey(keys,id,code){
 if(!actionKeys.includes(code)||!commands.some(([key])=>key===id))return false;
 const other=actionFor(keys,code);
 if(other)keys[other]=keys[id];
 keys[id]=code;
 return true;
}
