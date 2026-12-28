// Web push reaches a browser even when the Forno tab is asleep or closed.
const webpush=require('web-push')
const {digest}=require('./services.cjs')
// Only real push services, so nobody can make the server call other addresses.
const hosts=/(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/
function valid(sub){
  try{
    const {protocol,hostname,port}=new URL(sub.endpoint)
    return sub.endpoint.length<1000&&protocol==='https:'&&!port&&hosts.test(hostname)&&
      /^[\w-]{80,100}=*$/.test(sub.keys.p256dh)&&/^[\w-]{16,32}=*$/.test(sub.keys.auth)
  }catch{return false}
}
async function push(db,svc,deliver=webpush.sendNotification){
  // The keys are made once and kept in the database, so there is nothing to set up.
  const keys=await db(async t=>{
    const saved=await t.get('settings','push')
    if(saved)return saved
    const made={_id:'push',...webpush.generateVAPIDKeys()}
    await t.put('settings',made)
    return made
  })
  const vapidDetails={subject:svc.url.startsWith('https:')?svc.url:'https://example.com',publicKey:keys.publicKey,privateKey:keys.privateKey}
  const id=(role,endpoint)=>digest(role+':'+endpoint)
  const ownerOf=user=>user.subject||user.email
  async function send(role,owner,message){
    const rows=await db(async t=>{
      if(role==='user'&&(await t.get('profiles',owner))?.settings.notifications===false)return []
      const rows=await t.list('push',owner?{role,owner}:{role})
      if(role!=='admin')return rows
      const staff=await t.list('staff')
      return rows.filter(r=>r.member?staff.some(m=>m._id===r.owner&&m.version===r.member):r.owner===svc.admin)
    })
    await Promise.all(rows.map(async row=>{
      try{
        await deliver({endpoint:row.endpoint,keys:row.keys},JSON.stringify({role,...message}),
          {vapidDetails,TTL:3600,urgency:'high',timeout:8000})
      }catch(e){
        // 404 and 410 mean the browser no longer wants messages.
        if([404,410].includes(e.statusCode))await db(t=>t.remove('push',row._id))
        else console.error('Push failed:',e.statusCode||e.message)
      }
    }))
  }
  return {
    key:keys.publicKey,valid,
    save:(user,sub)=>db(async t=>{
      const owner=ownerOf(user),{role}=user,row={_id:id(role,sub.endpoint),role,owner,member:user.member||null,
        endpoint:sub.endpoint,keys:{p256dh:sub.keys.p256dh,auth:sub.keys.auth},saved:Date.now()}
      const others=(await t.list('push',{role,owner})).filter(r=>r._id!==row._id).sort((a,b)=>b.saved-a.saved)
      for(const old of others.slice(9))await t.remove('push',old._id)
      await t.put('push',row)
    }),
    forget:(user,endpoint)=>db(async t=>{
      const row=await t.get('push',id(user.role,String(endpoint)))
      if(row?.owner===ownerOf(user))await t.remove('push',row._id)
    }),
    send:(...args)=>send(...args).catch(e=>console.error('Push failed:',e.message))
  }
}
module.exports=push
