import React,{useState} from 'react'
import Pizza from './Pizza'
import {money} from './shop'
const day=(t,o)=>new Date(t).toLocaleDateString('en-IN',{timeZone:'UTC',...o})
function Sales({days}){
  const [on,setOn]=useState(null)
  const top=Math.max(...days.map(d=>d.revenue),1)
  // A round number above the best day, so the grid lines read easily.
  const unit=10**Math.floor(Math.log10(top)),max=[1,2,2.5,5,10].map(n=>n*unit).find(n=>n>=top)
  return <figure className="sales"><figcaption><h3>Sales, last 7 days</h3>
   <p aria-live="polite">{on===null?money(days.reduce((n,d)=>n+d.revenue,0))+' in total':day(days[on].date,{weekday:'long',day:'numeric',month:'short'})+' · '+money(days[on].revenue)+' · '+days[on].orders+(days[on].orders===1?' order':' orders')}</p></figcaption>
   <div className="plot">{[1,.5,0].map(n=><span key={n} className="gridline" style={{bottom:n*100+'%'}}><small>{money(Math.round(max*n))}</small></span>)}
    <div className="bars">{days.map((d,i)=><button key={d.date} type="button" className={on===i?'on':''} onPointerEnter={()=>setOn(i)} onPointerLeave={()=>setOn(null)} onFocus={()=>setOn(i)} onBlur={()=>setOn(null)}
      aria-label={day(d.date,{day:'numeric',month:'long'})+', '+money(d.revenue)+', '+d.orders+' orders'}><i style={{height:d.revenue/max*100+'%'}}/></button>)}</div></div>
   <div className="days">{days.map((d,i)=><span key={d.date}>{i===6?'Today':day(d.date,{weekday:'short'})}</span>)}</div>
   <details><summary>View as a table</summary><table><thead><tr><th>Day</th><th>Orders</th><th>Sales</th></tr></thead><tbody>{days.map(d=><tr key={d.date}><td>{day(d.date,{day:'numeric',month:'short'})}</td><td>{d.orders}</td><td>{money(d.revenue)}</td></tr>)}</tbody></table></details></figure>
}
export default function Overview({data,stages,go}){
  const {today,preparing,dispatched,low,days,popular,recent}=data
  const tile=(label,value,page,warn)=><button type="button" className={'tile'+(warn?' warn':'')} onClick={()=>go(page)}><span>{label}</span><strong>{value}</strong></button>
  return <><div className="tiles">
   {tile('Orders today',today.orders,'orders')}{tile('Sales today',money(today.revenue),'orders')}{tile('Being prepared',preparing,'orders')}
   {tile('Dispatched today',dispatched,'orders')}{tile('Low on stock',low,'stock',low>0)}</div>
  <div className="board"><section className="panel"><Sales days={days}/></section>
  <section className="panel"><h3>Most ordered this week</h3>{!popular.length&&<p>No orders this week yet.</p>}
   <ol className="popular">{popular.map(p=><li key={p.title}><Pizza picks={p.picks} size={120}/><div><span>{p.title}<b>{p.qty}</b></span><i style={{width:p.qty/popular[0].qty*100+'%'}}/></div></li>)}</ol></section>
  <section className="panel recent"><h3>Latest orders</h3>{!recent.length&&<p>No orders yet.</p>}
   {recent.map(o=><div key={o._id} className="member"><span>{o.title}<small>#{o._id.slice(-6)} · {new Date(o.at).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</small></span><em>{stages[o.stage]}</em><b>{money(o.total)}</b></div>)}</section></div></>
}
