const {items,quote,find}=require('./menu.cjs')
function validate(ok,message='Choose a valid recipe'){
  if(!ok)throw Object.assign(Error(message),{http:400})
}
function priceCart(body,menu){
  const rows=body.lines===undefined?[{picks:body.picks,qty:1}]:body.lines
  validate(Array.isArray(rows)&&rows.length>0&&rows.length<=20,'Choose 1–20 pizzas')
  let quantity=0,total=0
  const lines=rows.map(row=>{
    const {picks,qty}=row||{}
    validate(Number.isInteger(qty)&&qty>0&&(quantity+=qty)<=20,'Choose 1–20 pizzas')
    validate(Array.isArray(picks)&&picks.every(Number.isInteger))
    let price
    try{price=quote(picks)}catch{validate(false)}
    const pizza=find(menu,picks)
    price=pizza?.price??price
    total+=price*qty
    return {picks,qty,price,title:pizza?.title||'Custom pizza'}
  })
  return {lines,total,title:quantity===1?lines[0].title:quantity+' pizzas',picks:lines[0].picks}
}
function demand(order){
  const counts=items.map(()=>0)
  for(const {picks,qty} of order.lines||[{picks:order.picks,qty:1}])
    for(const id of picks)counts[id]+=qty
  return counts
}
function cartKey(order){
  const quantities=new Map()
  for(const {picks,qty} of order.lines||[{picks:order.picks,qty:1}]){
    const key=[...picks].sort((a,b)=>a-b).join(',')
    quantities.set(key,(quantities.get(key)||0)+qty)
  }
  return JSON.stringify([...quantities].sort())
}
module.exports={priceCart,demand,cartKey}
