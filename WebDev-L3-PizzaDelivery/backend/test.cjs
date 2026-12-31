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
  assert.equal((await call('auth/login-help',{email:user.email})).next,'register')
  const account=await call('auth/register',user)
  assert.equal((await call('auth/login-help',{email:user.email})).next,'retry')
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

test('login help redirects only confirmed missing accounts and handles linked Google identities',async t=>{
  const provider=require('node:http').createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost')
    const email=url.searchParams.get('filter')
    if(url.pathname!=='/auth/v1/admin/users'||req.headers.apikey!=='sb_secret_example'||email==='offline@example.test'){
      res.statusCode=503
      return res.end()
    }
    const rows={
      'linked@example.test':[{email,identities:[{provider:'email'},{provider:'google'}]}],
      'password@example.test':[{email,app_metadata:{providers:['email']}}],
      'partial@example.test':[{email:'otherpartial@example.test',app_metadata:{providers:['google']}}]
    }
    res.end(JSON.stringify({users:rows[email]||[]}))
  }).listen(0,'127.0.0.1')
  await once(provider,'listening')
  t.after(()=>provider.close())
  const {server}=await start(true,0,{supabase:{
    SUPABASE_URL:'http://127.0.0.1:'+provider.address().port,SUPABASE_PUBLISHABLE_KEY:'sb_publishable_example',
    SUPABASE_SECRET_KEY:'sb_secret_example',SUPABASE_GOOGLE:'false'
  }})
  await once(server,'listening')
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port+'/api/'
  assert.ok(!(await (await fetch(base+'config')).text()).includes('sb_secret_example'))
  const help=email=>fetch(base+'auth/login-help',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email})})
  for(const [name,next] of Object.entries({new:'register',Linked:'google',password:'retry',partial:'retry',offline:'retry'})){
    assert.deepEqual(await (await help(name+'@example.test')).json(),{next})
  }
  assert.equal((await help('again@example.test')).status,429)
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
  assert.deepEqual(await call('auth/login-help','first',{email:'unknown@example.test'}),{next:'retry'})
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
  await call('admin/team',{email:'cook@example.test'},owner,400)
  await call('auth/admin',{email:'cook@example.test',password:'wrong-password'},'',401)
  const first=(await call('auth/admin',{email:'cook@example.test',password})).token
  const chosen='Tomato-soup-7'
  for(const bad of [{old:'wrong-password1',password:chosen},{password:chosen},{old:password,password:'short1'},{old:password,password:'no-numbers-here'},{old:password,password},{old:password,password:{}}])
    await call('admin/password',bad,first,400)
  await call('admin/password',{old:password,password:chosen},'',403)
  await call('admin/password',{old:password,password:chosen},customer,403)
  await call('admin/password',{old:'FornoDemo123!',password:chosen},owner,400)
  // The new password works at once, and every older session and the old password stop working.
  const cook=(await call('admin/password',{old:password,password:chosen},first)).token
  await call('admin/orders',null,first,403)
  await call('auth/admin',{email:'cook@example.test',password},'',401)
  await call('auth/admin',{email:'cook@example.test',password:chosen})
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
  await call('auth/admin',{email:'cook@example.test',password:chosen},'',401)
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

