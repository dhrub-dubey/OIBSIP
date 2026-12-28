import React,{useEffect,useRef} from 'react'

// Original ingredient artwork, drawn on a 600-unit square centred at 0,0.
// Seeded randomness keeps every pizza identical between steps and pages.
const rng=seed=>()=>(seed=seed*16807%2147483647)/2147483647
const oval=(ctx,x,y,w,h,fill,a=0)=>{
  ctx.beginPath();ctx.ellipse(x,y,w,h,a,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()
}
function scatter(ctx,random,r,n,draw){
  for(let i=0;i<n;i++){
    const a=random()*Math.PI*2,d=Math.sqrt(random())*r
    ctx.save();ctx.translate(Math.cos(a)*d,Math.sin(a)*d);ctx.rotate(a);draw(i);ctx.restore()
  }
}
const crusts=[
  ['#b5591d','#efa440','#ffc16c','#d77726','#783115'],
  ['#b5591d','#f0b45c','#ffd089','#c96a24','#6b2a12'],
  ['#7d4318','#b87736','#cf9350','#96561f','#4d260f'],
  ['#a84c12','#e08a26','#f3a63e','#b85a16','#5f220b'],
  ['#b5591d','#ffc45e','#ffdf8f','#e89a35','#8a3c17']
]
const outer=[284,268,284,288,288],inner=[249,250,249,240,236]
export function crust(ctx,base){
  const random=rng(713),R=outer[base]
  const fill=ctx.createRadialGradient(0,0,R*.79,0,0,R)
  crusts[base].forEach((c,i)=>fill.addColorStop(i/4,c))
  oval(ctx,0,0,R,R,fill)
  scatter(ctx,random,R-6,6000,()=>oval(ctx,0,0,random()*5+1,random()*3+1,random()<.6?'#7c250e35':'#ffdf8b50'))
  scatter(ctx,random,R-7,base===1?620:380,()=>oval(ctx,0,0,random()*8,random()*6,'#6724079c'))
  // Pale raw dough inside the baked rim.
  const dough=ctx.createRadialGradient(0,0,inner[base]*.72,0,0,inner[base]+9)
  const [light,dark]=base===2?['#c59a66','#b87736']:['#efd3a0','#e3a552']
  dough.addColorStop(0,light);dough.addColorStop(.75,light);dough.addColorStop(1,dark+'00')
  oval(ctx,0,0,inner[base]+9,inner[base]+9,dough)
  scatter(ctx,random,inner[base]-8,420,()=>oval(ctx,0,0,random()*9+1,random()*6+1,random()<.5?'#fff3d64d':'#b9793a30'))
  if(base===4)for(let i=0;i<30;i++){
    const a=i/30*Math.PI*2
    oval(ctx,Math.cos(a)*257,Math.sin(a)*257,20+random()*7,9+random()*5,'#ffe08ad9',a+Math.PI/2)
  }
}
export function sauce(ctx,id,base=0){
  const random=rng(91),r=inner[base]
  oval(ctx,0,0,r,r,['#b82d10','#507123','#f0c991','#84321a','#cc3010'][id-5])
  scatter(ctx,random,r-15,1200,()=>oval(ctx,0,0,random()*15,random()*16,'#ffffff14'))
}
export function cheese(ctx,id,base=0){
  const random=rng(407)
  ctx.save();ctx.scale(inner[base]/249,inner[base]/249)
  scatter(ctx,random,214,330,()=>oval(ctx,0,0,12+random()*19,10+random()*20,['#ffe195','#ffb435','#ffdf96','#f4cc86'][id-10]))
  scatter(ctx,random,205,900,()=>oval(ctx,0,0,random()*8,random()*5,['#fff6cd66','#c452123b','#cf590d54'][Math.floor(random()*3)]))
  scatter(ctx,random,205,30,()=>oval(ctx,0,0,20+random()*12,12+random()*15,'#fff3c3bb'))
  ctx.restore()
}
export function topping(ctx,id){
  ctx.shadowColor='#63290875';ctx.shadowBlur=6;ctx.shadowOffsetY=4
  if(id===14){
    oval(ctx,0,0,30,29,'#c52b0d');ctx.shadowBlur=0;ctx.shadowOffsetY=0
    oval(ctx,0,0,26,25,'#ff5530')
    for(let i=0;i<5;i++){ctx.rotate(1.257);oval(ctx,0,14,9,7,'#d72e12');oval(ctx,2,14,2,4,'#ffd885')}
  }else if(id===15){
    oval(ctx,0,0,32,18,'#936041');oval(ctx,0,-5,32,16,'#dec49a');ctx.fillStyle='#c0966c';ctx.fillRect(-8,2,16,24)
  }else if(id===19){
    for(let i=0;i<5;i++){ctx.rotate(1.25);oval(ctx,0,14,6,9,'#ffbc00')}
  }else if(id===21){
    ctx.beginPath();ctx.moveTo(-38,0);ctx.bezierCurveTo(-8,-32,21,-24,37,0);ctx.bezierCurveTo(10,28,-21,20,-38,0)
    ctx.fillStyle='#287439';ctx.fill();ctx.shadowColor='transparent'
    ctx.fillStyle='#459233';ctx.fillRect(-33,-1,65,2)
    ctx.strokeStyle='#45923399';ctx.lineWidth=1.5
    for(const x of [-16,-2,12])for(const y of [-11,11]){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+9,y);ctx.stroke()}
  }else{
    ctx.beginPath();ctx.ellipse(0,0,id===17?32:15,id===17?23:13,0,0,id===18?4:6.29)
    ctx.lineWidth=id===17?5:10;ctx.strokeStyle={16:'#35241c',17:'#a94872',18:'#4a8b2b',20:'#778b1d'}[id];ctx.stroke()
  }
}
export function spots(id){
  const random=rng(125+id*79),n=id===21?8:12
  return Array.from({length:n},(_,k)=>{
    const angle=k*2.39996+id*1.4,r=Math.sqrt((k+.6)/n)*205
    return {x:r*Math.cos(angle),y:r*Math.sin(angle),turn:random()*6.28}
  })
}
const toppings=(ctx,id)=>spots(id).forEach(({x,y,turn})=>{
  ctx.save();ctx.translate(x,y);ctx.rotate(turn);topping(ctx,id);ctx.restore()
})

