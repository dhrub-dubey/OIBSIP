// Kitchen figures, worked out from paid orders. Days follow Indian time wherever the server runs.
const DAY=86400000
const dayOf=time=>Math.floor((time+19800000)/DAY)
const paidAt=order=>order.times?.[0]??order.created
function overview(orders,stock,nameOf,now=Date.now()){
  const today=dayOf(now)
  const days=Array.from({length:7},(_,i)=>({date:(today-6+i)*DAY,orders:0,revenue:0}))
  const sold=new Map()
  let dispatched=0,preparing=0
  for(const order of orders){
    if(order.stage<2)preparing++
    else if(dayOf(order.times?.[2]??paidAt(order))===today)dispatched++
    const day=days[dayOf(paidAt(order))-today+6]
    if(!day)continue
    day.orders++
    day.revenue+=order.total
    for(const {title,qty,picks} of order.lines||[{title:nameOf(order),qty:1,picks:order.picks}]){
      const row=sold.get(title)||{title,picks,qty:0}
      row.qty+=qty
      sold.set(title,row)
    }
  }
  return {today:days[6],preparing,dispatched,days,
    low:stock.counts.filter(n=>n<stock.threshold).length,
    popular:[...sold.values()].sort((a,b)=>b.qty-a.qty||a.title.localeCompare(b.title)).slice(0,5),
    recent:[...orders].sort((a,b)=>paidAt(b)-paidAt(a)).slice(0,5)
      .map(o=>({_id:o._id,title:nameOf(o),total:o.total,stage:o.stage,at:paidAt(o)}))}
}
module.exports=overview
