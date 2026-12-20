// Local-only D1 substitute for tests and benchmarks. Each batch is a
// transaction. Distinct handles can share a file, just like cold functions.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

export function localDB(path=':memory:'){
 const db=new DatabaseSync(path);
 db.exec('PRAGMA busy_timeout=2000;');
 db.exec(readFileSync(new URL('../server/sync/schema.sql',import.meta.url),'utf8'));
 const statements=new Map();
 function prepare(sql){
   if(!statements.has(sql))statements.set(sql,db.prepare(sql));
   const statement=statements.get(sql);
   const bind=(...args)=>()=>({results:statement.all(...args)});
   return Object.assign(bind(),{bind});
 }
 function batch(items){
   db.exec('BEGIN IMMEDIATE');
   try{
     const rows=items.map(query=>query());
     db.exec('COMMIT');
     return rows;
   }catch(error){
     db.exec('ROLLBACK');
     throw error;
   }
 }
 return {prepare,batch,close:()=>db.close(),db};
}
