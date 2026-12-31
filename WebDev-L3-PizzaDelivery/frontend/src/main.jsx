import React,{useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {Pizza as Logo, ShoppingBag, UserRound, ArrowRight, Plus, Check, ArrowLeft, Menu as Bars, Eye, EyeOff, Heart, Minus, ShoppingCart, Download, RotateCcw} from 'lucide-react'
import Pizza,{LivePizza,Swatch} from './Pizza'
import Story from './Story'
import oven from './photos/oven.webp'
import dough from './photos/dough.webp'
import flour from './photos/flour.webp'
import './style.css'
import {customerAuth} from './auth'
import {suggestNames} from './names'
import {money,sameRecipe,linesOf,isActive,cartSize,cartKey,addLine,savedCart,keepCart,MAX} from './shop'
import Tracking,{Progress} from './Tracking'
import Overview from './Overview'
import Profile from './Profile'
import Customer,{forgetCustomers} from './Customer'
import {Loading,Skeleton,Empty,Paid} from './Bits'

let config,customer
const callback=new URLSearchParams(location.hash.slice(1))
const query=new URLSearchParams(location.search)
const failedAuth=[query,callback].find(params=>params.has('error')||params.has('error_code'))
const recovery=callback.get('type')==='recovery'
const saved=()=>JSON.parse(sessionStorage.getItem('forno')||'null')

const groups=['Base','Sauce','Cheese','Vegetables']
const blank=[0,5,10]
const listed=(recipes,ids)=>recipes.find(r=>sameRecipe(r.picks,ids))
const nameOf=(recipes,ids)=>listed(recipes,ids)?.title||'Custom pizza'
// The kitchen's menu includes hidden pizzas. If it cannot load, the public one still does.
const loadMenu=admin=>admin?api('admin/menu').catch(e=>{if(saved()?.preview||e.status===403)throw e;return api('menu')}):api('menu')
const newPizza={picks:blank,title:null,price:null,idea:0}
async function bearer(){
 const session=saved()
 return 'Bearer '+((customer&&session?.role==='user'?(await customer.auth.getSession()).data.session?.access_token:session?.token)||'')
}
// Keeps one connection open. The server uses it to say when orders or stock change.
function listen(role,onChange){
 const stop=new AbortController()
 ;(async()=>{
   while(!stop.signal.aborted){
     try{
       const res=await fetch('/api/'+role+'/live',{headers:{Authorization:await bearer()},signal:stop.signal})
       const reader=res.ok&&res.body.getReader()
       while(reader){
         const {done,value}=await reader.read()
         if(done)break
         if(new TextDecoder().decode(value).includes('changed'))onChange()
       }
     }catch{}
     await new Promise(r=>setTimeout(r,4000))
   }
 })()
 return ()=>stop.abort()
}
// Asks the browser for a push address and gives it to the server.
let pushed=false
const pushAddress=async()=>(await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription())
const within=(ms,work)=>Promise.race([work,new Promise((_,no)=>setTimeout(()=>no(Error('No answer from the push service')),ms))])
// Two tabs asking at the same moment can block each other, so they take turns.
const inTurn=work=>navigator.locks?navigator.locks.request('forno-push',work):work()
async function subscribe(role,tries=6){
 pushed=false
 try{
   await navigator.serviceWorker.register('/sw.js')
   const {pushManager}=await navigator.serviceWorker.ready
   const options={userVisibleOnly:true,applicationServerKey:config.push}
   const subscription=await inTurn(()=>within(45000,pushManager.subscribe(options).catch(async e=>{
     // The server's key changed, so start again with the new one.
     const old=await pushManager.getSubscription()
     if(!old)throw e
     await old.unsubscribe()
     return pushManager.subscribe(options)
   })))
   if(saved()?.role!==role)return
   await api((role==='admin'?'admin':'customer')+'/push',{subscription})
   pushed=true
 }catch(e){
   console.warn('Push is unavailable, so notifications need an open tab:',e.message)
   // The push service can be slow to answer the first time.
   if(tries>1)setTimeout(()=>{if(saved()?.role===role)subscribe(role,tries-1)},5000)
 }
}
const alertState=()=>'Notification' in window?Notification.permission:'unsupported'
// The backup when push is unavailable. Skipped for a customer who is already looking at Forno.
async function notify(title,body,tag,stay,open){
 if(pushed||alertState()!=='granted'||(!stay&&!document.hidden&&document.hasFocus()))return
 const options={body,tag,renotify:true,requireInteraction:stay,data:{role:stay?'admin':'user'}}
 try{
   const note=new Notification(title,options)
   note.onclick=()=>{window.focus();open();note.close()}
 }catch{
   // Android browsers refuse the constructor and need the service worker.
   try{
     await navigator.serviceWorker.register('/sw.js')
     await (await navigator.serviceWorker.ready).showNotification(title,options)
   }catch(e){console.warn('Notification failed:',e.message)}
 }
}
async function api(path,body){
 const response=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:await bearer()},body:body&&JSON.stringify(body)})
 const data=await response.json()
 if(!response.ok)throw Object.assign(Error(data.error||'Request failed'),{status:response.status})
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
function Password({label='Password',name='password',autoComplete}){
 const [show,setShow]=useState(false)
 return <label>{label}<span className="secret">
  <input name={name} aria-label={label} autoComplete={autoComplete} type={show?'text':'password'} autoCapitalize="none" autoCorrect="off" spellCheck="false" required minLength="8" maxLength="128"/>
  <button type="button" aria-label={(show?'Hide ':'Show ')+label.toLowerCase()} onClick={()=>setShow(!show)}>{show?<EyeOff size={20}/>:<Eye size={20}/>}</button>
 </span></label>
}
function App(){
 const [hash,code]=location.hash.slice(1).split('=')
 const [page,setPage]=useState(!customer&&['verify','reset'].includes(hash)?hash:hash==='kitchen'?(saved()?.role==='admin'?'orders':'admin'):hash==='orders'?(saved()?'orders':'login'):'menu')
 const [session,setSession]=useState(saved)
 const [menu,setMenu]=useState(null),[orders,setOrders]=useState([])
 const [picks,setPicks]=useState(blank),[step,setStep]=useState(0)
 useEffect(()=>{
   if(!customer)return
   if(failedAuth){
     history.replaceState(null,'',location.pathname)
     setPage('login')
     setError(failedAuth.get('error_code')==='bad_oauth_state'
       ? 'Google sign-in expired or was already used. Select Continue with Google to start again in this tab.'
       : 'Sign-in failed or the link expired. Please try again.')
   }
   const {data}=customer.auth.onAuthStateChange((event,current)=>{
     if(!customer.isOwn(current))return
     if(current){
       const user={role:'user',email:current.user.email}
       // Supabase repeats SIGNED_IN whenever the tab regains focus.
       const old=saved()
       const repeat=old?.role==='user'&&old.email===user.email
       sessionStorage.setItem('forno',JSON.stringify(user))
       if(!repeat)setSession(user)
       if(event==='PASSWORD_RECOVERY'||(recovery&&event==='INITIAL_SESSION'))go('reset')
       else if(event==='SIGNED_IN'){
         const draft=sessionStorage.getItem('forno-draft')
         if(draft){
           sessionStorage.removeItem('forno-draft')
           const order=JSON.parse(draft)
           setAddress(order.address);setPending(false);go('summary')
         }else if(!repeat)go('menu')
       }
     }else if(saved()?.role==='user'){
       sessionStorage.removeItem('forno');setSession(null);setOrders([]);setLoaded(false);if(!failedAuth||event!=='INITIAL_SESSION')go('login')
     }
   })
   return ()=>data.subscription.unsubscribe()
 },[])
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const [pending,setPending]=useState(false),[link,setLink]=useState('')
 const [address,setAddress]=useState(''),[nav,setNav]=useState(false)
 const [held,setHeld]=useState('')
 const [cart,setCart]=useState(savedCart),[editing,setEditing]=useState(null)
 const [paid,setPaid]=useState(null),[loaded,setLoaded]=useState(false)
 const [profile,setProfile]=useState(null),[overview,setOverview]=useState(null),[day,setDay]=useState(null)
 const [focus,setFocus]=useState(null),[changing,setChanging]=useState(false),renewing=useRef(false)
 const [filter,setFilter]=useState('all'),[limit,setLimit]=useState(10)
 useEffect(()=>keepCart(cart),[cart])
 const [team,setTeam]=useState(null),[toast,setToast]=useState('')
 const [draft,setDraft]=useState(newPizza)
 const [alerts,setAlerts]=useState(alertState)
 const reload=useRef(()=>{}),seen=useRef({})
 const admin=session?.role==='admin'
 const preview=!!session?.preview
 const [registrationEmail,setRegistrationEmail]=useState('')
 const go=target=>{setRegistrationEmail('');setNav(false);setPage(target);setChanging(false);setDay(null);setFocus(null);setNotice('');setError('');setLink('');window.scrollTo(0,0)}
 const showMenu=()=>{
   if(page!=='menu')go('menu')
   setNav(false)
   const calm=page!=='menu'||matchMedia('(prefers-reduced-motion: reduce)').matches
   setTimeout(()=>document.getElementById('favourites')?.scrollIntoView({behavior:calm?'instant':'smooth'}),60)
 }
 const run=async fn=>{
   setBusy(true);setError('');setNotice('')
   try{await fn()}catch(e){setError(e.message)}finally{setBusy(false)}
 }
 useEffect(()=>{
   let active=true
   const refresh=async all=>{
     setAlerts(alertState())
     try{
      if(preview){
       const data=await api('admin/rejoin',{})
       if(!active)return
       if(data.token){
        forgetCustomers();setOverview(null);setOrders([]);setLoaded(false);setMenu(null);setDraft(newPizza);setFilter('all')
        sessionStorage.setItem('forno',JSON.stringify(data));setSession(data)
        go('orders');return setNotice('You have access to the real kitchen again.')
       }
      }
      const m=await loadMenu(admin)
      if(active)setMenu(m)
      if(session&&(all||['orders','success'].includes(page))){
       const result=await api((admin?'admin':'customer')+'/orders').catch(e=>{if(page==='orders')throw e})
       if(active&&result)track(result,m)
      }
      if(admin&&page==='overview'){const o=await api('admin/overview'+(day?'?day='+day:''));if(active)setOverview(o)}
      if(admin&&page==='team'){const t=await api('admin/team');if(active)setTeam(t)}
     }catch(e){
       if(!active)return
       // A password change is under way, so the old login may fail for a moment.
       if(renewing.current)return
       if(preview?e.status===401:admin&&e.status===403){
         forgetCustomers();setOverview(null);setTeam(null);setLoaded(false)
         sessionStorage.removeItem('forno');setSession(null);setOrders([]);setMenu(null);go('admin')
         if(!preview)return setError('Your kitchen sign-in has ended. Sign in again.')
       }
       setError(e.message)
     }
   }
   reload.current=()=>refresh(true)
   refresh(true)
   // The open connection is instant. This is the backup if it drops.
   const id=setInterval(refresh,5000)
   const back=()=>{if(document.visibilityState==='visible')refresh(true)}
   document.addEventListener('visibilitychange',back)
   return ()=>{active=false;clearInterval(id);document.removeEventListener('visibilitychange',back)}
 },[page,session,day])
 useEffect(()=>{
   setProfile(null)
   if(session?.role!=='user')return
   let active=true
   api('customer/profile').then(p=>{if(active){setProfile(p);setAddress(a=>a||p.addresses[0]||'')}}).catch(()=>{})
   return ()=>{active=false}
 },[session])
 useEffect(()=>session&&!preview?listen(admin?'admin':'customer',()=>reload.current()):undefined,[session])
 useEffect(()=>{
   // On the menu a notice floats over the page, so it clears itself.
   if(!notice||page!=='menu')return
   const id=setTimeout(()=>setNotice(''),6000)
   return ()=>clearTimeout(id)
 },[notice,page])
 useEffect(()=>{
   if(!toast)return
   // Wait for the visitor to come back before the countdown starts.
   let id
   const count=()=>{clearTimeout(id);if(!document.hidden)id=setTimeout(()=>setToast(''),9000)}
   count()
   document.addEventListener('visibilitychange',count)
   return ()=>{clearTimeout(id);document.removeEventListener('visibilitychange',count)}
 },[toast])
 useEffect(()=>{
   const tapped=e=>{
     if(e.data==='orders'&&saved())go('orders')
     if(e.data==='role')e.ports[0].postMessage(saved()?.role)
   }
   navigator.serviceWorker?.addEventListener('message',tapped)
   return ()=>navigator.serviceWorker?.removeEventListener('message',tapped)
 },[])
 useEffect(()=>{if(session&&!preview&&alerts==='granted')subscribe(session.role)},[session,alerts])
 async function allowAlerts(){
   const answer=await Notification.requestPermission()
   setAlerts(answer)
   if(answer==='granted')setNotice('Notifications are on. We’ll tell you when something changes.')
 }
 // Compares with the last list to announce new orders to the kitchen and progress to the customer.
 function track(list,{recipes,stages}){
   const who=session.role+session.email+preview
   const old=seen.current.who===who?seen.current.stage:null
   // A late reply must not move an order back and announce it twice.
   seen.current={who,stage:{...old,...Object.fromEntries(list.map(o=>[o._id,Math.max(o.stage,old?.[o._id]??0)]))}}
   setOrders(list.sort((a,b)=>b.created-a.created));setLoaded(true)
   if(!old)return
   for(const o of list.filter(o=>admin?!(o._id in old):o.stage>old[o._id])){
     const name=o.title||nameOf(recipes,o.picks)
     const text=admin?'New order: '+name+' · '+money(o.total):'Your '+(/^\d+ pizzas$/.test(name)?'order':name)+' is now: '+stages[o.stage]
     setToast(text)
     notify(admin?'New order':'Order update',admin?name+' · '+money(o.total):text,'forno-'+(admin?'new-':'')+o._id,admin,()=>go('orders'))
   }
 }
 if(!menu)return <Loading text={error||undefined}/>
 const {items,counts,recipes,stages,demo}=menu
 const sum=ids=>ids.reduce((total,i)=>total+items[i].price,0)
 // A kitchen price covers that pizza exactly as listed.
 const cost=ids=>listed(recipes,ids)?.price??sum(ids)
 const describe=ids=>ids.map(i=>items[i].name).join(' · ')
 const title=ids=>nameOf(recipes,ids)
 const onMenu=recipes.filter(r=>!r.hidden).length
 const lowCount=counts.filter(n=>n<menu.threshold).length
 const gone=ids=>ids.filter(i=>!counts[i])
 const cartTotal=cart.reduce((n,l)=>n+cost(l.picks)*l.qty,0)
 // Stock already reserved by this customer must not block their own retry.
 const short=held===cartKey(cart)?[]:items.flatMap((_,i)=>cart.reduce((n,l)=>n+(l.picks.includes(i)?l.qty:0),0)>counts[i]?[i]:[])
 // Editing holds the place of the cart line being changed.
 function build(ids=blank,line=null){setPicks(ids);setStep(0);setEditing(line);go('build')}
 const full=()=>setNotice('Your cart is full. One order can have up to '+MAX+' pizzas.')
 function quickAdd(r){
   if(cartSize(cart)>=MAX)return full()
   setCart(addLine(cart,r.picks));setError('');setNotice(r.title+' is in your cart')
 }
 function finishPizza(){
   const line=cart[editing]
   if(!line&&cartSize(cart)>=MAX)return full()
   setCart(line?addLine(cart.filter(l=>l!==line),picks,line.qty):addLine(cart,picks))
   setEditing(null);go('summary')
 }
 function orderNow(r){
   // Already in the cart means the customer only wants to check out.
   if(!cart.some(l=>sameRecipe(l.picks,r.picks))){
     if(cartSize(cart)>=MAX)return full()
     setCart(addLine(cart,r.picks))
   }
   go('summary')
 }
 const setQty=(line,qty)=>setCart(qty<1?cart.filter(l=>l!==line):cart.map(l=>l===line?{...l,qty}:l))
 function orderAgain(o){
   setCart(linesOf(o).reduce((next,l)=>addLine(next,l.picks,l.qty),cart));go('summary')
 }
 async function saveProfile(change,message){
   let ok=false
   await run(async()=>{setProfile(await api('customer/profile',{...profile,...change}));setNotice(message);ok=true})
   return ok
 }
 function favourite(r){
   if(!session)return go('login')
   if(!profile)return
   const on=profile.favourites.includes(r.id)
   saveProfile({favourites:on?profile.favourites.filter(id=>id!==r.id):[...profile.favourites,r.id].slice(-40)},r.title+(on?' removed from favourites':' saved to favourites'))
 }
 function select(id){
   if(step<3)setPicks(picks.map((x,i)=>i===step?id:x))
   else setPicks(picks.includes(id)?picks.filter(x=>x!==id):[...picks,id])
 }
 async function googleLogin(){
   if(busy)return
   setBusy(true);setError('');setNotice('')
   const restore=()=>setBusy(false)
   window.addEventListener('pageshow',restore,{once:true})
   try{await customer.submit('google',{})}
   catch(e){
     window.removeEventListener('pageshow',restore)
     restore();setError(e.message)
   }
 }
 async function logout(){
   pushed=false
   if(preview){
     await api('admin/end-preview',{}).catch(()=>{})
     setMenu(null)
   }
   const address=!preview&&await pushAddress().catch(()=>null)
   if(address)await api((admin?'admin':'customer')+'/push/remove',{endpoint:address.endpoint}).catch(()=>{})
   if(customer&&!admin){
     const {error}=await customer.auth.signOut({scope:'local'})
     if(error){setError(error.message);return}
   }
   sessionStorage.removeItem('forno-draft')
   if(!admin)setCart([])
   forgetCustomers()
   sessionStorage.removeItem('forno');setSession(null);setOrders([]);setLoaded(false);setOverview(null);setPaid(null);setFilter('all');setTeam(null);setDraft(newPizza);setToast('');setAddress('');setHeld('');setPending(false);go('menu')
 }
 function auth(e){
   e.preventDefault()
   const form=e.currentTarget
   const fields=Object.fromEntries(new FormData(form))
   async function loginHelp(error){
     if(page!=='login'||(customer?error.code!=='invalid_credentials':error.status!==401))throw error
     const {next}=await api('auth/login-help',{email:fields.email}).catch(()=>({}))
     if(!form.isConnected||form.elements.email.value!==fields.email)return
     if(next==='register'){
       go('register');setRegistrationEmail(fields.email)
       setNotice('No account found for this email. Register below to create one.')
     }else if(next==='google'&&config.supabase?.google){
       setNotice('This email is linked to Google. Choose “Continue with Google” to sign in.')
     }else{
       setError('Check your email and password.'+(config.supabase?.google?' If you signed up with Google, choose “Continue with Google”.':'')+' New here? Choose Register.')
     }
   }
   run(async()=>{
     if(customer&&page!=='admin'){
       if(['register','reset'].includes(page)&&!/[0-9]/.test(fields.password))throw Error('Include a number in your password')
       let result
       try{result=await customer.submit(page,fields)}catch(error){return loginHelp(error)}
       if(page==='reset'){
         const {error}=await customer.auth.signOut()
         if(error)throw error
         go('login');setNotice('Password updated. Sign in again.')
       }else if(page==='forgot'||(page==='register'&&!result.session)){
         go('login');setNotice('If your account is eligible, we’ll email you a link. Check your inbox and your Spam or Junk folder.')
       }
       return
     }
     let data
     try{data=await api('auth/'+page,{...fields,code})}catch(error){return loginHelp(error)}
     history.replaceState(null,'',location.pathname)
     if(data.token){
       if(data.preview)setMenu(null)
       sessionStorage.setItem('forno',JSON.stringify(data));setSession(data)
       go(data.role==='admin'?'orders':pending?'summary':'menu');setPending(false)
     }else{
       go('login');setNotice(data.message);setLink(data.link)
     }
   })
 }
 function pay(){
   if(!session){
     if(customer)sessionStorage.setItem('forno-draft',JSON.stringify({address}))
     setPending(true);go('login');return}
   run(async()=>{
     setHeld('')
     const order=await api('customer/order',{lines:cart,address,shown:cartTotal}).catch(e=>{reload.current();throw e})
     setHeld(cartKey(cart))
     const proof=demo?{success:true}:await checkout(order,session.email)
     const result=await api('customer/confirm/'+order._id,proof)
     setHeld('');setCart([]);setPaid(result);setOrders([result,...orders]);go('success')
   })
 }
 const invite=email=>run(async()=>{
   const {message,password}=await api('admin/team',{email})
   setTeam(await api('admin/team'));setNotice(message+(password?' Demo password: '+password:''))
 })
 const addMember=e=>{
   e.preventDefault()
   const form=e.currentTarget
   invite(new FormData(form).get('email')).then(()=>form.reset())
 }
 const changePassword=e=>{
   e.preventDefault()
   const {old,password,repeat}=Object.fromEntries(new FormData(e.currentTarget))
   run(async()=>{
     if(!/[0-9]/.test(password))throw Error('Include a number in your new password')
     if(password!==repeat)throw Error('The two new passwords do not match')
     renewing.current=true
     try{
       const data=await api('admin/password',{old,password})
       sessionStorage.setItem('forno',JSON.stringify(data));setSession(data)
       setChanging(false);setNotice('Password changed. Other devices using this login were signed out.')
     }finally{renewing.current=false}
   })
 }
 const removeMember=email=>{
   if(confirm('Remove '+email+' from the kitchen team? They lose access straight away.'))
     run(async()=>{await api('admin/team/remove',{email});setTeam(await api('admin/team'));setNotice(email+' was removed')})
 }
 // Until the kitchen types its own, the name and price follow the ingredients.
 const ideas=suggestNames(draft.picks,recipes.filter(r=>r.id!==draft.id).map(r=>r.title))
 const draftTitle=draft.title??ideas[draft.idea%ideas.length]
 const draftPrice=draft.price??sum(draft.picks)
 const pickDraft=id=>{
   const slot=groups.indexOf(items[id].group)
   setDraft({...draft,idea:0,picks:slot<3?draft.picks.map((x,i)=>i===slot?id:x):
     draft.picks.includes(id)?draft.picks.filter(x=>x!==id):[...draft.picks,id]})
 }
 const savePizza=e=>{
   e.preventDefault()
   run(async()=>{
     await api('admin/pizza',{id:draft.id,picks:draft.picks,title:draftTitle,price:Number(draftPrice)})
     setMenu(await loadMenu(true));showMenu()
     setNotice(draftTitle.trim()+(draft.id?' was updated':' is on the menu'))
   })
 }
 const editPizza=r=>{setDraft(r?{...newPizza,...r}:newPizza);go('pizzas')}
 const hidePizza=r=>run(async()=>{await api('admin/pizza/hide',{id:r.id,hidden:!r.hidden});setMenu(await loadMenu(true));setNotice(r.title+(r.hidden?' is back on the menu':' is hidden from customers'))})
 const resetPizza=()=>{
   if(confirm('Put back the original name, ingredients and price?'))
     run(async()=>{await api('admin/pizza/reset',{id:draft.id});setMenu(await loadMenu(true));showMenu();setNotice('Original pizza restored')})
 }
 const removePizza=r=>{
   if(confirm('Remove '+r.title+' from the menu? Orders already placed are not affected.'))
     run(async()=>{await api('admin/pizza/remove',{id:r.id});setMenu(await loadMenu(true));setNotice(r.title+' was removed')})
 }
 const editStock=(e,id)=>{
   e.preventDefault()
   const value=Number(new FormData(e.currentTarget).get('value'))
   run(async()=>{await api('admin/stock',{id,value});setMenu(await loadMenu(true));setNotice('Inventory updated')})
 }
 const restock=ids=>run(async()=>{
   for(const id of ids)await api('admin/stock',{id,value:50,add:true})
   setMenu(await loadMenu(true));setNotice(ids.length===1?'Added 50 '+items[ids[0]].name:'Added 50 to '+ids.length+' ingredients')
 })
 const stockForm=(id,value)=><form className="stock" key={id+'-'+value} onSubmit={e=>editStock(e,id)}>
   <input aria-label={id==='threshold'?'Low stock threshold':items[id].name+' in stock'} required name="value" min="0" max="9999" type="number" defaultValue={value}/>
   <button disabled={busy}>Save</button></form>
 const stockRow=(x,i)=>{
   const n=counts[i],level=!n?'out':n<menu.threshold?'low':n<menu.threshold*1.5?'near':'good'
   return <div key={i} className={'supply '+level}><span>{x.name}<small>{{out:'Sold out',low:'Low',near:'Getting low',good:'In stock'}[level]}</small></span>
    <div className="gauge" role="img" aria-label={n+' left'}><i style={{width:Math.min(100,n/Math.max(menu.threshold*3,30)*100)+'%'}}/></div>
    {stockForm(i,n)}<button className="outline" disabled={busy} aria-label={'Add 50 '+x.name} onClick={()=>restock([i])}>+50</button></div>
 }
 const active=o=>admin?o.stage<2:isActive(o)
 const shown=focus?orders.filter(o=>o._id===focus):orders.filter(o=>filter==='all'||active(o)===(filter==='active'))
 // Orders still in progress are always listed. Finished ones come in batches.
 let finished=0
 const visible=shown.filter(o=>active(o)||finished++<limit)
 const paidOrder=paid&&(orders.find(o=>o._id===paid._id)||paid)
 const authTitle={login:'Welcome back',register:'Create account',forgot:'Forgot password?',admin:'Kitchen sign in',verify:'Verify your email',reset:'New password'}
 return <>
 <header><div className="bar">
   <button className="brand" onClick={()=>go('menu')}><Logo size={28} strokeWidth={2.4}/>forno</button>
   <nav className={nav?'open':''}>
    <button onClick={showMenu}>Menu</button>
    {admin?<><button aria-current={page==='overview'?'page':undefined} onClick={()=>go('overview')}>Overview</button><button aria-current={page==='stock'?'page':undefined} onClick={()=>go('stock')}>Inventory{lowCount>0&&<span className="count" aria-label={lowCount+' low on stock'}>{lowCount}</span>}</button></>:<button aria-current={page==='build'?'page':undefined} onClick={()=>build()}>Build your own</button>}
    {session&&<button aria-current={page==='orders'?'page':undefined} onClick={()=>go('orders')}><ShoppingBag size={17}/>{admin?'Orders':'My orders'}</button>}
    {session&&!admin&&<button aria-current={page==='profile'?'page':undefined} onClick={()=>go('profile')}>Profile</button>}
    {admin&&!preview&&<button aria-current={page==='team'?'page':undefined} onClick={()=>go('team')}>Team</button>}
   </nav>
   {!admin&&<button className="basket" aria-current={page==='summary'?'page':undefined} aria-label={'Cart, '+cartSize(cart)+(cartSize(cart)===1?' pizza':' pizzas')} onClick={()=>go('summary')}><ShoppingCart size={20}/>{cart.length>0&&<span className="count">{cartSize(cart)}</span>}</button>}
   <button className="outline" onClick={session?logout:()=>go('login')}><UserRound size={17}/>{session?'Sign out':'Sign in'}</button>
   <button className="mobile" aria-label="Toggle menu" aria-expanded={nav} onClick={()=>setNav(!nav)}><Bars/></button>
 </div></header>
 {toast&&<button className="toast" role="status" onClick={()=>{setToast('');go('orders')}}><ShoppingBag size={18}/>{toast}<ArrowRight size={16}/></button>}
 <main key={page} className={page==='menu'?'home':'wrap plain'}>
 {preview&&page!=='menu'&&<small>Demo kitchen · Sample orders and stock · Changes reset on your next sign-in.</small>}
 {demo&&page!=='menu'&&<small>{config.local?'LOCAL MONGODB':'LOCAL DEMO'} · Simulated payments{!customer&&' and email'} · {config.local?'Persistent data':'Temporary data'}</small>}
 {error&&<p className="alert" role="alert">{error}</p>}
 {notice&&<p className="notice" role="status">{notice}</p>}
 {page==='menu'&&<>
  <Story admin={admin} counts={groups.map(g=>items.filter(x=>x.group===g).length)} onBuild={()=>admin?go('orders'):build()} onMenu={showMenu}/>
  <section className="wrap favourites" id="favourites">
  <div className="split"><h2>House <em>favourites</em></h2><div className="menu-tools">{admin&&<button className="red" onClick={()=>editPizza()}><Plus size={17}/> Add a pizza</button>}
   <p>{!onMenu?'Build your own, just how you like it.':(onMenu===6?'Six':onMenu)+' to start from. Change anything.'}</p></div></div>
  <div className="grid">{recipes.map(r=><article key={r.id} className={r.hidden?'hidden':''}>
   <div className={'art'+(gone(r.picks).length?' gone':'')}><Pizza picks={r.picks}/>{gone(r.picks).length>0&&<span className="badge">Sold out</span>}
    {!admin&&<button className="heart" disabled={busy} aria-label={'Favourite '+r.title} aria-pressed={!!profile?.favourites.includes(r.id)} onClick={()=>favourite(r)}><Heart size={20}/></button>}</div>
   <div className="info"><div className="split"><h3>{r.title}</h3><b>{money(cost(r.picks))}</b></div>
   {r.hidden&&<small>HIDDEN FROM CUSTOMERS</small>}
   <p>{describe(r.picks.slice(1))}</p>
   {gone(r.picks).length>0&&<p className="why">Out of {describe(gone(r.picks))}.{!admin&&' Customise it to swap that out.'}</p>}
   {!admin&&<div className="split buy"><button className="outline" onClick={()=>build(r.picks)}>Customise</button><button className="red" disabled={gone(r.picks).length>0} onClick={()=>quickAdd(r)} aria-label={'Add '+r.title+' to cart'}><Plus size={16}/> Add</button></div>}
   {admin&&<div className="split manage"><button className="outline" disabled={busy} onClick={()=>editPizza(r)}>Edit</button><button disabled={busy} onClick={()=>hidePizza(r)}>{r.hidden?'Show':'Hide'}</button>{!r.house&&<button disabled={busy} onClick={()=>removePizza(r)}>Remove</button>}</div>}</div>
  </article>)}</div>
  </section>
  <section className="wrap craft">
   <figure className="tall"><img src={dough} width="900" height="1100" loading="lazy" alt="Floured hands holding a round of pizza dough"/></figure>
   <div><h2>Dough, flour,<br/><em>fire.</em></h2><p>Good pizza is mostly patience and heat. You choose what goes on top.</p>
   <button className="red" onClick={()=>admin?go('orders'):build()}>{admin?'View orders':'Start with the base'} <ArrowRight size={19}/></button></div>
   <figure className="tall low-set"><img src={flour} width="900" height="1100" loading="lazy" alt="Flour being thrown over dough on a kitchen counter"/></figure>
   <figure className="wide"><img src={oven} width="1700" height="1133" loading="lazy" alt="A margherita pizza in front of a wood fire"/></figure>
  </section>
 </>}
 {page==='build'&&<section className="builder">
  <div className="preview"><LivePizza picks={picks} step={step}/><h2>{title(picks)}</h2><p>{describe(picks)}</p></div>
  <div className="panel">
   <div className="stepper">{groups.map((g,i)=><button key={g} aria-current={i===step?'step':undefined} className={i<=step?'done':''} onClick={()=>setStep(i)}>{g}</button>)}</div>
   <small>STEP {step+1} OF 4</small><h2>{['Choose a base','Choose a sauce','Pick your cheese','Add vegetables'][step]}</h2>
   {items.map((item,i)=>item.group===groups[step]&&<button key={i} aria-pressed={picks.includes(i)} disabled={!counts[i]&&!picks.includes(i)} className={'choice '+(picks.includes(i)?'active':'')} onClick={()=>select(i)}>
    <Swatch id={i}/>{item.name}<span>{counts[i]?money(item.price):'Sold out'}</span>{picks.includes(i)&&<Check size={17}/>}</button>)}
   {cost(picks)!==sum(picks)&&<p>{money(cost(picks))} is for this pizza as listed. If you change it, each ingredient is priced on its own.</p>}
   {gone(picks).length>0&&<p>Sold out: {describe(gone(picks))}. Choose something else to continue.</p>}
   <div className="split actions"><button onClick={()=>step?setStep(step-1):go(cart[editing]?'summary':'menu')}><ArrowLeft size={16}/> Back</button>
   <button className="red" disabled={step===3&&gone(picks).length>0} onClick={()=>step===3?finishPizza():setStep(step+1)}>{step<3?'Next':cart[editing]?'Save pizza':'Add to cart'} · {money(cost(picks))}</button></div>
  </div>
 </section>}
 {page==='summary'&&!cart.length&&<Empty title="Your cart is empty"><p>Add a favourite or build your own.</p><div className="split start"><button className="red" onClick={showMenu}>See the menu</button><button className="outline" onClick={()=>build()}>Build your own</button></div></Empty>}
 {page==='summary'&&cart.length>0&&<><h2>Order summary</h2><section className="basket-page">
  <div>{cart.map((l,i)=><div key={l.picks.join()} className="panel line"><div className="thumb"><Pizza picks={l.picks} size={200}/></div>
   <div><h3 className="split">{title(l.picks)}<span>{money(cost(l.picks)*l.qty)}</span></h3><p>{describe(l.picks)}</p>
   <details><summary>Price details</summary>{l.picks.map(id=><p key={id} className="split">{items[id].name}<b>{money(items[id].price)}</b></p>)}
    {cost(l.picks)!==sum(l.picks)&&<p className="split">Kitchen price<b>{cost(l.picks)<sum(l.picks)?'−':'+'}{money(Math.abs(cost(l.picks)-sum(l.picks)))}</b></p>}</details>
   <div className="split tools"><div className="qty"><button aria-label={'One less '+title(l.picks)} onClick={()=>setQty(l,l.qty-1)}><Minus size={16}/></button><output aria-label="Quantity">{l.qty}</output><button aria-label={'One more '+title(l.picks)} disabled={cartSize(cart)>=MAX} onClick={()=>setQty(l,l.qty+1)}><Plus size={16}/></button></div>
    <button onClick={()=>build(l.picks,i)}>Edit</button><button onClick={()=>setQty(l,0)}>Remove</button></div></div></div>)}
   <button className="outline" onClick={showMenu}><Plus size={16}/> Add another pizza</button></div>
  <div className="panel pay"><p className="split">{cartSize(cart)} {cartSize(cart)===1?'pizza':'pizzas'}<b>{money(cartTotal)}</b></p><h3 className="split">Total <span>{money(cartTotal)}</span></h3>
   {profile?.addresses.length>0&&<fieldset><legend>Saved addresses</legend>{profile.addresses.map(a=><button type="button" key={a} aria-pressed={address===a} className={'chip '+(address===a?'active':'')} onClick={()=>setAddress(a)}>{a}</button>)}</fieldset>}
   <label>Delivery address<textarea maxLength="300" value={address} onChange={e=>setAddress(e.target.value)} placeholder="House, street, city and PIN"/></label>
   {profile&&profile.addresses.length<5&&address.trim().length>7&&!profile.addresses.includes(address.trim())&&<button disabled={busy} onClick={()=>saveProfile({addresses:[...profile.addresses,address.trim()]},'Address saved')}>Save this address</button>}
   {short.length>0&&<p>Not enough {describe(short)} in stock. Lower the quantity or edit your pizza.</p>}
   <button className="red" disabled={busy||short.length>0} onClick={pay}>{!session?'Sign in to order':demo?'Simulate success':'Pay via Razorpay (test)'}</button></div>
 </section></>}
 {page==='success'&&paidOrder&&<section className="success"><Paid/><h2>Payment successful</h2><p>Order #{paidOrder._id.slice(-6)} · {paidOrder.title} · {money(paidOrder.total)}. The kitchen has it.</p>
  <div className="panel order"><Tracking order={paidOrder} stages={stages}/></div>
  <div className="split start"><button className="red" onClick={()=>go('orders')}>View my orders</button><button className="outline" onClick={showMenu}>Back to menu</button></div></section>}
 {page==='profile'&&(profile?<><h2>Profile</h2><Profile profile={profile} email={session?.email} recipes={recipes} busy={busy} save={saveProfile} fail={setError} onOrders={()=>go('orders')} onOrder={orderNow} soldOut={r=>gone(r.picks).length>0} price={r=>money(cost(r.picks))} onMenu={showMenu}/></>:<Skeleton rows={2}/>)}
 {page==='overview'&&<><h2>Overview</h2>{overview?<Overview data={overview} stages={stages} api={api} open={id=>{go('orders');setFocus(id)}} go={go} day={day} pick={setDay}/>:<Skeleton/>}</>}
 {authTitle[page]&&<form key={page} className="panel signin" onSubmit={auth}>
  <h2>{authTitle[page]}</h2>
  {config.supabase?.google&&['login','register'].includes(page)&&<button type="button" className="outline" disabled={busy} onClick={googleLogin}>Continue with Google</button>}
  {link&&<p><a href={link} onClick={e=>{e.preventDefault();location.assign(link);location.reload()}}>Open demo email link</a></p>}
  {!['verify','reset'].includes(page)&&<label>Email<input name="email" type="email" defaultValue={registrationEmail} required/></label>}
  {!['forgot','verify'].includes(page)&&<Password/>}
  {['reset','register'].includes(page)&&<p>Use at least 8 characters including a number.</p>}
  {page==='admin'&&<><p>Demo login · admin@forno.test / FornoDemo123!</p><p>On the team and forgot your password? Ask the owner for a new login.</p></>}
  <button disabled={busy} className="red">{{login:'Sign in',admin:'Sign in',forgot:'Send reset link',register:'Register',verify:'Verify email',reset:'Save password'}[page]}</button>
  {page==='login'?<div className="split"><button type="button" onClick={()=>go('register')}>Register</button><button type="button" onClick={()=>go('forgot')}>Forgot password?</button></div>:<button type="button" onClick={()=>go('login')}>Customer sign in</button>}
  {page==='login'&&<p className="staff">Got a kitchen login by email? <button type="button" onClick={()=>go('admin')}>Kitchen sign in</button></p>}
 </form>}
 {page==='orders'&&<><h2>{focus?'Order #'+focus.slice(-6):admin?'Kitchen orders':'My orders'}</h2>
 {focus&&<div className="split start back"><button onClick={()=>go('overview')}><ArrowLeft size={16}/> Back to overview</button><button onClick={()=>setFocus(null)}>All orders</button></div>}
 {focus&&loaded&&!shown.length&&<p>This order is no longer available.</p>}
 {!preview&&alerts==='default'&&<section className="panel order alerts"><p>{admin?'Hear about new orders':'Hear when your pizza moves along'}, even while you’re on another tab.</p><button className="outline" onClick={allowAlerts}>Turn on notifications</button></section>}
 {!preview&&alerts==='denied'&&<p>Notifications are blocked. To allow them, use the icon beside the web address.</p>}
 {!loaded&&<Skeleton/>}
 {loaded&&!orders.length&&(admin?<Empty title="No orders yet"><p>New orders appear here the moment they are paid.</p></Empty>:<Empty title="No orders yet"><p>Your first pizza is a few taps away.</p><button className="red" onClick={showMenu}>See the menu</button></Empty>)}
 {loaded&&!focus&&orders.length>0&&<div className="filters" role="group" aria-label="Filter orders">{[['all','All'],['active',admin?'To do':'Active'],['past',admin?'Sent':'Past']].map(([id,name])=><button key={id} className={'chip '+(filter===id?'active':'')} aria-pressed={filter===id} onClick={()=>{setFilter(id);setLimit(10)}}>{name} · {id==='all'?orders.length:orders.filter(o=>active(o)===(id==='active')).length}</button>)}</div>}
 {loaded&&!focus&&orders.length>0&&!shown.length&&<p>{filter==='active'?'Nothing in progress right now.':'No finished orders yet.'}</p>}
 {loaded&&visible.map(o=><section className="panel order" key={o._id}>
  <small>#{o._id.slice(-6)} · {new Date(o.created).toLocaleString()}</small>
  <h3 className="split">{o.title||title(o.picks)}<span>{money(o.total)}</span></h3>
  {linesOf(o).map((l,i)=><div key={i} className="row"><div className="thumb"><Pizza picks={l.picks} size={140}/></div><div>{(o.lines?.length>1||l.qty>1)&&<strong>{l.qty} × {l.title||title(l.picks)}</strong>}<p>{describe(l.picks)}</p></div>
   {!admin&&<button onClick={()=>build(l.picks)}>Customise</button>}</div>)}
  {admin?<div className="row customer"><Customer order={o} api={api}>{name=><div>{name&&<strong>{name}</strong>}<p>{o.contact||o.owner}</p><p>{o.address}</p></div>}</Customer></div>:<p>{o.address}</p>}
  {admin?<Progress order={o} stages={stages}/>:<Tracking order={o} stages={stages}/>}
  {admin&&o.stage<2&&<button disabled={busy} className="red" onClick={()=>run(async()=>{await api('admin/status/'+o._id,{stage:o.stage+1});await reload.current()})}>Move to {stages[o.stage+1]}</button>}
  {!admin&&<div className="split start"><button className="outline" onClick={()=>orderAgain(o)}><RotateCcw size={16}/> Order again</button><button disabled={busy} onClick={()=>run(async()=>{const {downloadReceipt}=await import('./receipt');await downloadReceipt(o,items)})}><Download size={16}/> Receipt</button></div>}
 </section>)}
 {loaded&&visible.length<shown.length&&<button className="outline more" onClick={()=>setLimit(limit+10)}>Show older orders</button>}</>}
 {page==='stock'&&<><h2>Inventory</h2>
 <section className="panel order stock-head"><div><h3>{lowCount?lowCount+(lowCount===1?' ingredient is':' ingredients are')+' low':'Everything is well stocked'}</h3><p>Forno emails the kitchen when an ingredient drops below this number.</p></div>{stockForm('threshold',menu.threshold)}
  {lowCount>0&&<button className="red" disabled={busy} onClick={()=>restock(items.flatMap((_,i)=>counts[i]<menu.threshold?[i]:[]))}>Add 50 to each low one</button>}</section>
 {groups.map(g=><section key={g} className="panel order"><h3>{g}</h3>{items.map((x,i)=>x.group===g&&stockRow(x,i))}</section>)}</>}
 {page==='pizzas'&&<><h2>{draft.id?'Edit pizza':'Add a pizza'}</h2>
 <form className="builder maker" onSubmit={savePizza}>
  <div className="preview"><LivePizza picks={draft.picks} step={3}/><h3>{draftTitle}</h3><p>{describe(draft.picks)}</p></div>
  <div className="panel">
   {groups.map(g=><fieldset key={g}><legend>{g}</legend>{items.map((x,i)=>x.group===g&&<button type="button" key={i} aria-pressed={draft.picks.includes(i)} className={'chip '+(draft.picks.includes(i)?'active':'')} onClick={()=>pickDraft(i)}>{x.name}</button>)}</fieldset>)}
   <label>Name<input value={draftTitle} onChange={e=>setDraft({...draft,title:e.target.value})} required minLength="3" maxLength="40"/></label>
   <div className="split hint"><small>{draft.title===null?'Suggested from the ingredients':'Your own name'}</small>
   <button type="button" onClick={()=>setDraft({...draft,title:null,idea:draft.title===null?draft.idea+1:0})}>{draft.title===null?'Another idea':'Suggest a name'}</button></div>
   <label>Price (₹)<input type="number" inputMode="numeric" min="49" max="4999" step="1" required value={draftPrice} onChange={e=>setDraft({...draft,price:e.target.value})}/></label>
   <div className="split hint"><small>Ingredients add up to {money(sum(draft.picks))}</small>
   {draft.price!==null&&<button type="button" onClick={()=>setDraft({...draft,price:null})}>Use {money(sum(draft.picks))}</button>}</div>
   {draft.edited&&<button type="button" disabled={busy} onClick={resetPizza}>Reset to original</button>}
   <div className="split actions"><button type="button" onClick={showMenu}><ArrowLeft size={16}/> Back to menu</button><button className="red" disabled={busy}>{draft.id?'Save changes':'Add to menu'}</button></div>
  </div></form></>}
 {page==='team'&&<><h2>Kitchen team</h2>
 <form className="panel order" onSubmit={addMember}><h3>Add someone</h3>
  <p>Forno emails them their own password. They can manage orders and stock, add others, and get stock and order emails. {team?.owner&&'If someone forgets their password, remove them and add them again.'}</p>
  <label>Email<input name="email" type="email" required maxLength="254" placeholder="name@example.com"/></label>
  <button className="red" disabled={busy}>{busy?'Sending…':'Send login'}</button></form>
 {team&&<section className="panel order"><h3>Members</h3>{team.members.map(m=><div key={m.email} className="member">
  <span>{m.email}<small>{m.owner?'Owner':m.shared?'Public login from the README':'Added by '+m.by}</small></span>
  {m.you&&!m.shared&&<button disabled={busy} aria-expanded={changing} onClick={()=>setChanging(!changing)}>{changing?'Cancel':'Change password'}</button>}
  {!m.owner&&team.owner&&<button disabled={busy} onClick={()=>removeMember(m.email)}>Remove</button>}
  {m.you&&changing&&<form className="change" onSubmit={changePassword}>
   <Password label="Old password" name="old" autoComplete="current-password"/><Password label="New password" autoComplete="new-password"/><Password label="New password again" name="repeat" autoComplete="new-password"/>
   <p>Use at least 8 characters including a number.</p><button className="red" disabled={busy}>Save password</button></form>}</div>)}</section>}</>}
 </main>
 <footer className="wrap split"><span>Forno Pizza Kitchen · {preview?'Demo kitchen':config.local?'Local MongoDB':demo?'Local demo':'Test checkout'}</span>{!session&&<button onClick={()=>go('admin')}>Kitchen sign in</button>}</footer>
 </>
}
const root=createRoot(document.getElementById('root'))
api('config').then(settings=>{
 config=settings
 customer=customerAuth(settings.supabase)
 root.render(<App/>)
}).catch(()=>root.render(<Loading text="Forno could not load. Check your connection and refresh the page."/>))
