const test=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const start=require('./server.cjs')
const {quote,recipes}=require('./menu.cjs')
test('server sets prices and rejects malformed combinations',()=>{
  assert.equal(quote(recipes[0].picks),264)
  for(const ids of [[0,5],[0,5,10,14,14],[0,1,10],[0,5,10,98]])assert.throws(()=>quote(ids))
})
test('customer, payment, inventory, kitchen and reset',async t=>{
  const {server,tick}=await start(true,0)
  t.after(()=>server.close())
  await once(server,'listening')
  async function call(path,body,token='',status=200){
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
      method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(4000)})
    const data=await res.json()
    assert.equal(res.status,status,path+' '+JSON.stringify(data))
    return data
  }
  const user={email:'customer@example.test',password:'Hello12345'}
  const account=await call('auth/register',user)
  await call('auth/login',user,'',400)
  await call('auth/verify',{code:account.link.split('=')[1]})
  const {token}=await call('auth/login',user)
  const admin=(await call('auth/admin',{email:'admin@forno.test',password:'FornoDemo123!'})).token
  await call('admin/orders',null,token,403)
  await call('admin/stock',{id:0,value:1},admin)
  const order={picks:recipes[0].picks,address:'Demo street, Kolkata',total:1}
  const {_id,total}=await call('customer/order',order,token)
  assert.equal(total,264)
  const retry=await call('customer/order',{...order,picks:[0,5,10,21,14],address:'New address, Kolkata'},token)
  assert.equal(retry._id,_id)
  assert.equal(retry.address,'New address, Kolkata')
  assert.equal((await call('menu')).counts[5],49)
  await call('customer/order',{...order,picks:recipes[5].picks.with(0,0)},token,409)
  await call('customer/confirm/'+_id,{success:false},token,409)
  for(let i=0;i<2;i++)await call('customer/confirm/'+_id,{success:true},token)
  assert.equal((await call('menu')).counts[5],49)
  assert.equal((await call('admin/orders',null,admin)).length,1)
  await call('customer/order',order,token,409)
  await call('admin/stock',{id:0,value:5},admin)
  const pair=await Promise.all([call('customer/order',order,token),call('customer/order',order,token)])
  assert.equal(pair[0]._id,pair[1]._id)
  assert.notEqual(pair[0]._id,_id)
  assert.equal((await call('menu')).counts[0],4)
  for(const stage of [1,2])await call('admin/status/'+_id,{stage},admin)
  assert.equal((await call('customer/orders',null,token))[0].stage,2)
  await tick()
  const reset=await call('auth/forgot',{email:user.email})
  await call('auth/reset',{code:reset.link.split('=')[1],password:'Changed123'})
  await call('customer/orders',null,token,401)
  await call('auth/login',{...user,password:'Changed123'})
})

test('Supabase customers use verified IDs and cannot access kitchen routes',async t=>{
  const provider=require('node:http').createServer((req,res)=>{
    res.setHeader('Content-Type','application/json')
    if(req.url==='/auth/v1/settings')return res.end(JSON.stringify({external:{google:true}}))
    const id=req.headers.authorization?.split(' ')[1]
    if(req.url!=='/auth/v1/user'||!['first','second','pending'].includes(id)){
      res.statusCode=401
      return res.end(JSON.stringify({message:'Invalid session'}))
    }
    res.end(JSON.stringify({id,email:'shared@example.test',email_confirmed_at:id==='pending'?null:new Date().toISOString(),
      user_metadata:{role:'admin'}}))
  }).listen(0,'127.0.0.1')
  await once(provider,'listening')
  t.after(()=>provider.close())
  const {server}=await start(true,0,{supabase:{
    SUPABASE_URL:'http://127.0.0.1:'+provider.address().port,SUPABASE_PUBLISHABLE_KEY:'sb_publishable_example'
  }})
  await once(server,'listening')
  t.after(()=>server.close())
  async function call(path,token,body,status=200){
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      method:body?'POST':'GET',body:body?JSON.stringify(body):undefined
    })
    assert.equal(response.status,status,path)
    return response.json()
  }
  assert.equal((await call('config','first')).supabase.google,true)
  await call('auth/register','first',{},403)
  await call('admin/orders','first',null,403)
  await call('customer/orders','pending',null,401)
  await call('customer/orders','invalid',null,401)
  const order=await call('customer/order','first',{picks:recipes[0].picks,address:'Test address'})
  const other=await call('customer/order','second',{picks:recipes[0].picks,address:'Test address'})
  assert.notEqual(other._id,order._id)
  await call('customer/confirm/'+order._id,'second',{success:true},404)
  await call('customer/confirm/'+order._id,'first',{success:true})
  assert.equal((await call('customer/orders','first')).length,1)
  assert.equal((await call('customer/orders','second')).length,0)
})

