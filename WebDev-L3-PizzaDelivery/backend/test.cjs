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
