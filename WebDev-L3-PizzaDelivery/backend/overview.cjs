// Kitchen figures, worked out from paid orders. Days follow Indian time wherever the server runs.
const DAY=86400000,INDIA=19800000
const dayOf=time=>Math.floor((time+INDIA)/DAY)
const paidAt=order=>order.times?.[0]??order.created
const newest=(orders,count,nameOf)=>[...orders].sort((a,b)=>paidAt(b)-paidAt(a)).slice(0,count)
  .map(o=>({_id:o._id,owner:o.owner,title:nameOf(o),total:o.total,stage:o.stage,at:paidAt(o)}))
// Shows today and the week, or one chosen day of that week.
function overview(orders,stock,nameOf,now=Date.now(),chosen){
  const today=dayOf(now)
  const days=Array.from({length:7},(_,i)=>({date:(today-6+i)*DAY,orders:0,revenue:0}))
  const picked=days.find(d=>d.date===chosen)
  const focus=picked||days[6]
  const sold=new Map()
  let dispatched=0,preparing=0
  for(const order of orders){
    const day=days[dayOf(paidAt(order))-today+6]
    if(order.stage<2){if(!picked||day===picked)preparing++}
    else if(dayOf(order.times?.[2]??paidAt(order))*DAY===focus.date)dispatched++
    if(!day)continue
    day.orders++
    day.revenue+=order.total
    if(picked&&day!==picked)continue
    for(const {title,qty,picks} of order.lines||[{title:nameOf(order),qty:1,picks:order.picks}]){
      const row=sold.get(title)||{title,picks,qty:0}
      row.qty+=qty
      sold.set(title,row)
    }
  }
  const listed=picked?orders.filter(o=>dayOf(paidAt(o))*DAY===picked.date):orders
  return {day:picked?.date??null,totals:focus,preparing,dispatched,days,
    low:stock.counts.filter(n=>n<stock.threshold).length,
    popular:[...sold.values()].sort((a,b)=>b.qty-a.qty||a.title.localeCompare(b.title)).slice(0,5),
    recent:newest(listed,picked?50:5,nameOf)}
}
// Start and end of a period in Indian time.
function range(period,now){
  const d=new Date(now+INDIA),y=d.getUTCFullYear(),m=d.getUTCMonth()
  const from=(year,month,day=1)=>Date.UTC(year,month,day)-INDIA
  // Three months before 31 May is the last day of February.
  const day=Math.min(d.getUTCDate(),new Date(Date.UTC(y,m-2,0)).getUTCDate())
  const spans={'this-month':[from(y,m),Infinity],'last-month':[from(y,m-1),from(y,m)],'3-months':[from(y,m-3,day),Infinity],
    'this-year':[from(y,0),Infinity],'last-year':[from(y-1,0),from(y,0)]}
  return Object.hasOwn(spans,period)&&spans[period]
}
function history(orders,nameOf,period,limit,now=Date.now()){
  const span=range(period,now)
  if(!span)throw Object.assign(Error('Choose a period from the list'),{http:400})
  const found=orders.filter(o=>paidAt(o)>=span[0]&&paidAt(o)<span[1])
  return {count:found.length,revenue:found.reduce((n,o)=>n+o.total,0),orders:newest(found,limit,nameOf)}
}
module.exports=Object.assign(overview,{history})