test('kitchen team logins, live updates and permissions',async t=>{
  const {server}=await start(true,0)
  t.after(()=>server.close())
  await once(server,'listening')
  const base='http://127.0.0.1:'+server.address().port+'/api/'
  async function call(path,body,token='',status=200){
    const res=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:body&&JSON.stringify(body),signal:AbortSignal.timeout(4000)})
    const data=await res.json()
    assert.equal(res.status,status,path+' '+JSON.stringify(data))
    return data
  }
  const user={email:'customer@example.test',password:'Hello12345'}
  await call('auth/verify',{code:(await call('auth/register',user)).link.split('=')[1]})
  const customer=(await call('auth/login',user)).token
  const owner=(await call('auth/admin',{email:'admin@forno.test',password:'FornoDemo123!'})).token
  await call('admin/team',{email:'x@example.test'},'',403)
  await call('admin/team',{email:'x@example.test'},customer,403)
  await call('admin/team',{email:'not-an-email'},owner,400)
  await call('admin/team',{email:'ADMIN@forno.test'},owner,400)
  const {password}=await call('admin/team',{email:'Cook@example.test'},owner)
  assert.match(password,/^(\w{4}-){3}\w{4}$/)
  await call('admin/team',{email:'cook@example.test'},owner,429)
  await call('auth/admin',{email:'cook@example.test',password:'wrong-password'},'',401)
  const cook=(await call('auth/admin',{email:'cook@example.test',password})).token
  await call('admin/orders',null,cook)
  await call('customer/orders',null,cook,401)
  await call('admin/team',{email:'waiter@example.test'},cook)
  const team=await call('admin/team',null,cook)
  assert.equal(team.owner,false)
  assert.deepEqual(team.members.map(m=>m.by),[undefined,'admin@forno.test','cook@example.test'])
  assert.ok(!JSON.stringify(team).includes('password'))
  await call('admin/team/remove',{email:'waiter@example.test'},cook,403)

  const stop=new AbortController()
  t.after(()=>stop.abort())
  const open=async(role,token)=>{
    const res=await fetch(base+role+'/live',{headers:{Authorization:'Bearer '+token},signal:stop.signal})
    assert.equal(res.status,200)
    const reader=res.body.getReader()
    const next=async()=>new TextDecoder().decode((await reader.read()).value)
    assert.match(await next(),/changed/)
    return next
  }
  assert.equal((await fetch(base+'customer/live')).status,401)
  assert.equal((await fetch(base+'admin/live',{headers:{Authorization:'Bearer '+customer}})).status,403)
  const kitchenNext=await open('admin',cook),customerNext=await open('customer',customer)
  const order=await call('customer/order',{picks:recipes[0].picks,address:'Demo street, Kolkata'},customer)
  await call('customer/confirm/'+order._id,{success:true},customer)
  assert.match(await kitchenNext(),/changed/)
  assert.match(await customerNext(),/changed/)
  await call('admin/status/'+order._id,{stage:1},cook)
  assert.match(await customerNext(),/changed/)
  assert.equal((await call('customer/orders',null,customer))[0].stage,1)

  await call('admin/team/remove',{email:'cook@example.test'},owner)
  await call('admin/orders',null,cook,403)
  await call('auth/admin',{email:'cook@example.test',password},'',401)
  const again=await call('admin/team',{email:'cook@example.test'},owner)
  await call('admin/orders',null,cook,403)
  await call('auth/admin',{email:'cook@example.test',password:again.password})
})

