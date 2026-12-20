// A build has exactly one transport. Static deployments never probe /live.
// Only an explicitly configured public socket address can enter the bundle.
export function hosting(argv,env={}){
 const flags=['--static','--serverless','--worker','--web','--appwrite'].filter(f=>argv.includes(f));
 if(flags.length>1)throw Error('Choose one build target');
 const [flag]=flags,dist=!!flag&&flag!=='--web';
 const ws=env.MUSEUM_WS_URL?.trim();
 if(flag==='--appwrite'){
   if(ws)throw Error('Unset MUSEUM_WS_URL for the Appwrite build');
   return {dist,mode:'appwrite',socket:''};
 }
 if(ws&&dist){
   const url=new URL(ws);
   if((url.protocol!=='wss:'&&!(url.protocol==='ws:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))||
      url.username||url.password||url.search||url.hash)
     throw Error('MUSEUM_WS_URL must be a public wss:// URL without credentials, query or fragment');
   return {dist,mode:'ws',socket:url.href};
 }
 return {dist,mode:flag==='--static'?'static':flag==='--serverless'?'http':'ws',socket:''};
}
