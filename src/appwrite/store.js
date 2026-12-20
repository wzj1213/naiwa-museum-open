import {Account,Client,Databases,Permission,Query,Role} from 'appwrite';

// Only public identifiers belong in the client config. Verify the Appwrite
// session before subscribing to any visitor data.
const identifier=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,35}$/;
const fields=['endpoint','projectId','databaseId','collectionId','allowAnonymousSession'];
// Share one SDK connection across changes of party and returns from solo
// mode. The legacy SDK maintains a heartbeat for each Client it creates.
const page={},sessions=new WeakMap();
export function publicConfig(input){
 const invalid=()=>{throw Object.assign(Error('Invalid public Appwrite configuration'),{code:400})};
 if(!input||Object.keys(input).some(name=>!fields.includes(name)))invalid();
 const {endpoint,projectId,databaseId,collectionId,allowAnonymousSession=false}=input;
 if([projectId,databaseId,collectionId].some(id=>typeof id!=='string'||!identifier.test(id))||
   typeof allowAnonymousSession!=='boolean'||typeof endpoint!=='string')invalid();
 let url;
 try{url=new URL(endpoint)}catch{invalid()}
 const loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
 if((url.protocol!=='https:'&&!(loopback&&url.protocol==='http:'))||
   url.username||url.password||url.search||url.hash||!url.pathname.match(/\/v1\/?$/))invalid();
 return {endpoint:url.href.replace(/\/$/,''),projectId,databaseId,collectionId,allowAnonymousSession};
}

export async function openAppwrite(input,context=page){
 const {endpoint,projectId,databaseId,collectionId,allowAnonymousSession}=publicConfig(input);
 const previous=sessions.get(context);
 const client=previous?.endpoint===endpoint&&previous.projectId===projectId?previous.client:
   new Client().setEndpoint(endpoint).setProject(projectId);
 sessions.set(context,{endpoint,projectId,client});
 const account=new Account(client);
 let user;
 try{user=await account.get()}catch(error){
   if(error.code!==401||!allowAnonymousSession)throw error;
   await account.createAnonymousSession();
   user=await account.get();
 }
 if(!user?.$id)throw Object.assign(Error('No Appwrite session'),{code:401});
 const db=new Databases(client);
 const author=Role.user(user.$id);
 const permissions=[Permission.read(Role.users()),Permission.update(author),Permission.delete(author)];
 const channel='databases.'+databaseId+'.collections.'+collectionId+'.documents.';
 return {
   enter:(id,data)=>db.createDocument(databaseId,collectionId,id,data,permissions),
   write:(id,data)=>db.updateDocument(databaseId,collectionId,id,data),
   async leave(id){
     // pagehide may immediately destroy the JS context. Prepare the same
     // authenticated DELETE as the SDK, but allow it to outlive the page.
     const url=new URL(endpoint+'/databases/'+databaseId+'/collections/'+collectionId+'/documents/'+encodeURIComponent(id));
     const {uri,options}=client.prepareRequest('DELETE',url);
     const result=await fetch(uri,{...options,keepalive:true,redirect:'error'});
     if(!result.ok&&result.status!==404)throw Error('Could not leave the museum');
   },
   list({since,limit,hall,party}){
     const filters=[Query.greaterThan('$updatedAt',new Date(since).toISOString())];
     const match=[];
     if(hall!==undefined)match.push(Query.equal('hall',hall));
     if(party)match.push(Query.equal('party',party));
     if(match.length)filters.push(match.length===1?match[0]:Query.or(match));
     return db.listDocuments(databaseId,collectionId,[...filters,Query.orderDesc('$updatedAt'),Query.limit(limit)]);
   },
   readPeers(ids){
     // A single bounded read covers the gap while the legacy SDK reconnects.
     // Do not issue a GET for each visitor or read the entire hall.
     if(!ids.length||ids.length>10)throw RangeError('Invalid peer list');
     return db.listDocuments(databaseId,collectionId,[Query.equal('$id',ids),Query.limit(ids.length)]);
   },
   subscribe(ids,onChange){
     // Use legacy per-document channels. Never subscribe to the collection
     // as a fallback, even when the gateway lacks Realtime query support.
     if(!ids.length)return ()=>{};
     return client.subscribe(ids.map(id=>channel+id),event=>{
       if(event?.payload)onChange(event.payload,event.events?.some(s=>s.endsWith('.delete'))||false);
     });
   }
 };
}

export async function loadAppwrite(){
 const res=await fetch(new URL('./appwrite.json',location.href),{mode:'same-origin',cache:'no-store',redirect:'error'});
 if(!res.ok)throw Object.assign(Error('No public config'),{code:400});
 let input;
 try{input=await res.json()}catch{throw Object.assign(Error('Invalid config file'),{code:400})}
 return openAppwrite(input);
}
