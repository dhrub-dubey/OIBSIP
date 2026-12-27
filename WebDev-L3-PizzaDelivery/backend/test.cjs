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
  await call('customer/order',order,token,409)
  await call('customer/confirm/'+_id,{success:false},token,409)
  for(let i=0;i<2;i++)await call('customer/confirm/'+_id,{success:true},token)
  assert.equal((await call('menu')).counts[5],49)
  assert.equal((await call('admin/orders',null,admin)).length,1)
  for(const stage of [1,2])await call('admin/status/'+_id,{stage},admin)
  assert.equal((await call('customer/orders',null,token))[0].stage,2)
  await tick()
  const reset=await call('auth/forgot',{email:user.email})
  await call('auth/reset',{code:reset.link.split('=')[1],password:'Changed123'})
  await call('customer/orders',null,token,401)
  await call('auth/login',{...user,password:'Changed123'})
})
