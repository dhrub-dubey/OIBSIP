// Cart and order helpers shared by the pages.
export const money=n=>'₹'+n.toLocaleString('en-IN')
export const sameRecipe=(a,b)=>a.length===b.length&&a.every(id=>b.includes(id))
export const linesOf=o=>o.lines||[{picks:o.picks,qty:1,title:o.title,price:o.total}]
export const paidAt=o=>o.times?.[0]??o.created
// An order stays active until an hour after it leaves the kitchen.
export const isActive=o=>o.stage<2||Date.now()-(o.times?.[2]??0)<3600000
export const cartSize=cart=>cart.reduce((n,l)=>n+l.qty,0)
export const cartKey=cart=>cart.map(l=>[...l.picks].sort((a,b)=>a-b).join()+'x'+l.qty).sort().join('|')
export const MAX=20
export const addLine=(cart,picks,qty=1)=>{
  const room=Math.min(qty,MAX-cartSize(cart))
  if(room<1)return cart
  return cart.some(l=>sameRecipe(l.picks,picks))?cart.map(l=>sameRecipe(l.picks,picks)?{...l,qty:l.qty+room}:l):[...cart,{picks,qty:room}]
}
export function savedCart(){
  try{
    const rows=JSON.parse(localStorage.getItem('forno-cart'))
    return rows.filter(l=>Array.isArray(l.picks)&&l.picks.length>2&&l.picks.every(id=>Number.isInteger(id)&&id>=0&&id<22)&&Number.isInteger(l.qty)&&l.qty>0&&l.qty<=MAX).slice(0,MAX)
  }catch{return []}
}
export const keepCart=cart=>{try{localStorage.setItem('forno-cart',JSON.stringify(cart))}catch{}}
