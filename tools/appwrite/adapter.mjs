import {build} from 'esbuild';

// Package and test the exact same browser adapter. A source checkout can
// run the local benchmarks without an old release archive on disk.
export function bundleAdapter(outfile){
 return build({entryPoints:['src/appwrite/index.js'],outfile,
   format:'esm',platform:'browser',target:'es2022',bundle:true,legalComments:'inline'});
}
