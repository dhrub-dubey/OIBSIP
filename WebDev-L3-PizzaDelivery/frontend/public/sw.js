// Phones only allow notifications from a service worker. This one opens Forno when a notification is tapped.
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil((async()=>{
    const [open]=await self.clients.matchAll({type:'window',includeUncontrolled:true})
    if(!open)return self.clients.openWindow('/')
    open.postMessage('orders')
    return open.focus()
  })())
})
