const express=require('express')
const path=require('node:path')
const {items,recipes,quote,stages}=require('./menu.cjs')
const {services,hash,matches,digest,token}=require('./services.cjs')
const connect=require('./store.cjs')
function ensure(condition,message,status=400){
  if(!condition) throw Object.assign(Error(message),{http:status})
}
async function start(demo=false,port=Number(process.env.PORT||3000)){
  const svc=services(demo)
  const db=await connect(demo)
  const app=express()
  const threshold=Number(process.env.LOW_STOCK||20)
  ensure(Number.isInteger(threshold)&&threshold>=0,'Invalid threshold')
  await db(async t=>{
    if(!await t.get('stock','menu'))await t.put('stock',{_id:'menu',counts:items.map(()=>50),threshold,alerted:[]})
  })
  app.disable('x-powered-by')
  app.use(express.json({limit:'16kb'}))
  app.use(express.static(path.join(__dirname,'../frontend/dist')))
  const attempts=new Map()
  app.use('/api',async(req,res,next)=>{
    res.set('Cache-Control','no-store')
    const claims=svc.read(req.headers.authorization?.replace(/^Bearer /,''))
    if(claims?.role==='admin'&&claims.email===svc.admin)req.user=claims
    else if(claims?.role==='user'){
      const u=await db(t=>t.get('users',claims.email))
      if(u&&claims.version===u.version)req.user=claims
    }
    if(req.path.startsWith('/admin/'))ensure(req.user?.role==='admin','Admin access required',403)
    if(req.path.startsWith('/customer/'))ensure(req.user?.role==='user','Sign in as a customer',401)
    if(req.path.startsWith('/auth/')){
      let key=req.ip
      attempts.set(key,(attempts.get(key)||0)+1)
      ensure(attempts.get(key)<=50,'Try again in a minute',429)
    }
    next()
  })
  app.get('/api/menu',async(req,res)=>{
    const stock=await db(t=>t.get('stock','menu'))
    res.json({demo,items,recipes,stages,counts:stock.counts,threshold:stock.threshold})
  })
  app.post('/api/auth/:action',async(req,res)=>{
    const {action}=req.params
    const {password='',code=''}=req.body
    const email=String(req.body.email||'').trim().toLowerCase()
    const valid=typeof password==='string'&&password.length>=8&&password.length<=128&&/\d/.test(password)
    if(['verify','reset'].includes(action)){
      ensure(typeof code==='string'&&code.length===64,'Invalid link')
      await db(async t=>{
        const [u]=await t.list('users',{link:digest(code)})
        ensure(u&&u.until>Date.now()&&u.action===action,'Invalid or expired link')
        if(action==='reset'){
          ensure(valid,'Use 8–128 characters including a number')
          u.password=await hash(password)
          u.version++
        }
        u.verified=true
        delete u.link
        await t.put('users',u)
      })
      return res.json({message:'Done! Sign in to continue.'})
    }
    ensure(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)&&email.length<255,'Enter a valid email')
    if(action==='login'||action==='admin'){
      const admin=action==='admin'
      const u=admin?null:await db(t=>t.get('users',email))
      ensure(typeof password==='string'&&password.length<=128&&(admin?
        email===svc.admin&&password===svc.adminPassword:
        u&&await matches(password,u.password)),'Incorrect email or password',401)
      ensure(admin||u.verified,'Check your verification email first')
      const role=admin?'admin':'user'
      return res.json({email,role,token:svc.sign({email,role,version:u?.version})})
    }
    ensure(['register','forgot'].includes(action),'Unknown request')
    const key=token()
    const kind=action==='register'?'verify':'reset'
    const send=await db(async t=>{
      let u=await t.get('users',email)
      if(action==='register'){
        ensure(valid,'Use 8–128 characters including a number')
        ensure(!u?.verified&&email!==svc.admin,'Account unavailable')
        u={_id:email,password:await hash(password),verified:false,version:0}
      }else if(!u?.verified)return false
      Object.assign(u,{link:digest(key),action:kind,until:Date.now()+1800000})
      await t.put('users',u)
      return true
    })
    const link=svc.url+'/#'+kind+'='+key
    if(send)await svc.mail(email,kind==='reset'?'Reset your Forno password':'Verify your Forno email','Open within 30 minutes: '+link)
    res.json({message:'Check your inbox for a link if eligible.',link:demo&&send?link:undefined})
  })
  app.get('/api/customer/orders',async(req,res)=>res.json(await db(t=>t.list('orders',{owner:req.user.email,state:'paid'}))))
  app.get('/api/admin/orders',async(req,res)=>res.json(await db(t=>t.list('orders',{state:'paid'}))))
  app.post('/api/customer/order',async(req,res)=>{
    const {picks,address}=req.body
    let total
    try{total=quote(picks)}catch{ensure(false,'Choose a valid recipe')}
    ensure(typeof address==='string'&&address.trim().length>=8&&address.length<=300,'Enter a complete delivery address')
    const order={_id:token().slice(0,20),picks,address,owner:req.user.email,total,stage:0,state:'pending',created:Date.now()}
    order.gateway=await svc.create(order)
    await db(async t=>{
      const stock=await t.get('stock','menu')
      for(const id of picks){
        ensure(stock.counts[id]>0,items[id].name+' sold out',409)
        stock.counts[id]--
      }
      await t.put('stock',stock)
      await t.put('orders',order)
    })
    res.json({...order,key:demo?null:process.env.RAZORPAY_KEY_ID})
  })
  app.post('/api/customer/confirm/:id',async(req,res)=>{
    const order=await db(t=>t.get('orders',req.params.id))
    ensure(order&&order.owner===req.user.email,'Unknown order',404)
    if(order.state==='paid')return res.json(order)
    ensure(order.state==='pending','Reservation expired',409)
    ensure(await svc.check(order,req.body),'Payment not confirmed. Check payment status before retrying.',409)
    res.json(await db(async t=>{
      const row=await t.get('orders',order._id)
      ensure(row.state!=='expired','Reservation expired. Contact support with payment ID.',409)
      row.state='paid'
      row.payment=demo?'demo':req.body.razorpay_payment_id
      await t.put('orders',row)
      return row
    }))
  })
  app.post('/api/admin/status/:id',async(req,res)=>{
    await db(async t=>{
      const row=await t.get('orders',req.params.id)
      ensure(row?.state==='paid'&&req.body.stage===row.stage+1&&stages[req.body.stage],'Refresh the order list',409)
      row.stage++
      await t.put('orders',row)
    })
    res.json({ok:true})
  })
  app.post('/api/admin/stock',async(req,res)=>{
    const {id,value}=req.body
    ensure(Number.isInteger(value)&&value>=0&&value<=9999,'Use 0–9999 units')
    await db(async t=>{
      const stock=await t.get('stock','menu')
      if(id==='threshold')stock.threshold=value
      else{
        ensure(Number.isInteger(id)&&items[id],'Invalid ingredient')
        stock.counts[id]=value
        if(value>=stock.threshold)stock.alerted=stock.alerted.filter(x=>x!==id)
      }
      await t.put('stock',stock)
    })
    res.json({ok:true})
  })
  async function tick(){
    attempts.clear()
    const low=await db(async t=>{
      const stock=await t.get('stock','menu')
      const pending=await t.list('orders',{state:'pending'})
      for(const row of pending)if(Date.now()-row.created>900000){
        row.state='expired'
        for(const id of row.picks)stock.counts[id]++
        await t.put('orders',row)
      }
      const ids=stock.counts.flatMap((v,i)=>v<stock.threshold?[i]:[])
      const fresh=ids.filter(i=>!stock.alerted.includes(i))
      stock.alerted=ids
      await t.put('stock',stock)
      return fresh.map(i=>({id:i,line:items[i].name+' — '+stock.counts[i]}))
    })
    if(low.length)try{
      await svc.mail(svc.admin,'Forno | Low inventory',low.map(x=>x.line).join('\n'))
    }catch(e){
      await db(async t=>{
        const stock=await t.get('stock','menu')
        stock.alerted=stock.alerted.filter(id=>!low.some(x=>x.id===id))
        await t.put('stock',stock)
      })
      throw e
    }
  }
  const timer=setInterval(()=>tick().catch(()=>console.error('Stock job failed')),60000)
  app.use((err,req,res,next)=>res.status(err.http||500).json({error:err.http?err.message:'Service unavailable. Check server configuration.'}))
  const server=app.listen(port,demo?'127.0.0.1':'0.0.0.0',()=>console.log('Forno:',svc.url,demo?'(local demo)':'(Razorpay test)'))
  server.on('close',()=>clearInterval(timer))
  return {server,tick}
}
if(require.main===module)start(process.argv.includes('--demo')).catch(e=>{console.error(e.message);process.exitCode=1})
module.exports=start