test('kitchen pizzas: names, prices, ordering and permissions',async t=>{
  const {suggestNames}=await import('../frontend/src/names.js')
  const {items}=require('./menu.cjs')
  // Every possible pizza gets several usable names.
  const name=/^[\p{L}\p{N}][\p{L}\p{N} '’&-]{2,39}$/u
  for(let b=0;b<5;b++)for(let s=5;s<10;s++)for(let c=10;c<14;c++)for(let v=0;v<256;v++){
    const picks=[b,s,c,...items.map((_,i)=>i).slice(14).filter((_,k)=>v>>k&1)]
    const names=suggestNames(picks,recipes.map(r=>r.title))
    assert.ok(names.length>=2&&names.every(n=>name.test(n)),picks+' '+names)
  }
  assert.equal(suggestNames([0,5,10,19,20])[0],'Mexican Fiesta')
  assert.ok(!suggestNames([0,5,10,19,20],['mexican fiesta']).includes('Mexican Fiesta'))

  const {server}=await start(true,0)
  t.after(()=>server.close())
  await once(server,'listening')
  async function call(path,body,token='',status=200){
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:body?'POST':'GET',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(4000)})
    const data=await res.json()
    assert.equal(res.status,status,path+' '+JSON.stringify(data))
    return data
  }
  const user={email:'customer@example.test',password:'Hello12345'}
  await call('auth/verify',{code:(await call('auth/register',user)).link.split('=')[1]})
  const customer=(await call('auth/login',user)).token
  const admin=(await call('auth/admin',{email:'admin@forno.test',password:'FornoDemo123!'})).token
  const pizza={picks:[4,9,11,20,19],title:'  Mexican   Fiesta ',price:299}
  await call('admin/pizza',pizza,'',403)
  await call('admin/pizza',pizza,customer,403)
  await call('admin/pizza/remove',{id:'x'},customer,403)
  for(const bad of [{price:0},{price:1.5},{price:'299'},{price:5000},{title:'ab'},{title:'<b>Bad</b>'},{title:'x'.repeat(41)},{picks:[0,5]},{picks:null}])
    await call('admin/pizza',{...pizza,...bad},admin,400)
  await call('admin/pizza',{...pizza,title:'margherita'},admin,409)
  await call('admin/pizza',{...pizza,picks:recipes[0].picks},admin,409)
  await call('admin/pizza',pizza,admin)
  await call('admin/pizza',{...pizza,title:'Other name',picks:[4,9,11,19,20]},admin,409)
  const added=(await call('menu')).recipes.at(-1)
  assert.deepEqual([added.title,added.price,added.picks],['Mexican Fiesta',299,[4,9,11,19,20]])
  assert.equal(added.by,undefined)

  const order={picks:[4,9,11,20,19],address:'Demo street, Kolkata',shown:299}
  await call('customer/order',{...order,shown:100},customer,409)
  const placed=await call('customer/order',order,customer)
  assert.deepEqual([placed.total,placed.title],[299,'Mexican Fiesta'])
  await call('customer/confirm/'+placed._id,{success:true},customer)
  // Changing the pizza goes back to ingredient prices.
  const changed=await call('customer/order',{picks:[4,9,11,19],address:order.address},customer)
  assert.deepEqual([changed.total,changed.title],[quote([4,9,11,19]),'Custom pizza'])

  await call('admin/pizza',{id:added.id,...pizza,title:'Fiesta Verde',price:349},admin)
  await call('customer/order',order,customer,409)
  assert.equal((await call('customer/order',{...order,shown:349},customer)).total,349)
  // Any pizza can be edited or hidden. The originals can be reset but not removed.
  const house=async()=>(await call('menu')).recipes.find(r=>r.id==='house-1')
  await call('admin/menu',null,customer,403)
  for(const path of ['hide','reset'])await call('admin/pizza/'+path,{id:'house-1',hidden:true},customer,403)
  await call('admin/pizza/remove',{id:'house-1'},admin,400)
  await call('admin/pizza/hide',{id:'nope',hidden:true},admin,404)
  await call('admin/pizza/reset',{id:added.id},admin,400)
  const plain={picks:recipes[0].picks,address:order.address}
  const before=await call('customer/order',{...plain,shown:264},customer)
  await call('customer/confirm/'+before._id,{success:true},customer)
  await call('admin/pizza',{id:'house-1',picks:recipes[0].picks,title:'Margherita Classic',price:199},admin)
  assert.deepEqual([(await house()).title,(await house()).price,(await house()).edited],['Margherita Classic',199,true])
  assert.equal((await call('customer/order',{...plain,shown:199},customer)).total,199)
  assert.equal((await call('customer/orders',null,customer)).find(o=>o._id===before._id).title,'Margherita')
  // The original name stays reserved, so a reset cannot clash.
  await call('admin/pizza',{picks:[3,5,12],title:'Margherita',price:300},admin,409)
  await call('admin/pizza/hide',{id:'house-1',hidden:true},admin)
  assert.equal(await house(),undefined)
  assert.equal((await call('admin/menu',null,admin)).recipes[0].hidden,true)
  await call('customer/order',{...plain,shown:199},customer,409)
  await call('admin/pizza/reset',{id:'house-1'},admin)
  assert.equal(await house(),undefined)
  await call('admin/pizza/hide',{id:'house-1',hidden:false},admin)
  assert.deepEqual([(await house()).title,(await house()).price,(await house()).edited],['Margherita',264,false])
  await call('admin/pizza/remove',{id:added.id},admin)
  assert.equal((await call('menu')).recipes.length,recipes.length)
  await call('admin/pizza',{id:added.id,...pizza},admin,404)
  assert.equal((await call('customer/orders',null,customer))[0].title,'Mexican Fiesta')
})

