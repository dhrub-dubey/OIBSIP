// Runs even when Forno's tab is asleep or closed, so notifications still arrive.
const windows=()=>self.clients.matchAll({type:'window',includeUncontrolled:true})
// One browser can hold a customer tab and a kitchen tab. A sleeping tab does not answer.
const roleOf=client=>new Promise(resolve=>{
  const {port1,port2}=new MessageChannel()
  port1.onmessage=e=>resolve(e.data)
  setTimeout(resolve,400)
  client.postMessage('role',[port2])
})
self.addEventListener('install',()=>self.skipWaiting())
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('push',event=>event.waitUntil((async()=>{
  const {role,title,body,tag}=event.data.json()
  // A customer already looking at the page sees the message there instead.
  // The kitchen always gets one, because its screen is often open with nobody watching.
  const looking=(await windows()).find(c=>c.focused&&c.visibilityState==='visible')
  if(role!=='admin'&&looking&&await roleOf(looking)===role)return
  await self.registration.showNotification(title,{body,tag,renotify:true,requireInteraction:role==='admin',data:{role}})
})()))
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  const role=event.notification.data?.role
  event.waitUntil((async()=>{
    const open=await windows()
    const roles=await Promise.all(open.map(roleOf))
    const target=open[roles.indexOf(role)]||(open.length===1&&!roles[0]?open[0]:null)
    if(!target)return self.clients.openWindow(role==='admin'?'/#kitchen':'/#orders')
    target.postMessage('orders')
    return target.focus()
  })())
})