// size is the pixel resolution. view is how many artwork units fit across it.
export function Layer({draw,id,size=600,view=600,...props}){
  const ref=useRef()
  useEffect(()=>{
    const ctx=ref.current.getContext('2d')
    ctx.setTransform(1,0,0,1,0,0)
    ctx.clearRect(0,0,size,size)
    ctx.setTransform(size/view,0,0,size/view,size/2,size/2)
    ctx.save();draw(ctx);ctx.restore()
  },[id])
  return <canvas ref={ref} width={size} height={size} aria-hidden="true" {...props}/>
}
export const Sprite=({id,size=120,...props})=><Layer id={id} size={size} view={88} draw={ctx=>topping(ctx,id)} {...props}/>
export function Swatch({id}){
  if(id>13)return <Sprite id={id} size={72} className="swatch veg"/>
  const draw=ctx=>id<5?crust(ctx,id):id<10?sauce(ctx,id):cheese(ctx,id)
  return <Layer id={id} size={72} view={580} draw={draw} className="swatch"/>
}
// Finished pizza on a single canvas.
export default function Pizza({picks,size=600}){
  const [base,s,c,...veg]=picks
  return <Layer id={picks.join()} size={size} role="img" aria-hidden={undefined} aria-label="Pizza preview" className="pizza"
    draw={ctx=>{crust(ctx,base);sauce(ctx,s,base);cheese(ctx,c,base);veg.forEach(id=>toppings(ctx,id))}}/>
}
// Builder preview. Layers above the current step wait off the pizza, then drop on.
export function LivePizza({picks,step}){
  const [base,s,c,...veg]=picks
  const frame=useRef()
  const tilt=e=>{
    if(e.pointerType!=='mouse')return
    const box=frame.current.getBoundingClientRect()
    frame.current.style.setProperty('--rx',((e.clientY-box.top)/box.height-.5)*-14+'deg')
    frame.current.style.setProperty('--ry',((e.clientX-box.left)/box.width-.5)*14+'deg')
  }
  const rest=()=>['--rx','--ry'].forEach(name=>frame.current.style.removeProperty(name))
  const on=level=>'layer'+(step>=level?'':' waiting')
  return <div className="live" ref={frame} role="img" aria-label="Your pizza so far" onPointerMove={tilt} onPointerLeave={rest}>
    <div className="turn">
      <Layer key={'b'+base} id={base} draw={ctx=>crust(ctx,base)} className="layer pop"/>
      <div className={on(1)}><Layer key={'s'+s+base} id={s} draw={ctx=>sauce(ctx,s,base)} className="layer spread"/></div>
      <div className={on(2)}><Layer key={'c'+c+base} id={c} draw={ctx=>cheese(ctx,c,base)} className="layer spread"/></div>
      <div className={on(3)}>{veg.map(id=><Layer key={id} id={id} draw={ctx=>toppings(ctx,id)} className="layer drop"/>)}</div>
    </div>
  </div>
}
