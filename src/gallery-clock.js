import {$} from './base.js';
import {DAY_MS,TIME_RATE,DAWN,DUSK,countdown} from './hours.js';

// A disclosure, so the visitor can watch the light change and hear the
// bells with the dial open. There is no separate timer or time control.
export function galleryClock(){
 const button=$('clock'),panel=$('clock-panel');
 let last,minute=-1;
 const text=(id,value)=>{
   const node=$(id);
   if(node.textContent!==value)node.textContent=value;
 };
 const stamp=(id,value)=>{
   const node=$(id);
   if(node.dateTime!==value){node.dateTime=value;node.textContent=value}
 };
 const symbol=(id,value)=>{
   const use=$(id);
   if(use.getAttribute('href')!==value)use.setAttribute('href',value);
 };
 const turn=(id,angle,center)=>$(id).setAttribute('transform','rotate('+angle+' '+center+' '+center+')');
 $('dial-light').setAttribute('stroke-dasharray',(DUSK-DAWN)+' '+(24-DUSK+DAWN));
 turn('dial-light',DAWN*15+90,100);
 text('clock-rate',TIME_RATE+'×');text('clock-scale',TIME_RATE+' 倍速');
 text('clock-explain','现实 1 秒 = 馆内 '+TIME_RATE/60+' 分钟　·　'+DAY_MS/60000+' 分钟一昼夜');
 function details(info){
   const phase=info.nocturne?'#moon':'#day';
   text('clock-period',info.phase);
   stamp('clock-large',info.label);
   symbol('clock-sign',phase);
   symbol('dial-orb',phase);
   $('dial-stars').setAttribute('opacity',info.night.toFixed(3));
   const angle=info.hour*15-180;
   turn('dial-orbit',angle,100);
   $('dial-orb').setAttribute('transform','rotate('+(-angle)+' 100 27)');
   symbol('clock-next-sign',info.nocturne?'#day':'#moon');
   text('clock-next',info.nocturne?'距天亮':'距入夜');
   stamp('clock-change',info.changeAt);
   text('clock-countdown',countdown(info.changeIn));
   text('clock-next-bell','距'+info.next);
   stamp('clock-chime',info.chimeAt);
   text('clock-bell-countdown',countdown(info.remaining));
 }
 function open(show){
   panel.hidden=!show;
   button.setAttribute('aria-expanded',String(show));
   if(show)details(last);
   else if(panel.contains(document.activeElement))button.focus({preventScroll:true});
 }
 button.onclick=()=>open(panel.hidden);
 $('clock-close').onclick=()=>open(false);
 function outside(e){
   if(!panel.hidden&&!panel.contains(e.target)&&!button.contains(e.target))open(false);
 }
 document.addEventListener('pointerdown',outside,true);
 document.addEventListener('focusin',outside);
 document.addEventListener('pointerlockchange',()=>{if(!panel.hidden)open(false)});
 document.addEventListener('keydown',e=>{
   if(panel.hidden||e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return;
   if(e.key==='Escape'){
     e.preventDefault();e.stopPropagation();open(false);return;
   }
   if(!['Tab','Enter',' ','Shift'].includes(e.key))open(false);
 },true);
 return info=>{
   last=info;
   if(minute===info.minutes)return;
   minute=info.minutes;
   stamp('museum-time',info.label);
   text('clock-phase',info.phase);
   turn('hour-hand',minute*.5,22);
   turn('minute-hand',minute%60*6,22);
   button.setAttribute('aria-label','馆内时间 '+info.label+'，'+info.phase+'，'+TIME_RATE+' 倍速，查看昼夜与钟声');
   document.body.toggleAttribute('data-night',info.night>.54);
   if(!panel.hidden)details(info);
 };
}
