const {items,recipes,quote}=require('./menu.cjs')
const {token}=require('./services.cjs')
const connect=require('./store.cjs')

// Every sign-in starts a separate, disposable kitchen. No customer data is copied.
module.exports=function previews(){
  const sessions=new Map()
  const expire=()=>{
    for(const [key,s] of sessions)if(s.until<=Date.now())sessions.delete(key)
  }
  async function open(){
    expire()
    if(sessions.size>=256)throw Object.assign(Error('Demo busy. Try again later.'),{http:503})
    const db=await connect(true)
    const now=Date.now()
    await db(async t=>{
      const counts=items.map(()=>50)
      for(const [i,pizza] of recipes.slice(0,3).entries()){
        for(const id of pizza.picks)counts[id]--
        await t.put('orders',{_id:'sample'+(100001+i),state:'paid',stage:i,created:now-i*300000,
          owner:'guest'+(i+1)+'@example.test',address:'Sample address '+(i+1),
          title:pizza.title,picks:pizza.picks,total:quote(pizza.picks),
          times:Array.from({length:i+1},(_,s)=>now-i*300000+s*120000)})
      }
      // A made-up week of finished orders gives the overview something to show.
      for(const [day,sales] of [[0,3],[4,0,1],[0,2],[1,0,5,2],[0,4,0],[2,0,1,3]].entries())
        for(const [n,i] of sales.entries()){
          const at=now-(6-day)*86400000-n*1800000,pizza=recipes[i]
          await t.put('orders',{_id:'past'+day+'0'+(1001+n),state:'paid',stage:2,created:at,times:[at,at+240000,at+1200000],
            owner:'guest'+(n+4)+'@example.test',address:'Sample address '+(n+4),
            title:pizza.title,picks:pizza.picks,total:quote(pizza.picks)})
        }
      await t.put('stock',{_id:'menu',counts,threshold:20,alerted:[]})
    })
    const key='preview-'+token()
    sessions.set(key,{db,until:now+3600000})
    return key
  }
  function get(key){
    const session=sessions.get(key)
    if(session?.until>Date.now())return session.db
  }
  return {open,get,expire,close:key=>sessions.delete(key)}
}
