import {museumServer} from '../serve.mjs';
import {fileURLToPath} from 'node:url';
// Local review build. The diagnostic bundle is never included in releases.
import {watchFile} from 'node:fs';
const root=fileURLToPath(new URL('../review/',import.meta.url));
const server=museumServer({root});
watchFile(root+'manifest.json',{interval:200,persistent:false},()=>server.reload());
server.app.listen(4181,'127.0.0.1',()=>console.log('WebGL review http://127.0.0.1:4181/'));
process.once('SIGTERM',server.close);process.once('SIGINT',server.close);
