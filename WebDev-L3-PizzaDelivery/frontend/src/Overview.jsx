import React,{useEffect,useState} from 'react'
import {ChevronRight} from 'lucide-react'
import Customer from './Customer'
import Pizza from './Pizza'
import {money} from './shop'
const day=(t,o)=>new Date(t).toLocaleDateString('en-IN',{timeZone:'UTC',...o})
function Sales({days,chosen,pick}){
  const [over,setOn]=useState(null)
  const at=days.findIndex(d=>d.date===chosen),on=over??(at<0?null:at)
  const top=Math.max(...days.map(d=>d.revenue),1)
  // A round number above the best day, so the grid lines read easily.
  const unit=10**Math.floor(Math.log10(top)),max=[1,2,3,4,5,10].map(n=>n*unit).find(n=>n>=top)
  return <figure className="sales"><figcaption><h3>Sales, last 7 days</h3>
   <p aria-live="polite">{on===null?money(days.reduce((n,d)=>n+d.revenue,0))+' in total':day(days[on].date,{weekday:'long',day:'numeric',month:'short'})+' · '+money(days[on].revenue)+' · '+days[on].orders+(days[on].orders===1?' order':' orders')}</p></figcaption>
   <div className="plot">{[1,.5,0].map(n=><span key={n} className="gridline" style={{bottom:n*100+'%'}}><small>{money(Math.round(max*n))}</small></span>)}
    <div className="bars">{days.map((d,i)=><button key={d.date} type="button" className={(on===i?'on ':'')+(at===i?'chosen':'')} aria-pressed={at===i} onClick={()=>pick(at===i?null:d.date)} onPointerEnter={()=>setOn(i)} onPointerLeave={()=>setOn(null)} onFocus={()=>setOn(i)} onBlur={()=>setOn(null)}
      aria-label={day(d.date,{day:'numeric',month:'long'})+', '+money(d.revenue)+', '+d.orders+' orders'}><i style={{height:d.revenue/max*100+'%'}}/></button>)}</div></div>
   <div className="days">{days.map((d,i)=><span key={d.date} className={at===i?'chosen':''}>{i===6?'Today':day(d.date,{weekday:'short'})}</span>)}</div>
   <p className="tip">Select a day to see its orders.</p>
   <details><summary>View as a table</summary><table><thead><tr><th>Day</th><th>Orders</th><th>Sales</th></tr></thead><tbody>{days.map(d=><tr key={d.date}><td>{day(d.date,{day:'numeric',month:'short'})}</td><td>{d.orders}</td><td>{money(d.revenue)}</td></tr>)}</tbody></table></details></figure>
}
const periods=[['','Latest'],['this-month','This month'],['last-month','Last month'],['3-months','Last 3 months'],['this-year','This year'],['last-year','Last year']]
function Orders({data,past,stages,api,open}){
  const [period,setPeriod]=useState(''),[limit,setLimit]=useState(20),[found,setFound]=useState(null),[error,setError]=useState('')
  const older=!past&&period
  useEffect(()=>{
    if(!older)return
    let active=true
    api('admin/history?period='+period+'&limit='+limit).then(r=>{if(active){setFound({...r,period});setError('')}}).catch(e=>{if(active)setError(e.message)})
    return ()=>{active=false}
  },[older,limit,data])
  const ready=!older||found?.period===period,rows=older?(ready?found.orders:[]):data.recent
  const count=older?found?.count:data.totals.orders
  return <section className="panel recent"><div className="split"><h3>{past?'Orders that day':'Orders'}</h3>
    {!past&&<select aria-label="Which orders to show" value={period} onChange={e=>{setPeriod(e.target.value);setLimit(20)}}>{periods.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>}</div>
   {error&&<p role="alert">{error}</p>}
   {older&&<p role="status">{ready?count+(count===1?' order':' orders')+' · '+money(found.revenue):error?'':'Loading…'}</p>}
   {ready&&!older&&!rows.length&&<p>{past?'No orders that day.':'No orders yet.'}</p>}
   {rows.map(o=><button key={o._id} type="button" className="ticket" aria-label={'Open order '+o._id.slice(-6)+', '+o.title} onClick={()=>open(o._id)}><Customer order={o} api={api} size={40}/>
    <span>{o.title}<small>#{o._id.slice(-6)} · {new Date(o.at).toLocaleString('en-IN',{day:'numeric',month:'short',...(older&&{year:'numeric'}),hour:'numeric',minute:'2-digit'})}</small></span><em>{stages[o.stage]}</em><b>{money(o.total)}</b><ChevronRight size={18}/></button>)}
   {(past||older)&&count>rows.length&&rows.length>0&&(past||limit>=500?<p>Showing the latest {rows.length} of {count}.</p>:<button className="outline more" onClick={()=>setLimit(limit+20)}>Show more</button>)}</section>
}
export default function Overview({data,stages,api,open,go,day:chosen,pick}){
  const {totals,preparing,dispatched,low,days,popular}=data
  const tile=(label,value,page,warn)=><button type="button" className={'tile'+(warn?' warn':'')} onClick={()=>go(page)}><span>{label}</span><strong>{value}</strong></button>
  // The heading follows the figures shown, not the click, while a new day loads.
  const past=data.day!==null,name=past?day(data.day,{weekday:'long',day:'numeric',month:'long'}):'Today'
  return <><div className="split period"><h3 aria-live="polite">{name}</h3>{chosen!==null&&<button className="outline" onClick={()=>pick(null)}>Back to today</button>}</div>
  <div className="tiles">
   {tile('Orders',totals.orders,'orders')}{tile('Sales',money(totals.revenue),'orders')}{tile(past?'Still being prepared':'Being prepared',preparing,'orders')}
   {tile('Dispatched',dispatched,'orders')}{tile('Low on stock now',low,'stock',low>0)}</div>
  <div className="board"><section className="panel"><Sales days={days} chosen={chosen} pick={pick}/></section>
  <section className="panel"><h3>{past?'Most ordered that day':'Most ordered this week'}</h3>{!popular.length&&<p>{past?'No orders that day.':'No orders this week yet.'}</p>}
   <ol className="popular">{popular.map(p=><li key={p.title}><Pizza picks={p.picks} size={120}/><div><span>{p.title}<b>{p.qty}</b></span><i style={{width:p.qty/popular[0].qty*100+'%'}}/></div></li>)}</ol></section>
  <Orders data={data} past={past} stages={stages} api={api} open={open}/></div></>
}
