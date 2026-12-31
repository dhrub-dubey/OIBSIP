// Runs the configured server with stand-ins for MongoDB, SMTP, Brevo and Razorpay.
const test=require('node:test')
const assert=require('node:assert/strict')
const crypto=require('node:crypto')
const {once}=require('node:events')
const connect=require('./store.cjs')
const {items,recipes}=require('./menu.cjs')
const secret='razorpay-secret'
const mails=[],brevo=[],payments={}
let mailDown=false,captures=0,created=0
let kept
require.cache[require.resolve('./store.cjs')].exports=demo=>!demo&&kept||connect(true)
require('nodemailer').createTransport=()=>({sendMail:async m=>{if(mailDown)throw Error('SMTP down');mails.push(m)}})
const realFetch=fetch
globalThis.fetch=async(url,options={})=>{
  const {hostname,pathname}=new URL(url)
  const body=options.body&&JSON.parse(options.body)
  if(hostname==='127.0.0.1')return realFetch(url,options)
  if(hostname==='api.brevo.com'){brevo.push({body,key:options.headers['api-key']});return Response.json({})}
  assert.equal(hostname,'api.razorpay.com')
  if(pathname==='/v1/orders')return Response.json({id:'order_'+ ++created})
  const [,id,capture]=pathname.match(/payments\/([^/]+)(\/capture)?$/)
  if(capture){captures++;payments[id].status='captured'}
  return Response.json(payments[id])
}
Object.assign(process.env,{MONGODB_URI:'stub',APP_URL:'http://localhost:3000',JWT_SECRET:'x'.repeat(40),ADMIN_EMAIL:'kitchen@example.test',
  ADMIN_PASSWORD:'Kitchen-password-1',SMTP_HOST:'smtp.example.test',SMTP_USER:'u',SMTP_PASS:'p',MAIL_FROM:'Forno <sender@example.test>',
  RAZORPAY_KEY_ID:'rzp_test_example',RAZORPAY_KEY_SECRET:secret,LOW_STOCK:'20',BREVO_API_KEY:''})
const start=require('./server.cjs')
const {services}=require('./services.cjs')
const sign=(order,id)=>crypto.createHmac('sha256',secret).update(order+'|'+id).digest('hex')

test('configured checkout, JWT sessions and stock alerts',async t=>{
  const {server,tick}=await start(false,0,{supabase:{}})
  t.after(()=>server.close())
  await once(server,'listening')
  async function call(path,body,token='',status=200){
    const res=await realFetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:body?'POST':'GET',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:body&&JSON.stringify(body)})
    const data=await res.json()
    assert.equal(res.status,status,path+' '+JSON.stringify(data))
    return data
  }
  const user={email:'customer@example.test',password:'Hello12345'}
  assert.equal((await call('auth/register',user)).link,undefined)
  const verify=mails.pop()
  assert.ok(verify.html.includes('Verify my email'))
  await call('auth/verify',{code:verify.text.match(/verify=(\w+)/)[1]})
  const {token}=await call('auth/login',user)
  assert.equal(token.split('.').length,3)
  const admin=(await call('auth/admin',{email:'kitchen@example.test',password:'Kitchen-password-1'})).token
  const request={picks:recipes[0].picks,address:'Demo street, Kolkata'}
  const order=await call('customer/order',request,token)
  assert.equal(order.key,'rzp_test_example')
  assert.equal((await call('customer/order',request,token)).gateway,order.gateway)
  const pay=(id,over)=>{payments[id]={order_id:order.gateway,amount:order.total*100,currency:'INR',status:'captured',...over}
    return {razorpay_payment_id:id,razorpay_signature:sign(order.gateway,id)}}
  const confirm=(body,status)=>call('customer/confirm/'+order._id,body,token,status)
  await confirm({success:true},409)
  await confirm({...pay('pay_forged'),razorpay_signature:'0'.repeat(64)},409)
  await confirm(pay('pay_cheap',{amount:100}),409)
  await confirm(pay('pay_failed',{status:'failed'}),409)
  assert.equal((await call('admin/orders',null,admin)).length,0)
  assert.equal((await confirm(pay('pay_good',{status:'authorized'}))).state,'paid')
  assert.equal(captures,1)
  await confirm(pay('pay_good'))

  const about=text=>mails.filter(m=>m.subject.includes(text))
  assert.equal(about('New order').length,1)
  assert.equal(about('New order')[0].to,'kitchen@example.test')
  mailDown=true
  await call('admin/team',{email:'cook@example.test'},admin,502)
  mailDown=false
  assert.equal((await call('admin/team',null,admin)).members.length,2)
  const added=await call('admin/team',{email:'cook@example.test'},admin)
  assert.equal(added.password,undefined)
  const [login]=about('kitchen login')
  assert.equal(login.to,'cook@example.test')
  await call('auth/admin',{email:'cook@example.test',password:login.text.match(/Password: (.+)/)[1]})

  const alerts=()=>about('Low inventory').filter(m=>m.to==='kitchen@example.test')
  await tick()
  assert.equal(alerts().length,0)
  await call('admin/stock',{id:0,value:19},admin)
  mailDown=true
  await assert.rejects(tick())
  mailDown=false
  await tick()
  await tick()
  assert.equal(alerts().length,1)
  assert.equal(about('Low inventory').filter(m=>m.to==='cook@example.test').length,1)
  assert.match(alerts()[0].text,/Classic hand-tossed — 19/)
  assert.ok(!mails.some(m=>m.to==='admin@forno.test'))
  assert.equal(alerts()[0].subject,'Forno | Low inventory: Classic hand-tossed (19 left)')
  const {html}=alerts()[0]
  for(const item of items)assert.ok(html.includes('>'+item.name.replace('&','&amp;')+'</td>'),item.name)
  assert.equal(html.split('>Low</span>').length-1,1)
  assert.equal(html.split('>In stock</span>').length-1,items.length-1)
  await call('admin/stock',{id:0,value:50},admin)
  await call('admin/stock',{id:0,value:5},admin)
  await tick()
  assert.equal(alerts().length,2)

  // Two quick changes make one email, without waiting for the scheduled check.
  await call('admin/stock',{id:1,value:3},admin)
  await call('admin/stock',{id:2,value:4},admin)
  for(let i=0;i<60&&alerts().length<3;i++)await new Promise(r=>setTimeout(r,50))
  assert.equal(alerts().length,3)
  assert.match(alerts()[2].subject,/and 1 more/)
  await tick()
  assert.equal(alerts().length,3)

  await call('customer/order',request,token)
  const held=(await call('menu')).counts[5]
  t.mock.timers.enable({apis:['Date'],now:Date.now()+16*60000})
  await tick()
  t.mock.timers.reset()
  assert.equal((await call('menu')).counts[5],held+1)
})