test('push goes only to the right people and only to real push services',async t=>{
  const sent=[]
  let gone=false
  const deliver=async(sub,body)=>{
    if(gone)throw Object.assign(Error('gone'),{statusCode:410})
    sent.push([sub.endpoint.split('/').pop(),JSON.parse(body)])
  }
  const {server}=await start(true,0,{deliver})
  t.after(()=>server.close())
  await once(server,'listening')
  async function call(path,body,token='',status=200){
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:body?'POST':'GET',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(4000)})
    const data=await res.json()
    assert.equal(res.status,status,path+' '+JSON.stringify(data))
    return data
  }
  const settle=()=>new Promise(r=>setTimeout(r,60))
  const sub=(name,host='https://fcm.googleapis.com')=>({subscription:{endpoint:host+'/fcm/send/'+name,keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}}})
  const join=async email=>{
    const user={email,password:'Hello12345'}
    await call('auth/verify',{code:(await call('auth/register',user)).link.split('=')[1]})
    return (await call('auth/login',user)).token
  }
  const [ann,ben]=[await join('ann@example.test'),await join('ben@example.test')]
  const owner=(await call('auth/admin',{email:'admin@forno.test',password:'FornoDemo123!'})).token
  const {password}=await call('admin/team',{email:'cook@example.test'},owner)
  const cook=(await call('auth/admin',{email:'cook@example.test',password})).token
  assert.match((await call('config')).push,/^[\w-]{80,}$/)
  await call('customer/push',sub('x'),'',401)
  await call('admin/push',sub('x'),ann,403)
  for(const host of ['http://fcm.googleapis.com','https://127.0.0.1','https://fcm.googleapis.com.evil.test','https://fcm.googleapis.com:8443'])
    await call('customer/push',sub('x',host),ann,400)
  await call('customer/push',{},ann,400)
  await call('customer/push',sub('ann'),ann)
  await call('customer/push',sub('ben'),ben)
  await call('admin/push',sub('owner'),owner)
  await call('admin/push',sub('cook'),cook)
  const buy=async()=>{
    const {_id}=await call('customer/order',{picks:recipes[0].picks,address:'Demo street, Kolkata'},ann)
    await call('customer/confirm/'+_id,{success:true},ann)
    await settle()
    return _id
  }
  const id=await buy()
  assert.deepEqual(sent.map(s=>s[0]).sort(),['cook','owner'])
  assert.equal(sent[0][1].body,'Margherita · ₹264')
  assert.ok(!JSON.stringify(sent).includes('Demo street'))
  sent.length=0
  await call('admin/status/'+id,{stage:1},owner)
  await settle()
  assert.deepEqual(sent.map(s=>[s[0],s[1].role,s[1].body]),[['ann','user','Your Margherita is now: In Kitchen']])
  sent.length=0
  await call('admin/team/remove',{email:'cook@example.test'},owner)
  await buy()
  assert.deepEqual(sent.map(s=>s[0]),['owner'])
  sent.length=0
  await call('customer/push/remove',{endpoint:sub('ann').subscription.endpoint},ben)
  await call('admin/push/remove',{endpoint:sub('owner').subscription.endpoint},owner)
  await buy()
  assert.equal(sent.length,0)
  gone=true
  await call('admin/status/'+id,{stage:2},owner)
  await settle()
  gone=false
  const again=await buy()
  await call('admin/status/'+again,{stage:1},owner)
  await settle()
  assert.equal(sent.length,0)
})
