import React,{useEffect,useRef} from 'react'

// Seeded, hand-drawn ingredient layers keep the preview consistent between steps.
export default function Pizza({picks}){
 const ref=useRef()
 useEffect(()=>{
  const ctx=ref.current.getContext('2d')
  ctx.setTransform(1,0,0,1,0,0)
  ctx.clearRect(0,0,600,600)
  ctx.translate(300,300)
  let seed=713
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  const oval=(x,y,w,h,fill,a=0)=>{
    ctx.beginPath();ctx.ellipse(x,y,w,h,a,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()
  }
  const scatter=(r,n,draw)=>{
    for(let i=0;i<n;i++){
      const a=random()*Math.PI*2,d=Math.sqrt(random())*r
      ctx.save();ctx.translate(Math.cos(a)*d,Math.sin(a)*d);ctx.rotate(a);draw(i);ctx.restore()
    }
  }
  const crust=ctx.createRadialGradient(0,0,225,0,0,285)
  ;['#b5591d','#efa440','#ffc16c','#d77726','#783115'].forEach((c,i)=>crust.addColorStop(i/4,c))
  oval(0,0,284,284,crust)
  scatter(278,6500,()=>oval(0,0,random()*5+1,random()*3+1,random()<.6?'#7c250e35':'#ffdf8b50'))
  scatter(277,380,()=>oval(0,0,random()*8,random()*6,'#6724079c'))
  const sauce=['#b82d10','#507123','#f0c991','#84321a','#cc3010'][picks[1]-5]
  oval(0,0,249,249,sauce)
  scatter(234,1200,()=>oval(0,0,random()*15,random()*16,'#ffffff14'))
  const cheese=['#ffe195','#ffb435','#ffdf96','#f4cc86'][picks[2]-10]
  scatter(218,500,()=>oval(0,0,12+random()*19,10+random()*20,cheese))
  scatter(229,1500,()=>oval(0,0,random()*8,random()*5,['#fff6cd66','#c452123b','#cf590d54'][Math.floor(random()*3)]))
  scatter(215,32,()=>oval(0,0,20+random()*12,12+random()*15,'#fff3c3bb'))
  const toppings=picks.slice(3)
  toppings.forEach((id,j)=>{
    seed=125+id*79
    const n=id===21?8:12
    for(let k=0;k<n;k++){
      const angle=(k*2.39996+id*1.4),r=Math.sqrt((k+.6)/n)*216
      ctx.save();ctx.translate(r*Math.cos(angle),r*Math.sin(angle));ctx.rotate(random()*6.28)
      ctx.shadowColor='#63290875';ctx.shadowBlur=6;ctx.shadowOffsetY=4
      if(id===14){
        oval(0,0,30,29,'#c52b0d');ctx.shadowBlur=0;ctx.shadowOffsetY=0
        oval(0,0,26,25,'#ff5530')
        for(let i=0;i<5;i++){ctx.rotate(1.257);oval(0,14,9,7,'#d72e12');oval(2,14,2,4,'#ffd885')}
      }else if(id===15){
        oval(0,0,32,18,'#936041');oval(0,-5,32,16,'#dec49a');ctx.fillStyle='#c0966c';ctx.fillRect(-8,2,16,24)
      }else if(id===19){
        for(let i=0;i<5;i++){ctx.rotate(1.25);oval(0,14,6,9,'#ffbc00')}
      }else if(id===21){
        ctx.beginPath();ctx.moveTo(-38,0);ctx.bezierCurveTo(-8,-32,21,-24,37,0);ctx.bezierCurveTo(10,28,-21,20,-38,0)
        ctx.fillStyle='#287439';ctx.fill();ctx.fillStyle='#459233';ctx.fillRect(-33,-1,65,2)
      }else{
        ctx.beginPath();ctx.ellipse(0,0,id===17?32:15,id===17?23:13,0,0,id===18?4:6.29)
        ctx.lineWidth=id===17?5:10;ctx.strokeStyle=({16:'#35241c',17:'#a94872',18:'#4a8b2b',20:'#778b1d'})[id];ctx.stroke()
      }
      ctx.restore()
    }
  })
  scatter(232,550,()=>oval(0,0,random()*3,1,'#442c1380'))
 },[picks.join(',')])
 return <canvas aria-label="Pizza preview" className="pizza" ref={ref} width="600" height="600"/>
}
