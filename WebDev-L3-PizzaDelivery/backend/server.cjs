const express=require('express')
const path=require('node:path')
const {items,recipes,quote,stages,find}=require('./menu.cjs')
const {priceCart,demand,cartKey}=require('./cart.cjs')
const overview=require('./overview.cjs')
const {lowStock,newOrder,welcome,account}=require('./emails.cjs')
const {demoLogin,services,hash,matches,digest,token,password:newPassword}=require('./services.cjs')
const connect=require('./store.cjs')
const webPush=require('./push.cjs')
function ensure(condition,message,status=400){
  if(!condition) throw Object.assign(Error(message),{http:status})
}
async function start(demo=false,port=Number(process.env.PORT||3000),{local=false,supabase=demo&&!local?{}:process.env,deliver}={}){
  const svc=services(demo)
  const {SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:key}=supabase
  const hosted=!!(url||key)
  if(hosted&&(!url||!key?.startsWith('sb_publishable_')))throw Error('Set SUPABASE_URL and a Supabase publishable key')
  const auth=hosted?require('@supabase/supabase-js').createClient(url,key,{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
  }).auth:null
  const db=await connect(demo&&!local)
  const app=express()
  const threshold=Number(process.env.LOW_STOCK||20)
  ensure(Number.isInteger(threshold)&&threshold>=0,'Invalid threshold')
  await db(async t=>{
    if(!await t.get('stock','menu'))await t.put('stock',{_id:'menu',counts:items.map(()=>50),threshold,alerted:[]})
  })
  // The login in the README is a kitchen member that the owner can remove. It is added once, so a removal survives restarts.
  const shareLogin=async t=>t.put('staff',{_id:demoLogin.email,password:sharedPassword,version:token().slice(0,16),by:svc.admin,created:Date.now()})
  const sharedPassword=demo?null:await hash(demoLogin.password)
  if(!demo)await db(async t=>{
    if(await t.get('settings','shared-login'))return
    await shareLogin(t)
    await t.put('settings',{_id:'shared-login'})
  })
  const push=await webPush(db,svc,deliver)
  app.disable('x-powered-by')
  app.use('/api/customer/profile',express.json({limit:'64kb'}))
  app.use(express.json({limit:'16kb'}))
  app.use(express.static(path.join(__dirname,'../frontend/dist')))
  const attempts=new Map()
  const previews=require('./previews.cjs')()
  // Only routes on this router can be used by an evaluator.
  const kitchen=express.Router()
  app.use('/api',async(req,res,next)=>{
    res.set('Cache-Control','no-store')
    const bearer=req.headers.authorization?.replace(/^Bearer /,'')
    if(bearer?.startsWith('preview-')&&req.path.toLowerCase().startsWith('/admin/')){
      const store=previews.get(bearer)
      ensure(store,'Demo expired. Sign out and sign back in.',401)
      req.preview=true
      req.kitchenDb=store
      req.user={email:demoLogin.email,role:'preview'}
      return next()
    }
    const claims=svc.read(bearer)
    const path=req.path.toLowerCase()
    if(claims?.role==='admin'){
      // Team members are checked on every kitchen request, so removing one takes effect at once.
      const member=claims.member&&path.startsWith('/admin/')?await db(t=>t.get('staff',claims.email)):null
      if(claims.member?member?.version===claims.member:claims.email===svc.admin)req.user=claims
    }
    else if(auth&&bearer&&req.path.toLowerCase().startsWith('/customer/')){
      const {data,error}=await auth.getUser(bearer)
      const user=data?.user
      if(!error&&user?.email_confirmed_at&&user.email&&user.email.toLowerCase()!==svc.admin)
        req.user={role:'user',email:user.email,subject:'supabase:'+user.id}
    }else if(!auth&&claims?.role==='user'){
      const u=await db(t=>t.get('users',claims.email))
      if(u&&claims.version===u.version)req.user=claims
    }
    if(req.path.toLowerCase().startsWith('/admin/'))ensure(req.user?.role==='admin','Admin access required',403)
    if(req.path.toLowerCase().startsWith('/customer/'))ensure(req.user?.role==='user','Sign in as a customer',401)
    if(req.path.toLowerCase().startsWith('/auth/')){
      let key=req.ip
      attempts.set(key,(attempts.get(key)||0)+1)
      ensure(attempts.get(key)<=50,'Try again in a minute',429)
    }
    next()
  })
  app.use('/api/admin',(req,res,next)=>{
    if(!req.preview){
      ensure(req.user?.role==='admin','Admin access required',403)
      req.kitchenDb=db
    }
    next()
  },kitchen,(req,res,next)=>{
    ensure(!req.preview,'Unavailable in the demo kitchen',403)
    next()
  })
  // A sample kitchen only opens with the right password, so it can become the real one when the owner gives access back.
  kitchen.post('/rejoin',async(req,res)=>{
    const {email}=demoLogin,row=req.preview&&await db(t=>t.get('staff',email))
    res.json(row?{email,role:'admin',token:svc.sign({email,role:'admin',member:row.version})}:{})
  })
  kitchen.post('/end-preview',(req,res)=>{
    if(req.preview)previews.close(req.headers.authorization.slice(7))
    res.json({ok:true})
  })
  // Cache the public provider list briefly. A provider outage must not block the menu.
  let googleCheck,refreshAt=0
  function googleEnabled(){
    if(supabase.SUPABASE_GOOGLE==='false')return false
    if(Date.now()>=refreshAt){
      refreshAt=Date.now()+30000
      googleCheck=fetch(new URL('auth/v1/settings',url.replace(/\/?$/,'/')),{
        headers:{apikey:key},signal:AbortSignal.timeout(3000)
      }).then(r=>r.ok?r.json():null).then(settings=>settings?.external?.google===true).catch(()=>false)
    }
    return googleCheck
  }
  app.get('/api/config',async(req,res)=>{
    res.json({local,push:push.key,supabase:auth?{url,key,google:await googleEnabled()}:null})
  })
  // The six favourites with any kitchen edits, then the pizzas the kitchen added.
  const menuPizzas=async(t,all)=>{
    const rows=await t.list('pizzas'),house=id=>recipes.some(r=>r.id===id)
    const show=(r,row)=>({id:r.id||r._id,title:row?.title||r.title,picks:row?.picks||r.picks,price:row?.price||quote(r.picks),hidden:!!row?.hidden})
    return [...recipes.map(r=>{const row=rows.find(x=>x._id===r.id);return {...show(r,row),house:true,edited:!!row?.title}}),
      ...rows.filter(r=>!house(r._id)).sort((a,b)=>a.created-b.created).map(r=>show(r,r))].filter(r=>all||!r.hidden)
  }
  const menu=async (all,store=db)=>{
    const {stock,pizzas}=await store(async t=>({stock:await t.get('stock','menu'),pizzas:await menuPizzas(t,all)}))
    return {demo,items,recipes:pizzas,stages,counts:stock.counts,threshold:stock.threshold}
  }
  app.get('/api/menu',async(req,res)=>res.json(await menu(false)))
  // The kitchen also sees hidden pizzas.
  kitchen.get('/menu',async(req,res)=>res.json(await menu(true,req.kitchenDb)))
  app.post('/api/auth/login-help',async(req,res)=>{
    const email=String(req.body?.email||'').trim().toLowerCase()
    ensure(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)&&email.length<255,'Enter a valid email')
    const bucket='help:'+req.ip
    attempts.set(bucket,(attempts.get(bucket)||0)+1)
    ensure(attempts.get(bucket)<=5,'Try again in a minute',429)
    const fallback={next:'retry'}
    if(email===svc.admin||await db(t=>t.get('staff',email)))return res.json(fallback)
    if(!auth)return res.json(await db(t=>t.get('users',email))?fallback:{next:'register'})
    const secret=supabase.SUPABASE_SECRET_KEY
    if(!secret?.startsWith('sb_secret_')||email.includes('\\'))return res.json(fallback)
    try{
      const endpoint=new URL('auth/v1/admin/users',url.replace(/\/?$/,'/'))
      endpoint.searchParams.set('filter',email)
      endpoint.searchParams.set('per_page','50')
      const response=await fetch(endpoint,{headers:{apikey:secret},signal:AbortSignal.timeout(3500)})
      if(!response.ok)return res.json(fallback)
      const {users}=await response.json()
      if(!Array.isArray(users))return res.json(fallback)
      // Supabase also matches partial emails and names. Only an empty result proves absence.
      if(!users.length)return res.json({next:'register'})
      const user=users.find(u=>u.email?.toLowerCase()===email)
      const google=user?.identities?.some(i=>i.provider==='google')||
        user?.app_metadata?.providers?.includes('google')||user?.app_metadata?.provider==='google'
      return res.json(google?{next:'google'}:fallback)
    }catch{return res.json(fallback)}
  })
  app.post('/api/auth/:action',async(req,res)=>{
    const {action}=req.params
    ensure(!auth||action==='admin','Use Supabase sign in',403)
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
      // Without its place in the team, the README login opens a sample kitchen instead.
      if(!demo&&admin&&email===demoLogin.email&&!await db(t=>t.get('staff',email))){
        ensure(password===demoLogin.password,'Incorrect email or password',401)
        return res.json({email,role:'admin',preview:true,token:await previews.open()})
      }
      const owner=admin&&email===svc.admin
      const u=owner?null:await db(t=>t.get(admin?'staff':'users',email))
      ensure(typeof password==='string'&&password.length<=128&&(owner?
        password===svc.adminPassword:
        u&&await matches(password,u.password)),'Incorrect email or password',401)
      ensure(admin||u.verified,'Check your verification email first')
      const role=admin?'admin':'user'
      return res.json({email,role,token:svc.sign({email,role,...(admin?{member:u?.version}:{version:u.version})})})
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
    if(send){
      const {subject,text,html}=account(kind,link,'This link works for 30 minutes. ')
      await svc.mail(email,subject,text,html)
    }
    res.json({message:'If your account is eligible, we’ll email you a link. Check your inbox and your Spam or Junk folder.',link:demo&&send?link:undefined})
  })
  // Open connections that are told when something changes. They carry no data, so pages fetch what they may see.
  const live=new Set()
  const announceAll=()=>{for(const c of live)c.res.write('data: changed\n\n')}
  const announce=owner=>{for(const c of live)if(c.admin||c.owner===owner)c.res.write('data: changed\n\n')}
  app.get(['/api/customer/live','/api/admin/live'],(req,res)=>{
    res.set({'Content-Type':'text/event-stream','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'})
    res.write('data: changed\n\n')
    const client={res,admin:req.user.role==='admin',owner:req.user.subject||req.user.email}
    const beat=setInterval(()=>res.write(': open\n\n'),25000)
    live.add(client)
    res.on('close',()=>{clearInterval(beat);live.delete(client)})
  })
  app.post(['/api/customer/push','/api/admin/push'],async(req,res)=>{
    ensure(push.valid(req.body?.subscription),'This browser cannot receive notifications')
    await push.save(req.user,req.body.subscription)
    res.json({ok:true})
  })
  app.post(['/api/customer/push/remove','/api/admin/push/remove'],async(req,res)=>{
    await push.forget(req.user,req.body?.endpoint)
    res.json({ok:true})
  })
  const nameOf=order=>order.title||find(recipes,order.picks)?.title||'Custom pizza'
  kitchen.post('/pizza',async(req,res)=>{
    const {id,picks,price}=req.body||{}
    const title=String(req.body?.title||'').trim().replace(/\s+/g,' ')
    try{quote(picks)}catch{ensure(false,'Choose a base, a sauce and a cheese')}
    ensure(title.length>=3&&title.length<=40&&/^[\p{L}\p{N}][\p{L}\p{N} '’&-]*$/u.test(title),'Use a name of 3–40 letters, numbers and spaces')
    ensure(Number.isInteger(price)&&price>=49&&price<=4999,'Use a price from ₹49 to ₹4999')
    await req.kitchenDb(async t=>{
      const all=await menuPizzas(t,true),old=all.find(r=>r.id===id)
      ensure(!id||old,'This pizza was removed',404)
      // The original favourites stay reserved, so an edited one can always be reset.
      const others=[...all,...recipes].filter(r=>!old||r.id!==old.id)
      ensure(![...others.map(r=>r.title.toLowerCase()),'custom pizza'].includes(title.toLowerCase()),'That name is already on the menu',409)
      const twin=find(others,picks)
      ensure(!twin,'The same ingredients are already on the menu as '+twin?.title,409)
      ensure(old||all.length<recipes.length+30,'The menu is full. Remove a pizza first.',409)
      const row=old&&await t.get('pizzas',old.id)
      await t.put('pizzas',{by:req.user.email,created:Date.now(),...row,_id:old?.id||token().slice(0,20),title,picks:[...picks].sort((a,b)=>a-b),price})
    })
    if(!req.preview)announceAll()
    res.json({ok:true})
  })
  kitchen.post('/pizza/hide',async(req,res)=>{
    const id=String(req.body?.id||'')
    await req.kitchenDb(async t=>{
      ensure((await menuPizzas(t,true)).some(r=>r.id===id),'This pizza was removed',404)
      await t.put('pizzas',{...await t.get('pizzas',id),_id:id,hidden:req.body.hidden===true})
    })
    if(!req.preview)announceAll()
    res.json({ok:true})
  })
  kitchen.post('/pizza/reset',async(req,res)=>{
    const id=String(req.body?.id||'')
    ensure(recipes.some(r=>r.id===id),'Only the original favourites can be reset')
    await req.kitchenDb(async t=>{
      const row=await t.get('pizzas',id)
      await t.put('pizzas',{_id:id,hidden:!!row?.hidden})
    })
    if(!req.preview)announceAll()
    res.json({ok:true})
  })
  kitchen.post('/pizza/remove',async(req,res)=>{
    ensure(!recipes.some(r=>r.id===req.body?.id),'The original favourites can be hidden, not removed')
    await req.kitchenDb(t=>t.remove('pizzas',String(req.body?.id||'')))
    if(!req.preview)announceAll()
    res.json({ok:true})
  })
  // The owner's mail must arrive. A team member's failed address is only logged.
  async function mailTeam({subject,text,html}){
    await svc.mail(svc.admin,subject,text,html)
    const staff=await db(t=>t.list('staff'))
    // The README login has no mailbox.
    const sent=await Promise.allSettled(staff.filter(m=>m._id!==demoLogin.email).map(m=>svc.mail(m._id,subject,text,html)))
    for(const r of sent)if(r.status==='rejected')console.error('Team email failed:',r.reason.message)
  }
  const isOwner=req=>!req.user.member
  const inviting=new Set()
  app.get('/api/admin/team',async(req,res)=>{
    const staff=await db(t=>t.list('staff'))
    res.json({owner:isOwner(req),members:[{email:svc.admin,owner:true},
      ...staff.sort((a,b)=>a.created-b.created).map(m=>({email:m._id,by:m.by,shared:m._id===demoLogin.email||undefined,you:m._id===req.user.email||undefined}))]})
  })
  // The password is only ever sent to the new member. If it is lost, the owner removes them and adds them again.
  app.post('/api/admin/team',async(req,res)=>{
    const email=String(req.body?.email||'').trim().toLowerCase()
    ensure(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)&&email.length<255,'Enter a valid email')
    ensure(email!==svc.admin,'Reserved kitchen account')
    if(email===demoLogin.email){
      ensure(isOwner(req),'Only the owner can add the README login',403)
      await db(async t=>{
        ensure(!await t.get('staff',email),'The README login is already on the team and keeps its password')
        await shareLogin(t)
      })
      return res.json({message:'The README login can use this kitchen again.'})
    }
    ensure(!inviting.has(email),'Already sending. Wait a moment.',409)
    inviting.add(email)
    try{
      const staff=await db(t=>t.list('staff'))
      ensure(!staff.some(m=>m._id===email),'Already on the team. To send a new login, the owner can remove them and add them again.')
      ensure(staff.length<20,'The team is full. Ask the owner to remove someone first.',409)
      const password=newPassword()
      const {subject,text,html}=welcome(email,password,req.user.email,svc.url)
      const row={_id:email,password:await hash(password),version:token().slice(0,16),by:req.user.email,created:Date.now()}
      try{await svc.mail(email,subject,text,html)}
      catch(e){console.error('Login email failed:',e.message);ensure(false,'The email could not be sent, so nothing was changed. Try again.',502)}
      await db(t=>t.put('staff',row))
      res.json({message:'Login sent to '+email+'. Ask them to check Spam too.',password:demo?password:undefined})
    }finally{inviting.delete(email)}
  })
  // Members change their own password with the old one. Their other sessions end, and this one gets a new token.
  app.post('/api/admin/password',async(req,res)=>{
    const {email,member}=req.user,{old,password}=req.body||{}
    ensure(member,'The owner password is set on the server')
    ensure(email!==demoLogin.email,'The README login keeps its password',403)
    const key='password:'+email
    attempts.set(key,(attempts.get(key)||0)+1)
    ensure(attempts.get(key)<=10,'Try again in a minute',429)
    ensure(typeof password==='string'&&password.length>=8&&password.length<=128&&/\d/.test(password),'Use 8–128 characters including a number')
    const row=await db(t=>t.get('staff',email))
    ensure(typeof old==='string'&&old.length<=128&&row&&await matches(old,row.password),'Your old password is not right')
    ensure(old!==password,'Choose a password you are not using now')
    const next={...row,password:await hash(password),version:token().slice(0,16)}
    await db(async t=>{
      ensure((await t.get('staff',email))?.version===member,'Your login just changed. Sign in again.',403)
      await t.put('staff',next)
    })
    res.json({email,role:'admin',token:svc.sign({email,role:'admin',member:next.version})})
  })
  app.post('/api/admin/team/remove',async(req,res)=>{
    ensure(isOwner(req),'Only the owner can remove members',403)
    await db(t=>t.remove('staff',String(req.body?.email||'')))
    res.json({ok:true})
  })
  require('./profile.cjs')(app,db,ensure)
  // Orders keep the name they were placed under, whatever the menu says now.
  const paidOrders=async (filter,store=db)=>(await store(t=>t.list('orders',{...filter,state:'paid'}))).map(o=>({...o,title:nameOf(o)}))
  app.get('/api/customer/orders',async(req,res)=>res.json(await paidOrders({owner:req.user.subject||req.user.email})))
  kitchen.get('/orders',async(req,res)=>res.json(await paidOrders({},req.kitchenDb)))
  kitchen.get('/overview',async(req,res)=>{
    const [orders,stock]=await req.kitchenDb(async t=>[await t.list('orders',{state:'paid'}),await t.get('stock','menu')])
    res.json(overview(orders,stock,nameOf,Date.now(),Number(req.query.day)))
  })
  kitchen.get('/history',async(req,res)=>{
    const orders=await req.kitchenDb(t=>t.list('orders',{state:'paid'}))
    const limit=Math.min(500,Math.max(1,Number(req.query.limit)||20))
    res.json(overview.history(orders,nameOf,String(req.query.period),limit))
  })
  // The kitchen sees the name and photo of someone who has ordered, never their saved addresses.
  kitchen.get('/customer/:order',async(req,res)=>{
    const settings=await req.kitchenDb(async t=>{
      const order=await t.get('orders',req.params.order)
      ensure(order?.state==='paid','Unknown order',404)
      return (await t.get('profiles',order.owner))?.settings
    })
    res.json({name:settings?.name||'',photo:settings?.photo||''})
  })
  app.post('/api/customer/order',async(req,res)=>{
    const {address,shown}=req.body
    const cart=priceCart(req.body,await db(menuPizzas))
    const {total}=cart
    const key=cartKey(cart)
    ensure(shown===undefined||shown===total,'The price is now ₹'+total+'. Check your order and try again.',409)
    ensure(typeof address==='string'&&address.trim().length>=8&&address.length<=300,'Enter a complete delivery address')
    const owner=req.user.subject||req.user.email
    // A retry keeps its reservation and gateway order, so stock is held once.
    const resume=async t=>{
      const row=(await t.list('orders',{owner,state:'pending'})).find(o=>o.total===total&&cartKey(o)===key)
      if(!row)return null
      Object.assign(row,{address,created:Date.now()})
      await t.put('orders',row)
      return row
    }
    const reply=row=>res.json({...row,key:demo?null:process.env.RAZORPAY_KEY_ID})
    const held=await db(resume)
    if(held)return reply(held)
    const order={_id:token().slice(0,20),...cart,address,owner,contact:req.user.email,total,stage:0,state:'pending',created:Date.now()}
    order.gateway=await svc.create(order)
    reply(await db(async t=>{
      // Check again in case a simultaneous request reserved this pizza first.
      const existing=await resume(t)
      if(existing)return existing
      const stock=await t.get('stock','menu')
      demand(order).forEach((qty,id)=>{
        ensure(stock.counts[id]>=qty,'Not enough '+items[id].name+' in stock',409)
        stock.counts[id]-=qty
      })
      await t.put('stock',stock)
      await t.put('orders',order)
      return order
    }))
    announceAll()
    checkSoon()
  })
  app.post('/api/customer/confirm/:id',async(req,res)=>{
    const order=await db(t=>t.get('orders',req.params.id))
    ensure(order&&order.owner===(req.user.subject||req.user.email),'Unknown order',404)
    if(order.state==='paid')return res.json(order)
    ensure(order.state==='pending','Reservation expired',409)
    ensure(await svc.check(order,req.body),'Payment not confirmed. Check payment status before retrying.',409)
    let first=false
    const paid=await db(async t=>{
      const row=await t.get('orders',order._id)
      first=row.state!=='paid'
      ensure(row.state!=='expired','Reservation expired. Contact support with payment ID.',409)
      if(first)row.times=[Date.now()]
      row.state='paid'
      row.payment=demo?'demo':req.body.razorpay_payment_id
      await t.put('orders',row)
      return row
    })
    res.json(paid)
    if(first){
      announce(paid.owner)
      push.send('admin',null,{title:'New order',body:nameOf(paid)+' · ₹'+paid.total,tag:'forno-new-'+paid._id})
      mailTeam(newOrder(paid,svc.url)).catch(e=>console.error('Order email failed:',e.message))
    }
  })
  kitchen.post('/status/:id',async(req,res)=>{
    const moved=await req.kitchenDb(async t=>{
      const row=await t.get('orders',req.params.id)
      ensure(row?.state==='paid'&&req.body.stage===row.stage+1&&stages[req.body.stage],'Refresh the order list',409)
      row.stage++
      row.times??=[row.created]
      row.times[row.stage]=Date.now()
      await t.put('orders',row)
      return row
    })
    if(req.preview)return res.json({ok:true})
    announce(moved.owner)
    push.send('user',moved.owner,{title:'Order update',body:'Your '+(moved.lines?.reduce((n,l)=>n+l.qty,0)>1?'order':nameOf(moved))+' is now: '+stages[moved.stage],tag:'forno-'+moved._id})
    res.json({ok:true})
  })
  kitchen.post('/stock',async(req,res)=>{
    const {id,value,add}=req.body
    ensure(add===undefined||add===true&&id!=='threshold','Invalid restock')
    ensure(Number.isInteger(value)&&value>=0&&value<=9999,'Use 0–9999 units')
    await req.kitchenDb(async t=>{
      const stock=await t.get('stock','menu')
      if(id==='threshold')stock.threshold=value
      else{
        ensure(Number.isInteger(id)&&items[id],'Invalid ingredient')
        stock.counts[id]=add?Math.min(9999,stock.counts[id]+value):value
        if(stock.counts[id]>=stock.threshold)stock.alerted=stock.alerted.filter(x=>x!==id)
      }
      await t.put('stock',stock)
    })
    if(req.preview)return res.json({ok:true})
    announceAll()
    checkSoon()
    res.json({ok:true})
  })
  // Check shortly after a change. The pause puts several quick edits into one email.
  let soon
  function checkSoon(){
    clearTimeout(soon)
    soon=setTimeout(()=>checkStock().catch(e=>console.error('Stock job failed:',e.message)),1200)
  }
  async function tick(){
    attempts.clear()
    previews.expire()
    await checkStock()
  }
  async function checkStock(){
    const {low,stock:current}=await db(async t=>{
      const stock=await t.get('stock','menu')
      const pending=await t.list('orders',{state:'pending'})
      for(const row of pending)if(Date.now()-row.created>900000){
        row.state='expired'
        demand(row).forEach((qty,id)=>stock.counts[id]+=qty)
        await t.put('orders',row)
      }
      const ids=stock.counts.flatMap((v,i)=>v<stock.threshold?[i]:[])
      const fresh=ids.filter(i=>!stock.alerted.includes(i))
      stock.alerted=ids
      await t.put('stock',stock)
      return {low:fresh,stock}
    })
    if(low.length)try{
      await mailTeam(lowStock(current,low,svc.url))
    }catch(e){
      await db(async t=>{
        const stock=await t.get('stock','menu')
        stock.alerted=stock.alerted.filter(id=>!low.includes(id))
        await t.put('stock',stock)
      })
      throw e
    }
  }
  const timer=setInterval(()=>tick().catch(e=>console.error('Stock job failed:',e.message)),60000)
  app.use((err,req,res,next)=>res.status(err.http||500).json({error:err.http?err.message:'Service unavailable. Check server configuration.'}))
  const server=app.listen(port,demo?'127.0.0.1':'0.0.0.0',()=>console.log('Forno:',svc.url,demo?'(local demo)':'(Razorpay test)'))
  server.on('close',()=>{clearInterval(timer);clearTimeout(soon);db.close?.()})
  return {server,tick}
}
if(require.main===module)start(process.argv.includes('--demo')).catch(e=>{console.error(e.message);process.exitCode=1})
module.exports=start
