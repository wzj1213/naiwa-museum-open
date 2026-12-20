import {handleSync} from '../server/sync/http.mjs';

// Use this entry when the host binds a D1 database but does not provide
// stateful WebSocket objects. Assets never travel through the database.
export default {
 fetch(request,env){
   const path=new URL(request.url).pathname;
   if(path==='/api/sync')return handleSync(request,env);
   return env.ASSETS.fetch(request);
 }
};
