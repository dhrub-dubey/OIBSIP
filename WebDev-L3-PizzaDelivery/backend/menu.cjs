const groups = {
  Base: ['Classic hand-tossed','Thin & crispy','Whole wheat','Pan crust','Cheese burst'],
  Sauce: ['San Marzano','Basil pesto','Garlic cream','Smoky BBQ','Arrabbiata'],
  Cheese: ['Mozzarella','Cheddar','Parmesan','Vegan cheese'],
  Vegetables: ['Cherry tomato','Mushroom','Black olive','Red onion','Bell pepper','Sweet corn','Jalapeño','Basil']
}
const items = Object.entries(groups).flatMap(([group,names],i) =>
  names.map((name,j)=>({name,group,price:[[179,189,199,219,249],[0,30,25,20,15],[40,50,60,75],[25,35,30,20,25,20,25,20]][i][j]})))
const recipes = [
  ['Margherita',0,0,0,[0,7]],
  ['Garden Verde',1,1,0,[1,4,7]],
  ['Spicy Napoli',0,4,1,[2,3,6]],
  ['Truffle Grove',3,2,2,[1,3,7]],
  ['Smoky Harvest',2,3,1,[3,4,5]],
  ['Olive Riviera',1,0,0,[0,2,3,7]]
].map(([title,b,s,c,v],i)=>({id:'house-'+(i+1),title,picks:[b,5+s,10+c,...v.map(x=>14+x)]}))
const stages=['Order Received','In Kitchen','Sent to Delivery']
function quote(picks){
  if(!Array.isArray(picks)||picks.length<3||picks.length>11||new Set(picks).size!==picks.length||
    picks.some((id,i)=>!Number.isInteger(id)||items[id]?.group!==Object.keys(groups)[Math.min(i,3)]))
    throw Error('Invalid recipe')
  return picks.reduce((sum,id)=>sum+items[id].price,0)
}
// The order in which vegetables were chosen does not matter.
const same=(a,b)=>a.length===b.length&&a.every(id=>b.includes(id))
const find=(list,picks)=>list.find(r=>same(r.picks,picks))
module.exports={items,recipes,stages,quote,find}
