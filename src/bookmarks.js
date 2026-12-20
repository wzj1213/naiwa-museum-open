// Share only the exhibit ID. The recipient chooses a walkable reading
// position locally, without inheriting the sender’s session or party.
export function exhibitLink(href,id){
 const url=new URL(href);
 if(!['http:','https:'].includes(url.protocol))return null;
 url.username=url.password=url.search=url.hash='';
 url.searchParams.set('work',id);
 return url.href;
}
export function linkedExhibit(id,exhibits){
 return id?exhibits.find(ex=>ex.work.id===id)??null:null;
}

export const bookmarkKey='naiwa.museum.bookmarks.v1';
export function savedWorks(value,works){
 try{
   const raw=JSON.parse(value);
   if(Array.isArray(raw)){
     const ids=new Set(raw);
     return new Set(works.filter(w=>ids.has(w.id)).map(w=>w.id));
   }
 }catch{}
 return new Set();
}
