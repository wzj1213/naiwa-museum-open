// A portable proof sheet. It uses the same images, input handling, and
// source attributions as the gallery, but needs neither WebGL nor a server.
import {build} from 'esbuild';
import {readFileSync as read,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {releaseDir} from './archive.mjs';
import {join} from 'node:path';
import {printNotices} from './notices.mjs';
import {fileURLToPath} from 'node:url';
import {works,halls} from '../src/collection.js';
import editions from '../src/editions.json' with {type:'json'};
import credits from '../src/credits.json' with {type:'json'};
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const data=path=>{
 const mime={jpg:'image/jpeg',webp:'image/webp',woff2:'font/woff2'}[path.split('.').at(-1)];
 if(!mime)throw Error('Unknown file type '+path);
 return 'data:'+mime+';base64,'+read(path).toString('base64');
};
const files={},originals=readdirSync('art'),catalog=[];
for(const id of Object.keys(editions)){
 const work=works.find(w=>w.id===id),hall=halls[work.hall];
 const original=originals.find(f=>f.startsWith(id+'.'));
 files[id]=data('art/editions/'+id+'-imagegen.webp');
 files[id+'-source']=data('art/'+original);
 catalog.push({id,title:work.title,english:work.en,hall:hall.roman+'　'+hall.name,alt:work.alt,
   original:'art/'+original,credit:credits[id].credit,url:credits[id].url});
}
const readText=f=>read(f,'utf8'),shell=readText('src/shell.html');
const controls=shell.slice(shell.indexOf('<div class="zoom-pane"'),shell.indexOf('<button data-dismiss class="icon-btn close-zoom"'));
if(!['split-line','zoom-in','focus-detail'].every(id=>controls.includes('id="'+id+'"')))throw Error('Museum loupe missing');
const icons=shell.slice(shell.indexOf('<svg xmlns='),shell.indexOf('</defs>')+7)+'</svg>';
const css=['src/museum.css','src/viewer.css','tools/editions.css'].map(readText).join('\n')
 .replace('FONT_CN',data('assets/fonts/song.woff2')).replace('FONT_ROMAN',data('assets/fonts/cinzel.woff2'));
const {outputFiles}=await build({entryPoints:['tools/print-view.js'],platform:'browser',target:'es2022',bundle:true,minify:true,write:false});
const out=join(releaseDir(),'馆藏画质对照.html');
mkdirSync(releaseDir(),{recursive:true});
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>馆藏重绘对照 · 神圣奶蛙博物馆</title><style>${css}</style></head>
<body>${icons}
<header class="mast">
 <div class="brand"><svg class="crest" aria-hidden="true"><use href="#sigil"/></svg>
 <span><strong>神圣奶蛙博物馆</strong><small>Museum Sacrum Naiwa</small></span></div>
 <button id="record">来源与提示词<svg aria-hidden="true"><use href="#diagonal"/></svg></button>
</header>
<main class="portfolio">
 <section id="lightbox" aria-label="馆藏重绘对照" tabindex="-1">
   ${controls}
 </section>
 <section class="essay" aria-label="展签">
   <div class="caption" aria-live="polite">
     <div class="folio"><p id="room"></p><span id="number"></span></div>
     <h1 id="painting-title"></h1><p class="en" id="english"></p>
     <p id="edit-note"></p>
     <dl><div><dt>采集原图</dt><dd id="source-size"></dd></div><div><dt>AI 重绘</dt><dd id="paint-size"></dd></div></dl>
   </div>
   <p class="instruction">拖动金线对照，<span id="enlarge-hint">点画面放大</span></p>
 </section>
 <nav class="strip" aria-label="选择画作">
   <button class="icon-btn" id="previous-print" aria-label="上一幅" title="上一幅（←）"><svg class="flip"><use href="#arrow"/></svg></button>
   <div id="prints">${catalog.map(v=>'<button data-id="'+v.id+'" aria-label="'+v.title+'" title="'+v.title+'"><img alt="" src="'+data('assets/arrival/'+v.id+'-imagegen.webp')+'"></button>').join('')}</div>
   <button class="icon-btn" id="next-print" aria-label="下一幅" title="下一幅（→）"><svg><use href="#arrow"/></svg></button>
 </nav>
</main>
<dialog id="methods" aria-labelledby="record-title">
 <header><h2 id="record-title">来源与提示词</h2><button class="icon-btn" aria-label="关闭"><svg><use href="#close"/></svg></button></header>
 <div class="paper"><h3></h3><p>采集原图来自 <a target="_blank" rel="noopener noreferrer"></a>。</p>
 <p>馆方用内置 ImageGen 参照原图重绘。部分形状、笔触与颜色有变化。下方记录的是生成时的要求，实际像素尺寸见展签。</p>
 <p id="paths"></p><details open><summary>ImageGen 提示词</summary><p id="prompt" lang="en"></p></details>
 <details><summary>代码与素材许可</summary>${printNotices()}</details></div>
</dialog>
<script>window.files=${JSON.stringify(files)};window.catalog=${JSON.stringify(catalog).replaceAll('<','\\u003c')};</script>
<script>${outputFiles[0].text.replaceAll('</script','<\\/script')}</script></body></html>`;
writeFileSync(out,html);
console.log(out,(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB');
