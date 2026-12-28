// Suggests menu names the way pizza chains do: lead with the flavour people will taste.
const has=(ids,...all)=>all.every(id=>ids.includes(id))
const [tomato,mushroom,olive,onion,pepper,corn,jalapeno,basil]=[14,15,16,17,18,19,20,21]
const veg={[tomato]:'Tomato',[mushroom]:'Mushroom',[olive]:'Olive',[onion]:'Onion',[pepper]:'Pepper',[corn]:'Corn',[jalapeno]:'Jalapeño',[basil]:'Basil'}
export function suggestNames(picks,taken=[]){
  const [base,sauce,cheese,...toppings]=picks
  const mood={5:'Classic',6:'Pesto',7:'Garlic',8:'BBQ',9:'Fiery'}[sauce]
  const crust={1:'Thin Crust',2:'Wheat Crust',3:'Pan',4:'Cheese Burst'}[base]
  const rich={11:'Cheddar',12:'Parmesan',13:'Vegan'}[cheese]
  const n=toppings.length,names=[]
  const add=(...list)=>names.push(...list)
  // Well-known combinations come first.
  if(n===8)add('The Works','Veggie Overload')
  if(n>=5)add('Veggie Supreme',mood+' Veggie Supreme','Garden Feast')
  if(n&&n<5){
    if(has(toppings,jalapeno,corn))add('Mexican Fiesta','Spicy Corn Fiesta')
    if(has(toppings,tomato,basil)&&n===2)add(sauce===5?'Double Tomato Margherita':mood+' Margherita')
    if(has(toppings,olive,tomato))add('Mediterranean','Greek Garden')
    if(has(toppings,onion,pepper))add('Farm Fresh','Farmhouse Special')
    if(has(toppings,mushroom,olive))add('Mushroom Olive Delight')
    if(has(toppings,mushroom,onion)&&sauce===8)add('Smokehouse Mushroom')
    if(has(toppings,jalapeno)&&sauce===9)add('Double Heat','Red Hot Jalapeño')
    if(has(toppings,jalapeno))add('Jalapeño Kick')
    if(has(toppings,corn))add(sauce===8?'BBQ Sweet Corn':'Golden Corn')
    if(has(toppings,mushroom))add(sauce===7?'Garlic Mushroom Melt':'Mushroom Melt')
  }
  if(!n)add(base===4?'Cheese Overload':mood+' Cheese',(rich||'Double')+' Cheese Melt')
  // Then names made from the main toppings, sauce, cheese and base.
  const main=[jalapeno,mushroom,corn,olive,pepper,onion,tomato,basil].filter(id=>toppings.includes(id)).slice(0,2).map(id=>veg[id])
  if(n)add(mood+' '+main.join(' & '),main.join(' & ')+' '+(crust||'Special'),mood+' '+main[0]+' Delight')
  if(rich)add(rich+' '+(main[0]||'Cheese')+' Melt')
  if(crust&&!/Cheese/.test(names[0]))add(names[0]+' '+crust)
  add(mood+' Garden Special',"Chef's "+mood+' Special')
  const used=taken.map(t=>t.toLowerCase())
  return [...new Set(names)].filter(x=>x.length<=40&&!used.includes(x.toLowerCase()))
}
