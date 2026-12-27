import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {Pizza as Logo, ShoppingBag, UserRound, ArrowRight, Plus, Check, ArrowLeft, Menu as Bars} from 'lucide-react'
import Pizza from './Pizza'
import './style.css'

const money=n=>'₹'+n
const groups=['Base','Sauce','Cheese','Vegetables']
const blank=[0,5,10]
async function api(path,body){
 const session=JSON.parse(sessionStorage.getItem('forno')||'null')
 const response=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(session?.token||'')},body:body&&JSON.stringify(body)})
 const data=await response.json()
 if(!response.ok)throw Error(data.error||'Request failed')
 return data
}
async function checkout(order,email){
 if(!window.Razorpay)await new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.src='https://checkout.razorpay.com/v1/checkout.js'
   script.onload=resolve
   script.onerror=()=>reject(Error('Checkout could not load'))
   document.head.append(script)
 })
 return new Promise((resolve,reject)=>new window.Razorpay({key:order.key,order_id:order.gateway,amount:order.total*100,currency:'INR',name:'Forno',prefill:{email},handler:resolve,modal:{ondismiss:()=>reject(Error('Checkout closed. The reservation expires after 15 minutes.'))}}).open())
}
function App(){
 const [hash,code]=location.hash.slice(1).split('=')
 const [page,setPage]=useState(['verify','reset'].includes(hash)?hash:'menu')
 const [session,setSession]=useState(JSON.parse(sessionStorage.getItem('forno')||'null'))
 const [menu,setMenu]=useState(null),[orders,setOrders]=useState([])
 const [picks,setPicks]=useState(blank),[step,setStep]=useState(0)
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const [pending,setPending]=useState(false),[link,setLink]=useState('')
 const [address,setAddress]=useState(''),[nav,setNav]=useState(false)
 const admin=session?.role==='admin'
 const go=target=>{setNav(false);setPage(target);setNotice('');setError('');setLink('');window.scrollTo(0,0)}
 const run=async fn=>{
   setBusy(true);setError('');setNotice('')
   try{await fn()}catch(e){setError(e.message)}finally{setBusy(false)}
 }
 useEffect(()=>{
   let active=true
   const refresh=async()=>{
     try{
      const m=await api('menu')
      if(active)setMenu(m)
      if(session&&page==='orders'){
       const result=await api((admin?'admin':'customer')+'/orders')
       if(active)setOrders(result.sort((a,b)=>b.created-a.created))
      }
     }catch(e){if(active)setError(e.message)}
   }
   refresh()
   const id=setInterval(refresh,5000)
   return ()=>{active=false;clearInterval(id)}
 },[page,session])
 if(!menu)return <main>{error||'Warming the oven…'}</main>
 const {items,counts,recipes,stages,demo}=menu
 const cost=ids=>ids.reduce((sum,i)=>sum+items[i].price,0)
 const describe=ids=>ids.map(i=>items[i].name).join(' · ')
 const title=ids=>recipes.find(r=>r.picks.join()===ids.join())?.title||'Custom pizza'
 function build(ids=blank){setPicks(ids);setStep(0);go('build')}
 function select(id){
   if(step<3)setPicks(picks.map((x,i)=>i===step?id:x))
   else setPicks(picks.includes(id)?picks.filter(x=>x!==id):[...picks,id])
 }
 function logout(){
   sessionStorage.removeItem('forno');setSession(null);setOrders([]);setAddress('');setPending(false);go('menu')
 }
 function auth(e){
   e.preventDefault()
   const fields=Object.fromEntries(new FormData(e.currentTarget))
   run(async()=>{
     const data=await api('auth/'+page,{...fields,code})
     history.replaceState(null,'',location.pathname)
     if(data.token){
       sessionStorage.setItem('forno',JSON.stringify(data));setSession(data)
       go(data.role==='admin'?'orders':pending?'summary':'menu');setPending(false)
     }else{
       go('login');setNotice(data.message);setLink(data.link)
     }
   })
 }
 function pay(){
   if(!session){setPending(true);go('login');return}
   run(async()=>{
     const order=await api('customer/order',{picks,address})
     const proof=demo?{success:true}:await checkout(order,session.email)
     const result=await api('customer/confirm/'+order._id,proof)
     setOrders([result]);go('orders')
   })
 }
 const editStock=(e,id)=>{
   e.preventDefault()
   const value=Number(new FormData(e.currentTarget).get('value'))
   run(async()=>{await api('admin/stock',{id,value});setMenu(await api('menu'));setNotice('Inventory updated')})
 }
 const stockForm=(id,value)=><form className="stock" key={id+'-'+value} onSubmit={e=>editStock(e,id)}>
   <span>{id==='threshold'?'Low stock threshold':items[id].name}</span>
   <input aria-label={id==='threshold'?'Threshold':items[id].name} required name="value" min="0" max="9999" type="number" defaultValue={value}/>
   <button disabled={busy}>Save</button></form>
 const authTitle={login:'Welcome back',register:'Create account',forgot:'Forgot password?',admin:'Kitchen sign in',verify:'Verify your email',reset:'New password'}
 return <>
 <header><div className="wrap bar">
   <button className="brand" onClick={()=>go('menu')}><Logo size={36} strokeWidth={2.6}/>forno</button>
   <nav className={nav?'open':''}>
    <button onClick={()=>go('menu')}>Menu</button>
    {admin?<button onClick={()=>go('stock')}>Inventory</button>:<button onClick={()=>build()}>Build your own</button>}
    {session&&<button onClick={()=>go('orders')}><ShoppingBag size={17}/>{admin?'Orders':'My orders'}</button>}
   </nav>
   <button className="outline" onClick={session?logout:()=>go('login')}><UserRound size={17}/>{session?'Sign out':'Sign in'}</button>
   <button className="mobile" aria-label="Toggle menu" onClick={()=>setNav(!nav)}><Bars/></button>
 </div></header>
 <main>
 {demo&&page!=='menu'&&<small>LOCAL DEMO · Simulated payments and email · Temporary data</small>}
 {error&&<p className="alert" role="alert">{error}</p>}
 {notice&&<p role="status">{notice}</p>}
 {page==='menu'&&<>
  <section className="hero">
   <div><small>FORNO PIZZA KITCHEN &nbsp; / &nbsp; KOLKATA</small>
   <h1>Made fresh.<br/><em>Made yours.</em></h1>
   <p>Pick your crust, sauce and toppings.<br/>We’ll take it from there.</p>
   <button className="light" onClick={()=>admin?go('orders'):build()}>{admin?'View orders':'Build your pizza'} <ArrowRight size={19}/></button></div>
   <Pizza picks={recipes[0].picks}/>
  </section>
  <div className="split"><h2>House favourites</h2><small>6 SIGNATURE PIZZAS</small></div>
  <section className="grid">{recipes.map(r=><article key={r.title}>
   <div className="art"><Pizza picks={r.picks}/></div>
   <div className="info"><div className="split"><h3>{r.title}</h3><b>{money(cost(r.picks))}</b></div>
   <p>{describe(r.picks.slice(1))}</p>
   {!admin&&<button className="outline" onClick={()=>build(r.picks)}>Customise <Plus size={16}/></button>}</div>
  </article>)}</section>
 </>}
 {['build','summary'].includes(page)&&<section className="builder">
  <div className="preview"><Pizza picks={picks}/><h2>{title(picks)}</h2><p>{describe(picks)}</p></div>
  <div className="panel">{page==='build'?<>
   <small>STEP {step+1} OF 4</small><h2>{['Choose a base','Choose a sauce','Pick your cheese','Add vegetables'][step]}</h2>
   {items.map((item,i)=>item.group===groups[step]&&<button key={i} aria-pressed={picks.includes(i)} disabled={!counts[i]&&!picks.includes(i)} className={'choice '+(picks.includes(i)?'active':'')} onClick={()=>select(i)}>
    {item.name}<span>{counts[i]?money(item.price):'Sold out'}</span>{picks.includes(i)&&<Check size={17}/>}</button>)}
   <div className="split actions"><button onClick={()=>step?setStep(step-1):go('menu')}><ArrowLeft size={16}/> Back</button>
   <button className="red" onClick={()=>step===3?go('summary'):setStep(step+1)}>{step===3?'Review':'Next'} · {money(cost(picks))}</button></div>
  </>:<>
   <h2>Order summary</h2>
   {picks.map(i=><p key={i} className="split">{items[i].name}<b>{money(items[i].price)}</b></p>)}
   <h3 className="split">Total <span>{money(cost(picks))}</span></h3>
   <label>Delivery address<textarea maxLength="300" value={address} onChange={e=>setAddress(e.target.value)} placeholder="House, street, city and PIN"/></label>
   {picks.some(i=>!counts[i])&&<p>Sold out — {describe(picks.filter(i=>!counts[i]))}. Edit your pizza.</p>}
   <div className="split actions"><button onClick={()=>go('build')}>Edit</button><button className="red" disabled={busy||picks.some(i=>!counts[i])} onClick={pay}>{!session?'Sign in to order':demo?'Simulate success':'Pay via Razorpay (test)'}</button></div>
  </>}</div>
 </section>}
 {authTitle[page]&&<form key={page} className="panel signin" onSubmit={auth}>
  <h2>{authTitle[page]}</h2>
  {link&&<p><a href={link} onClick={e=>{e.preventDefault();location.assign(link);location.reload()}}>Open demo email link</a></p>}
  {!['verify','reset'].includes(page)&&<label>Email<input name="email" type="email" required/></label>}
  {!['forgot','verify'].includes(page)&&<label>Password<input name="password" type="password" required minLength="8" maxLength="128"/></label>}
  {['reset','register'].includes(page)&&<p>Use at least 8 characters including a number.</p>}
  {page==='admin'&&demo&&<p>Demo login · admin@forno.test / FornoDemo123!</p>}
  <button disabled={busy} className="red">{{login:'Sign in',admin:'Sign in',forgot:'Send reset link',register:'Register',verify:'Verify email',reset:'Save password'}[page]}</button>
  {page==='login'?<div className="split"><button type="button" onClick={()=>go('register')}>Register</button><button type="button" onClick={()=>go('forgot')}>Forgot password?</button></div>:<button type="button" onClick={()=>go('login')}>Customer sign in</button>}
 </form>}
 {page==='orders'&&<><h2>{admin?'Kitchen orders':'My orders'}</h2>
 {!orders.length&&<p>No orders yet.</p>}
 {orders.map(o=><section className="panel order" key={o._id}>
  <small>#{o._id.slice(-6)} · {new Date(o.created).toLocaleString()}</small>
  <h3 className="split">{title(o.picks)}<span>{money(o.total)}</span></h3>
  <p>{describe(o.picks)}</p><p>{admin&&o.owner+' · '}{o.address}</p>
  <div className="steps">{stages.map((s,i)=><span key={s} className={i<=o.stage?'done':''}>{s}</span>)}</div>
  {admin&&o.stage<2&&<button disabled={busy} className="red" onClick={()=>run(async()=>{await api('admin/status/'+o._id,{stage:o.stage+1});setOrders((await api('admin/orders')).reverse())})}>Move to {stages[o.stage+1]}</button>}
 </section>)}</>}
 {page==='stock'&&<><h2>Inventory</h2>{stockForm('threshold',menu.threshold)}
 {groups.map(g=><section key={g} className="panel order"><h3>{g}</h3>{items.map((x,i)=>x.group===g&&<div key={i} className={counts[i]<menu.threshold?'low':''}>{stockForm(i,counts[i])}</div>)}</section>)}</>}
 </main>
 <footer className="wrap split"><span>Forno Pizza Kitchen · {demo?'Local demo':'Test checkout'}</span>{!session&&<button onClick={()=>go('admin')}>Kitchen sign in</button>}</footer>
 </>
}
createRoot(document.getElementById('root')).render(<App/>)
