// Run from the extracted release. Only the exact hashes in this release are
// requested. Deliberately bounded: this is a cache warmer, never a load test.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {WebSocket} from 'ws';
import {VERSION} from './src/protocol.js';
const args=process.argv.slice(2);
const address=args.find(x=>!x.startsWith('--'));
if(!address||args.includes('--help')){
 console.log('node warmup.mjs https://museum.example.com [--all] [--check]');
 process.exit(address?0:1);
}
const site=new URL(address);
const local=['localhost','127.0.0.1','[::1]'].includes(site.hostname);
if(site.username||site.password||site.search||site.hash||site.pathname!=='/'||
  !(site.protocol==='https:'||local&&site.protocol==='http:'))throw Error('请填写展馆的 HTTPS 根网址，或本机回环地址');
const source=name=>readFileSync(new URL('./web/'+name,import.meta.url));
const list=JSON.parse(source(args.includes('--all')?'manifest.json':'arrival.json'));
const hash=data=>createHash('sha256').update(data).digest('hex');
const expectedHtml=hash(source('index.html'));
async function request(key,tries=1){
 for(let i=0;i<=tries;i++){
   try{
    const response=await fetch(new URL(key,site),{signal:AbortSignal.timeout(30000),redirect:'error'});
    if(!response.ok)throw Error('HTTP '+response.status);
    const body=new Uint8Array(await response.arrayBuffer());
    return {hash:hash(body),h:response.headers,size:body.byteLength};
   }catch(e){if(i===tries)throw Error((key||'/')+' '+e.message)}
 }
}
const page=await request('');
if(page.hash!==expectedHtml)throw Error('首页与解压包不一致。请确认域名、版本、HTML 缓存和自动改写设置。');
async function warm(round){
 let cursor=0,size=0,hits=0,present=0,immutable=0,errors=0;
 const worker=async()=>{
   while(cursor<list.length){
     const key=list[cursor++];
     try{
       const part=/^assets\/[\w.-]+-([0-9a-f]{16})\.[a-z0-9]+$/.exec(key);
       if(!part)throw Error('资源清单格式异常');
       const data=await request(key);
       if(!data.hash.startsWith(part[1]))throw Error('内容不一致，请检查图片自动转换或脚本改写');
       size+=data.size;
       if(/immutable/i.test(data.h.get('cache-control')||''))immutable++;
       const info=[data.h.get('cf-cache-status'),data.h.get('x-cache'),data.h.get('cdn-cache-status')].filter(Boolean).join(' ');
       if(info||data.h.has('age'))present++;
       if(/\bhit\b/i.test(info)||Number(data.h.get('age'))>0)hits++;
     }catch(error){errors++;console.error(key,error.message)}
   }
 };
 await Promise.all(Array.from({length:4},worker));
 console.log('第 '+round+' 轮，内容校验通过 '+(list.length-errors)+' / '+list.length+'，解压后 '+(size/1e6).toFixed(2)+' MB，长期缓存标记 '+immutable+' 份。');
 if(present)console.log('有缓存状态头 '+present+' 份，可确认命中 '+hits+' 份。请另在 CDN 面板核实实际命中率。');
 else console.log('未收到可识别的 CDN 命中标记。直连本机时属于正常情况。');
 if(errors)throw Error('资源核对失败');
}
await warm(1);
if(args.includes('--check')){
 await warm(2);
 const url=new URL('/live',site);url.protocol=site.protocol==='https:'?'wss:':'ws:';
 const health=await fetch(new URL('/healthz',site),{signal:AbortSignal.timeout(13000),redirect:'error'});
 if(!health.ok)throw Error('健康检查失败');
 const state=await health.json();
 if(!state.ok)throw Error('服务未就绪');
 console.log('检测前在线 '+state.online+' / '+state.capacity);
 const visitor=new WebSocket(url,{origin:site.origin,handshakeTimeout:12000,perMessageDeflate:false});
 try{
   await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(Error('未收到同游确认')),15000);timer.unref();
     visitor.on('open',()=>visitor.send(JSON.stringify({v:VERSION,party:''})));
     visitor.once('message',(data,binary)=>{
       clearTimeout(timer);
       try{
         if(binary||JSON.parse(data.toString()).v!==VERSION)throw Error('同游版本不匹配');
         resolve();
       }catch(e){reject(e)}
     });
     visitor.on('error',reject);visitor.on('close',code=>reject(Error('同游连接中断 '+code)));
   });
   console.log('WebSocket 已成功加入展馆，测试访客随即退出。');
 }finally{visitor.terminate()}
}
