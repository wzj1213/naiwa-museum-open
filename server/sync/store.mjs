// Each poll is one atomic batch. No state is pinned to a function instance.
// Separate the database adapters from the Web Request/Response handler so
// D1 users do not have to bundle a database driver.
export function d1Store(db){
 return async batch=>{
   const results=await db.batch(batch.map(({sql,args})=>{
     const statement=db.prepare(sql);
     return args.length?statement.bind(...args):statement;
   }));
   return results.map(result=>result.results);
 };
}
