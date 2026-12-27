// Serialize local requests. MongoDB transactions protect multi-document changes.
async function connect(demo){
  let queue=Promise.resolve()
  if(demo){
    let data=new Map()
    return fn=>{
      const job=queue.then(async()=>{
        const copy=structuredClone(data)
        const result=await fn({
          get:(table,id)=>copy.get(table+':'+id),
          put:(table,row)=>copy.set(table+':'+row._id,row),
          remove:(table,id)=>copy.delete(table+':'+id),
          list:(table,filter={})=>[...copy].filter(([key,row])=>key.startsWith(table+':')&&
            Object.entries(filter).every(([k,v])=>row[k]===v)).map(([,row])=>row)
        })
        data=copy
        return result
      })
      queue=job.catch(()=>{})
      return job
    }
  }
  const {MongoClient}=require('mongodb')
  const client=await new MongoClient(process.env.MONGODB_URI).connect()
  const db=client.db()
  await db.collection('orders').createIndex({owner:1,state:1})
  await db.collection('users').createIndex({link:1})
  const run=fn=>client.withSession(session=>session.withTransaction(()=>fn({
    get:(table,id)=>db.collection(table).findOne({_id:id},{session}),
    put:(table,row)=>db.collection(table).replaceOne({_id:row._id},row,{session,upsert:true}),
    remove:(table,id)=>db.collection(table).deleteOne({_id:id},{session}),
    list:(table,filter={})=>db.collection(table).find(filter,{session}).toArray()
  })))
  run.close=()=>client.close()
  return run
}
module.exports=connect
