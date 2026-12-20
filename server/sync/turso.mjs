import {connect} from '@tursodatabase/serverless';
import {handleSync} from './http.mjs';

export function tursoStore(env){
 const url=env.TURSO_DATABASE_URL,authToken=env.TURSO_AUTH_TOKEN;
 if(!url||!authToken)return null;
 if(!/^(libsql|https):\/\//.test(url))throw Error('Use a secure Turso database URL');
 return async statements=>{
   // A client owns its transaction session. Do not reuse one between requests.
   const db=connect({url,authToken,defaultQueryTimeout:4500});
   try{
     return (await db.batch(statements,'immediate')).map(result=>result.rows);
   }finally{await db.close()}
 };
}
export function serveFunction(request,env){
 return handleSync(request,env,()=>tursoStore(env));
}
