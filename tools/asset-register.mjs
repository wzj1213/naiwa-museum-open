// This is a local inventory, never a network fetch or a rights grant.
// Keep an upstream statement tied to the local file that was reviewed.
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {works,halls} from '../src/collection.js';
import credits from '../src/credits.json' with {type:'json'};
import editions from '../src/editions.json' with {type:'json'};
import finishes from '../src/finishes.json' with {type:'json'};
import wallpaper from '../licenses/wallpaper.json' with {type:'json'};

process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const images=new Map();
for(const name of readdirSync('art').sort().filter(f=>/\.(?:jpg|png|webp)$/.test(f))){
 const id=name.split('.')[0];
 if(images.has(id))throw Error('Ambiguous artwork ID '+id);
 images.set(id,'art/'+name);
}
const index=new Map();
for(const work of works){
 if(!work.authored&&!credits[work.id]&&!work.original)throw Error('Missing source for '+work.id);
 for(const id of [work.id,work.original,...work.parallel||[]].filter(Boolean)){
   if(index.has(id))throw Error('Duplicate credit ID '+id);
   index.set(id,work);
 }
}
const used=new Set();
function files(...paths){
 return paths.map(path=>{
   if(!existsSync(path))throw Error('Missing '+path);
   used.add(path);
   return '['+path+'](../'+path+')';
 }).join('<br>');
}
const link=(text,href)=>{
 const url=new URL(href);
 if(url.protocol!=='https:'||url.password||url.username)throw Error('Invalid source '+href);
 return '['+text.replaceAll('|','&#124;')+']('+url.href.replaceAll('(','%28').replaceAll(')','%29')+')';
};
const groups=new Map();
function add(group,fields){
 if(!groups.has(group))groups.set(group,[]);
 groups.get(group).push('| '+fields.join(' | ')+' |');
}
const model={herald:'angel',sentinel:'frog',ascension:'god'};
const known='上游有许可记录',pending='待确认';
const evidence=new Set(Object.keys(wallpaper.items));
const editionsSeen=new Set(Object.keys(editions));
let reviewed=0;
const recording={id:'laughter',label:'捧腹大笑',kind:'音频',location:'动作轮盘 · L',title:'网络笑声，约 3.7 秒',
 library:'MemeBako',credit:'MemeBako',url:'https://memebako.com/meme/nailong/laugh',paths:['assets/audio/laughter.mp3']};
