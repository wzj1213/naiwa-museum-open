import {serveFunction} from '../../server/sync/turso.mjs';
export const config={path:'/api/sync'};
export default request=>serveFunction(request,process.env);
