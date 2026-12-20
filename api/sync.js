import {serveFunction} from '../server/sync/turso.mjs';
export default {fetch(request){return serveFunction(request,process.env)}};
