// Optional Appwrite Function. Keep outside the static site. Never read the
// target, credentials, deletion switch or cutoff from an HTTP request body.
const id=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,35}$/;
function expired(doc,cutoff){
 if(!/^v[0-9a-f]{10}$/.test(doc?.$id)||!(Date.parse(doc.$updatedAt)<cutoff)||
    !/^[0-9a-f]{32}$/.test(doc.party)||!Number.isInteger(doc.hall)||doc.hall<0||doc.hall>17||
    !(doc.spot===doc.$id||/^s(?:[1-9][0-9]?|1[01][0-9]|120)$/.test(doc.spot))||
    typeof doc.state!=='string'||doc.state.length>160)return false;
 try{
   const state=JSON.parse(doc.state);
   if(!Array.isArray(state)||!state.every(Number.isSafeInteger))return false;
   if(state[0]===5)return state.length===14;
   if(state[0]!==6&&state[0]!==7)return false;
   return state[8]===(state[0]===7?252:124)?state.length===15&&state[14]>0&&state[14]<=0xffffffffff:state.length===14;
 }catch{return false}
}

export async function prune(env,key,request=fetch,now=Date.now()){
 const {APPWRITE_FUNCTION_API_ENDPOINT:endpoint,APPWRITE_FUNCTION_PROJECT_ID:project,
   NAIWA_DATABASE_ID:db,NAIWA_COLLECTION_ID:collection}=env;
 if(!key||!endpoint||![project,db,collection].every(s=>typeof s==='string'&&id.test(s)))throw Error('Setup');
 const base=new URL(endpoint);
 if(!['https:','http:'].includes(base.protocol)||base.username||base.password||base.search||base.hash||
   !base.pathname.endsWith('/v1')&&!base.pathname.endsWith('/v1/'))throw Error('Endpoint');
 const path=base.href.replace(/\/$/,'')+'/databases/'+db+'/collections/'+collection+'/documents';
 const cutoff=now-120000,dryRun=env.NAIWA_DELETE_STALE!=='1';
 const headers={'X-Appwrite-Project':project,'X-Appwrite-Key':key};
 async function call(url,method='GET'){
   const r=await request(url,{method,headers,redirect:'error',signal:AbortSignal.timeout(5000)});
   if(r.status===404&&url!==path&&!url.includes('?'))return null;
   if(!r.ok)throw Object.assign(Error('Appwrite request failed'),{status:r.status});
   return method==='GET'?r.json():true;
 }
 const filters=[{method:'lessThan',attribute:'$updatedAt',values:[new Date(cutoff).toISOString()]},
   {method:'orderAsc',attribute:'$updatedAt'},{method:'limit',values:[32]}];
 const params=new URLSearchParams(filters.map((q,i)=>['queries['+i+']',JSON.stringify(q)]));
 const rows=(await call(path+'?'+params)).documents;
 const candidates=rows.filter(doc=>expired(doc,cutoff));
 let deleted=0;
 if(!dryRun)for(let i=0;i<candidates.length;i+=4){
   await Promise.all(candidates.slice(i,i+4).map(async old=>{
     const url=path+'/'+old.$id;
     const current=await call(url);
     // A new heartbeat between listing and deletion cancels this candidate.
     if(current?.$id===old.$id&&current.$updatedAt===old.$updatedAt&&expired(current,cutoff)){
       if(await call(url,'DELETE'))deleted++;
     }
   }));
 }
 return {dryRun,scanned:rows.length,eligible:candidates.length,deleted};
}

export default async function main({req,res}){
 if(req.headers['x-appwrite-trigger']!=='schedule')return res.json({error:'Scheduled execution only'},403);
 try{return res.json(await prune(process.env,req.headers['x-appwrite-key']))}
 catch(error){return res.json({error:'Check function environment and document scopes',status:error.status||0},503)}
}