test('the README login works as a kitchen member until the owner removes it',async t=>{
  kept=await connect(true)
  t.after(()=>{kept=null})
  await kept(x=>x.put('orders',{_id:'live1',state:'paid',stage:0,created:Date.now(),owner:'ann',contact:'ann@example.test',address:'Demo street',title:'Margherita',picks:recipes[0].picks,total:264}))
  const open=async()=>{
    const {server}=await start(false,0,{supabase:{}})
    await once(server,'listening')
    return {close:()=>new Promise(r=>{server.close(r);server.closeAllConnections()}),call:async(path,body,token='',status=200)=>{
      const res=await realFetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:body?'POST':'GET',
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:body&&JSON.stringify(body)})
      assert.equal(res.status,status,path)
      return res.json()
    }}
  }
  const login={email:'admin@forno.test',password:'FornoDemo123!'},owner={email:'kitchen@example.test',password:'Kitchen-password-1'}
  let app=await open(),{call}=app
  await call('auth/admin',{...login,password:'wrong'},'',401)
  const live=(await call('auth/admin',owner)).token,shared=await call('auth/admin',login)
  assert.equal(shared.preview,undefined)
  // It sees and changes the same kitchen as the owner.
  assert.deepEqual((await call('admin/orders',null,shared.token)).map(o=>o.contact),['ann@example.test'])
  await call('admin/status/live1',{stage:1},shared.token)
  await call('admin/stock',{id:0,value:44},shared.token)
  await call('admin/pizza/hide',{id:'house-1',hidden:true},shared.token)
  assert.equal((await call('admin/orders',null,live))[0].stage,1)
  assert.deepEqual([(await call('menu')).counts[0],(await call('menu')).recipes.length],[44,5])
  assert.equal((await call('admin/team',null,shared.token)).owner,false)
  await call('admin/team/remove',{email:login.email},shared.token,403)
  // Its password is public, so nobody can change it, and no email goes to it.
  await call('admin/team',{email:login.email},shared.token,403)
  await call('admin/team',{email:login.email},live,400)
  await call('admin/password',{old:login.password,password:'Another-1234'},shared.token,403)
  // Removing it works at once and survives a restart. The login then opens the sample kitchen.
  await call('admin/team/remove',{email:login.email},live)
  await call('admin/orders',null,shared.token,403)
  await app.close()
  app=await open();call=app.call
  t.after(()=>app.close())
  assert.equal((await call('admin/team',null,live)).members.length,1)
  const sample=await call('auth/admin',login)
  assert.ok(sample.preview)
  assert.ok(!(await call('admin/orders',null,sample.token)).some(o=>o._id==='live1'))
  assert.deepEqual(await call('admin/rejoin',{},sample.token),{})
  await call('admin/rejoin',{},shared.token,403)
  // The owner can bring it back. The old session stays closed, and an open sample kitchen gets the real one.
  await call('admin/team',{email:login.email},sample.token,403)
  await call('admin/team',{email:login.email},live)
  await call('admin/orders',null,shared.token,403)
  const back=await call('admin/rejoin',{},sample.token)
  assert.equal(back.preview,undefined)
  assert.equal((await call('admin/orders',null,back.token))[0]._id,'live1')
  assert.deepEqual(await call('admin/rejoin',{},live),{})
  assert.equal((await call('admin/orders',null,(await call('auth/admin',login)).token))[0]._id,'live1')
  assert.ok(!mails.some(m=>m.to===login.email))
})

