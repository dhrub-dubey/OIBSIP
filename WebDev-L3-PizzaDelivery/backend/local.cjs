const {spawn}=require('node:child_process')
const fs=require('node:fs')
const path=require('node:path')
const {MongoClient}=require('mongodb')
const {setTimeout:delay}=require('node:timers/promises')
const start=require('./server.cjs')

async function local(){
  const root=path.join(process.env.LOCALAPPDATA||require('node:os').homedir(),'Forno','mongo')
  fs.mkdirSync(root,{recursive:true})
  const base=path.join(process.env.ProgramFiles||'C:/Program Files','MongoDB','Server')
  const binary=process.env.MONGOD_PATH||(fs.existsSync(base)&&fs.readdirSync(base).sort().reverse()
    .map(v=>path.join(base,v,'bin','mongod.exe')).find(file=>fs.existsSync(file)))||'mongod'
  const host='localhost:27027'
  const probe=require('node:net').createServer()
  await new Promise((resolve,reject)=>{
    probe.once('error',()=>reject(Error('Port 27027 is in use. Check whether Forno is already running.')))
    probe.listen(27027,'127.0.0.1',()=>probe.close(resolve))
  })
  const child=spawn(binary,['--dbpath',root,'--bind_ip','127.0.0.1','--port','27027',
    '--replSet','fornoLocal','--logpath',path.join(root,'mongo.log'),'--logappend'],{windowsHide:true})
  let failure
  child.on('error',e=>{failure=e})
  let client
  const openClient=()=>new MongoClient('mongodb://127.0.0.1:27027/?directConnection=true',{serverSelectionTimeoutMS:2000})
  try{
    for(let i=0;i<40;i++){
      if(failure||child.exitCode!==null)throw failure||Error('MongoDB stopped. See '+root)
      try{
        client??=openClient()
        const hello=await client.db('admin').command({hello:1})
        if(hello.setName==='fornoLocal'&&hello.isWritablePrimary)break
        if(hello.isreplicaset&&!hello.setName)
          await client.db('admin').command({replSetInitiate:{_id:'fornoLocal',members:[{_id:0,host}]}})
      }catch(e){
        if(e.name!=='MongoServerSelectionError'&&e.code!==23)throw e
        await client.close()
        client=null
      }
      await delay(500)
      if(i===39)throw Error('Replica set did not become ready')
    }
    process.env.MONGODB_URI='mongodb://127.0.0.1:27027/forno_local?replicaSet=fornoLocal&family=4'
    process.env.PORT=process.env.LOCAL_PORT||'3001'
    const {server}=await start(true,Number(process.env.PORT),{local:true})
    console.log('Persistent local MongoDB at',root)
    const stop=async()=>{
      server.close()
      await client.db('admin').command({shutdown:1,force:true}).catch(()=>{})
      process.exit()
    }
    process.once('SIGINT',stop)
    process.once('SIGTERM',stop)
    server.on('error',e=>{console.error(e.message);stop()})
    child.once('exit',()=>process.exit())
  }catch(e){child.kill();throw e}
}
local().catch(e=>{console.error(e.message);process.exit(1)})