test('cart orders, restocking, overview and profiles',async t=>{
  const {server}=await start(true,0)
  t.after(()=>server.close())
  await once(server,'listening')
  async function call(path,body,token='',status=200){
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:body?'POST':'GET',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(4000)})
    const data=await res.json()
    assert.equal(res.status,status,path+' '+JSON.stringify(data))
    return data
  }
  const join=async email=>{
    const user={email,password:'Hello12345'}
    await call('auth/verify',{code:(await call('auth/register',user)).link.split('=')[1]})
    return (await call('auth/login',user)).token
  }
  const [ann,bob]=[await join('ann@example.test'),await join('bob@example.test')]
  const admin=(await call('auth/admin',{email:'admin@forno.test',password:'FornoDemo123!'})).token
  const address='Demo street, Kolkata'
  const [plain,verde]=recipes
  const lines=[{picks:plain.picks,qty:2},{picks:verde.picks,qty:1}]
  const total=quote(plain.picks)*2+quote(verde.picks)
  for(const bad of [[],[{picks:plain.picks,qty:0}],[{picks:plain.picks,qty:21}],[{picks:plain.picks,qty:1.5}],[{picks:plain.picks,qty:11},{picks:verde.picks,qty:10}],[{picks:[0,5],qty:1}],[null],'x'])
    await call('customer/order',{lines:bad,address},ann,400)
  await call('customer/order',{lines,address,shown:1},ann,409)
  const order=await call('customer/order',{lines,address,shown:total},ann)
  assert.deepEqual([order.total,order.title,order.lines.map(l=>l.qty)],[total,'3 pizzas',[2,1]])
  // Every pizza in the cart takes its ingredients. The same cart in another order is one reservation.
  const counts=(await call('menu')).counts
  assert.deepEqual([counts[0],counts[1],counts[5],counts[21]],[48,49,48,47])
  assert.equal((await call('customer/order',{lines:[...lines].reverse(),address,shown:total},ann))._id,order._id)
  assert.equal((await call('menu')).counts[0],48)
  // Stock must cover the whole cart, and a refused cart takes nothing.
  await call('admin/stock',{id:0,value:1},admin)
  await call('customer/order',{lines:[{picks:verde.picks,qty:1},{picks:plain.picks,qty:2}],address},bob,409)
  assert.deepEqual([0,1].map(i=>counts[i]).at(1),(await call('menu')).counts[1])
  await call('admin/stock',{id:0,value:50,add:true},ann,403)
  await call('admin/stock',{id:'threshold',value:50,add:true},admin,400)
  await call('admin/stock',{id:0,value:50,add:true},admin)
  assert.equal((await call('menu')).counts[0],51)

  const before=await call('admin/overview',null,admin)
  assert.deepEqual([before.totals.orders,before.totals.revenue,before.preparing],[0,0,0])
  const paid=await call('customer/confirm/'+order._id,{success:true},ann)
  assert.equal(paid.times.length,1)
  await call('admin/overview',null,ann,403)
  await call('admin/stock',{id:3,value:2},admin)
  let now=await call('admin/overview',null,admin)
  assert.deepEqual([now.totals.orders,now.totals.revenue,now.preparing,now.dispatched,now.low],[1,total,1,0,1])
  assert.deepEqual(now.popular.map(p=>[p.title,p.qty]),[['Margherita',2],['Garden Verde',1]])
  assert.equal(now.recent[0].title,'3 pizzas')
  for(const stage of [1,2])await call('admin/status/'+order._id,{stage},admin)
  now=await call('admin/overview',null,admin)
  assert.deepEqual([now.preparing,now.dispatched],[0,1])
  const [mine]=await call('customer/orders',null,ann)
  assert.ok(mine.times.length===3&&mine.times[0]<=mine.times[1]&&mine.times[1]<=mine.times[2])

  const profile={name:' Ann ',photo:'',addresses:[address,address],favourites:['house-1'],notifications:false}
  await call('customer/profile',profile,'',401)
  for(const bad of [{name:'x'.repeat(61)},{photo:'https://example.test/a.jpg'},{photo:'data:image/svg+xml;base64,AAAA'},{addresses:['short']},{addresses:Array(6).fill(address)},{favourites:['<b>']},{notifications:'no'}])
    await call('customer/profile',{...profile,...bad},ann,400)
  assert.deepEqual(await call('customer/profile',profile,ann),{...profile,name:'Ann',addresses:[address]})
  assert.equal((await call('customer/profile',null,ann)).name,'Ann')
  assert.equal((await call('customer/profile',null,bob)).name,'')
  // The kitchen gets the name and photo with an order, and nothing else from the profile.
  assert.deepEqual(await call('admin/customer/'+order._id,null,admin),{name:'Ann',photo:''})
  await call('admin/customer/'+order._id,null,bob,403)
  await call('admin/customer/nope',null,admin,404)
  const month=await call('admin/history?period=this-month&limit=1',null,admin)
  assert.deepEqual([month.count,month.revenue,month.orders.length],[1,total,1])
  await call('admin/history?period=this-month',null,ann,403)
  await call('admin/history?period=constructor',null,admin,400)
})

