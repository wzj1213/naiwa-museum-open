import {readFileSync} from 'node:fs';

// Keep a positive list. Never embed unrelated files from the licenses folder.
export const noticeFiles={
 'Naiwa Museum · MIT':'LICENSE',
 'Naiwa Museum · 素材说明':'NOTICE',
 'Cinzel':'licenses/Cinzel.txt',
 'Noto Serif SC':'licenses/Noto-Serif-SC.txt',
 'Three.js':'licenses/Three.txt',
 'Meshoptimizer':'licenses/Meshoptimizer.txt',
 'NaiWa-Universe':'licenses/NaiWa-Universe.txt',
 'NaiWa-Wallpaper':'licenses/NaiWa-Wallpaper.txt',
 'naiwa-art-style':'licenses/naiwa-art-style.txt'
};
export function gameNotices(mode){
 const entries={...noticeFiles};
 if(mode==='appwrite')entries['Appwrite Web SDK']='node_modules/appwrite/LICENSE';
 return Object.fromEntries(Object.entries(entries).map(([label,path])=>
   [label,readFileSync(new URL('../'+path,import.meta.url),'utf8')]));
}
export function printNotices(){
 const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 return Object.entries(gameNotices('file')).map(([name,text])=>
   '<h4>'+escape(name)+'</h4><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+escape(text)+'</pre>').join('');
}