const records=[];
add(pending+' · 音频',[recording.id,'捧腹大笑，约 3.7 秒',link(recording.credit,recording.url),files(...recording.paths)]);
for(const [id,c] of Object.entries(credits).sort(([a],[b])=>a<b?-1:a>b?1:0)){
 const work=index.get(id),image=images.get(id);
 if(!work||!image)throw Error('No matching exhibit or image for '+id);
 const paths=[image],tile='assets/arrival/'+id+'.webp';
 if(existsSync(tile))paths.push(tile);
 if(editionsSeen.delete(id))paths.push('art/editions/'+id+'-imagegen.webp','assets/arrival/'+id+'-imagegen.webp');
 if(Object.hasOwn(model,id)){
   for(const dir of ['model','arrival'])paths.push('assets/'+dir+'/'+model[id]+'.glb');
   if(id==='ascension')paths.push('assets/model/bronze.glb','preview/garden-4k.jpg');
 }
 const label=work.title+(work.id===id?'':work.original===id?'（参考图）':'（异本）');
 const source=link(c.credit,c.url)+(c.image===c.url?'':' · '+link('原文件',c.image));
 const record=wallpaper.items[id];
 const hall=halls[work.hall];
 records.push({...c,id,label,paths,order:works.indexOf(work),location:hall.roman+' · '+hall.name,
   kind:Object.hasOwn(model,id)?'三维模型':'图像',terms:record?.license||''});
 if(record){
   if(c.library!=='NaiWa Wallpaper'||decodeURI(c.image)!=='https://raw.githubusercontent.com/Nailong-Studio/NaiWa-Wallpaper/main/'+record.file||
      !record.source.startsWith(c.credit)||!record.license.startsWith('MIT')||record.localSha256!==sha(image))
     throw Error('Recheck upstream evidence for '+id+' before reusing it');
   evidence.delete(id);reviewed++;
   add(known,[id,label,source+'<br>'+record.license,files(...paths)]);
 }else{
   const kind=Object.hasOwn(model,id)?'模型及预览':'图像';
   add(pending+' · '+c.library+' '+kind,[id,label,source,files(...paths)]);
 }
}
if(evidence.size||editionsSeen.size)throw Error('Unmatched records '+[...evidence,...editionsSeen].join(', '));
const extras=[];
function register(label,...paths){extras.push('| '+label+' | '+files(...paths)+' |')}
for(const [id,path] of images){
 if(used.has(path))continue;
 const work=index.get(id);
 if(!work?.authored&&id!=='angel')throw Error('Uncredited artwork '+id);
 const paths=[path];
 if(id==='angel')paths.push('assets/arrival/angel.webp','assets/model/prayer.bin','assets/model/relief.bin');
 register(work.title+' · '+(id==='angel'?'造像与概念图':'程序造像预览'),...paths);
}
for(const [id,[code,author,name]] of Object.entries(finishes)){
 const url=author==='ambientCG'?'https://ambientcg.com/view?id=':'https://polyhaven.com/a/';
 register(link(name+' · '+author,url+code)+' · CC0',...['finishes','arrival'].flatMap(dir=>['','Surface'].map(end=>'assets/'+dir+'/'+id+end+'.webp')));
}
for(const id of ['canticle','court','fresco','ivory','rose','strip','tuscany','zenith']){
 const label=id==='zenith'?link('卷云 · Poly Haven','https://polyhaven.com/a/waterkloof_farm')+' · CC0':'场景与装饰 · '+id;
 register(label,'assets/stone/'+id+'.webp','assets/arrival/'+id+'.webp');
}
register('Cinzel 和 Noto Serif SC · OFL','assets/fonts/cinzel.woff2','assets/fonts/song.woff2');
register('动作轮盘与游戏截图 · 随画面所含素材复核','assets/ui/gestures.webp','preview/cupola-4k.jpg','preview/players-4k.jpg');
for(const root of ['art','assets','preview']){
 for(const entry of readdirSync(root,{recursive:true,withFileTypes:true})){
   if(entry.name.startsWith('.')||entry.isDirectory())continue;
   const path=relative('.',join(entry.parentPath,entry.name)).split(sep).join('/');
   if(!used.has(path)||!entry.isFile())throw Error('Add the file to the inventory: '+path);
 }
}
const count=Object.keys(credits).length+1,unconfirmed=count-reviewed;
const lines=['# 馆藏与声音的来源清单','',
 '[使用条件](../THIRD_PARTY.md) · [馆藏元数据](../src/credits.json) · [上游记录摘录](../licenses/wallpaper.json)','',
 '按来源计有 **'+count+' 项**，其中 **'+unconfirmed+' 项待确认**，'+reviewed+' 项有上游许可记录。原图、异本、参考图和音轨分别登记，同一来源的缩略图、重绘和模型变体并入同一行。展厅内共有 '+works.length+' 件展品。','',
 '对外使用前，逐项核实署名、展示、改编及随源码和成品再分发的范围。记录只说明已查到的来源。原作、角色及其他第三方权利仍需单独考虑。','',
 '表中链接指向来源及本地文件。图片可能已转码或缩小。游戏截图、录屏、内嵌文件及构建时生成的资源包也可能包含这些素材。',''];
for(const [name,rows] of [...groups].sort(([a],[b])=>Number(a===known)-Number(b===known))){
 lines.push('## '+name+'（'+rows.length+'）','','| 编号 | 展名或用途 | 署名与出处 | 本地文件及关联版本 |','| --- | --- | --- | --- |',...rows,'');
}
lines.push('## 场景、程序造像与其他素材','','下表按用途列出配套文件，许可和制作说明见[素材说明](../THIRD_PARTY.md)。截图还需核对画面中的作品。','',
 '| 内容 | 文件 |','| --- | --- |',...extras,'',
 '本表由 [登记工具](../tools/asset-register.mjs) 生成。替换素材时先更新出处和许可依据，再运行 npm run docs:assets。','');
const output='docs/ASSETS.md',markdown=lines.join('\n');
if(process.argv.includes('--write'))writeFileSync(output,markdown);
else if(readFileSync(output,'utf8').replaceAll('\r\n','\n')!==markdown)throw Error('Outdated inventory. Review changes and run npm run docs:assets');
console.log(works.length+' exhibits, '+used.size+' media files. '+reviewed+' upstream records, '+unconfirmed+' sources awaiting review.');
if(process.argv.includes('--html')){
 const {reviewPage}=await import('./rights/build.mjs');
 reviewPage([...records.sort((a,b)=>a.order-b.order),recording]);
}