test('overview groups sales by day in Indian time',()=>{
  const overview=require('./overview.cjs')
  const now=Date.parse('2026-12-28T20:00:00Z') // 1:30 am on the 29th in India
  const order=(iso,total,stage=2)=>({_id:iso,created:Date.parse(iso),total,stage,title:'A',picks:[0,5,10]})
  const o=overview([order('2026-12-28T18:00:00Z',100),order('2026-12-28T19:00:00Z',200,0),order('2026-12-22T18:29:00Z',9),order('2026-12-22T18:31:00Z',7)],{counts:[5,50],threshold:20},x=>x.title,now)
  assert.deepEqual(o.days.map(d=>d.revenue),[7,0,0,0,0,100,200])
  assert.deepEqual([o.totals.orders,o.preparing,o.low],[1,1,1])
  const past3=['2026-12-31T19:00:00Z','2026-12-31T18:00:00Z','2026-11-30T18:31:00Z','2026-11-30T18:29:00Z','2026-10-14T18:31:00Z','2026-10-14T18:29:00Z','2025-12-31T18:31:00Z','2025-12-31T18:29:00Z','2024-12-31T18:29:00Z'].map(d=>order(d,1))
  const count=(period,when)=>overview.history(past3,x=>x.title,period,2,Date.parse(when)).count
  assert.deepEqual(['this-month','last-month','3-months','this-year','last-year'].map(p=>count(p,'2027-01-15T06:00:00Z')),[1,2,5,1,6])
  assert.equal(overview.history(past3,x=>x.title,'last-year',2,Date.parse('2027-01-15T06:00:00Z')).orders.length,2)
  const list=[order('2026-12-28T18:00:00Z',100),{...order('2026-12-28T17:00:00Z',50,1),title:'B'},order('2026-12-28T19:00:00Z',200,0)]
  const at=day=>overview(list,{counts:[5,50],threshold:20},x=>x.title,now,day)
  const past=at(at().days[5].date)
  assert.deepEqual([past.totals.orders,past.totals.revenue,past.preparing,past.dispatched],[2,150,1,1])
  assert.deepEqual([past.popular.map(p=>p.title),past.recent.map(r=>r.total)],[['A','B'],[100,50]])
  // An unknown day falls back to today and the week.
  for(const bad of [NaN,1,undefined])assert.deepEqual([at(bad).day,at(bad).totals.revenue,at(bad).recent.length],[null,200,3])
})