test('without team access, the README login only opens fresh sample data',async t=>{
  const {server}=await start(false,0,{supabase:{}})
  t.after(()=>server.close())
  await once(server,'listening')
  async function call(path,body,token='',status=200){
    const res=await realFetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:body?'POST':'GET',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:body&&JSON.stringify(body)})
    assert.equal(res.status,status,path)
    return res.json()
  }
  const login={email:'admin@forno.test',password:'FornoDemo123!'}
  const live=(await call('auth/admin',{email:'kitchen@example.test',password:'Kitchen-password-1'})).token
  await call('admin/team/remove',{email:login.email},live)
  await call('auth/admin',{...login,password:'wrong'},'',401)
  const first=await call('auth/admin',login)
  const a=first.token,b=(await call('auth/admin',login)).token
  assert.ok(first.preview)
  const orders=await call('admin/orders',null,a)
  assert.deepEqual(orders.slice(0,3).map(o=>o.stage),[0,1,2])
  // The rest is finished sample history for the overview.
  assert.ok(orders.length>3&&orders.slice(3).every(o=>o.stage===2))
  assert.ok((await call('admin/overview',null,a)).days.every(d=>d.orders>0))
  const before=await call('admin/menu',null,live)
  const sent=mails.length
  await call('admin/status/'+orders[0]._id,{stage:1},a)
  await call('admin/stock',{id:0,value:1},a)
  await call('admin/pizza/hide',{id:'house-1',hidden:true},a)
  const menu=await call('admin/menu',null,a)
  assert.equal(menu.counts[0],1)
  assert.equal(menu.recipes[0].hidden,true)
  assert.equal((await call('admin/orders',null,a))[0].stage,1)
  assert.equal((await call('admin/orders',null,b))[0].stage,0)
  assert.equal((await call('admin/menu',null,b)).recipes[0].hidden,false)
  assert.deepEqual(await call('admin/menu',null,live),before)
  assert.deepEqual(await call('admin/orders',null,live),[])
  await call('admin/team',null,a,403)
  await call('admin/team',{email:'test@example.test'},a,403)
  await call('admin/push',{},a,403)
  await call('admin/live',null,a,403)
  await call('customer/orders',null,a,401)
  assert.equal(mails.length,sent)
  await call('admin/end-preview',{},a)
  await call('admin/orders',null,a,401)
  t.mock.timers.enable({apis:['Date'],now:Date.now()+61*60000})
  await call('admin/orders',null,b,401)
})

test('Supabase email templates match the app emails',()=>{
  for(const [name,html] of Object.entries(require('./emails.cjs').templates())){
    assert.equal(html.split('href="{{ .ConfirmationURL }}"').length,2)
    assert.equal(require('node:fs').readFileSync(__dirname+'/../email-templates/'+name,'utf8').replace(/\r\n/g,'\n'),html)
  }
})

test('mail can use Brevo when SMTP is unavailable',async()=>{
  Object.assign(process.env,{BREVO_API_KEY:'example',SMTP_HOST:'',SMTP_USER:'',SMTP_PASS:''})
  await services(false).mail('kitchen@example.test','Subject','Text','<p>Text</p>')
  assert.equal(brevo[0].key,'example')
  assert.deepEqual(brevo[0].body.sender,{email:'sender@example.test',name:'Forno'})
  assert.equal(brevo[0].body.to[0].email,'kitchen@example.test')
  assert.equal(brevo[0].body.htmlContent,'<p>Text</p>')
})
