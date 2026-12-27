import React,{memo,useEffect,useRef} from 'react'
import {ArrowRight} from 'lucide-react'
import {Layer,Sprite,crust,sauce,cheese,spots} from './Pizza'

// The scroll position drives everything here, so scrolling back plays it in reverse.
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))
const seg=(v,a,b)=>clamp((v-a)/(b-a))
const smooth=t=>t*t*(3-2*t)
const mix=(a,b,t)=>a+(b-a)*t
function track(keys,s){
  for(let i=1;i<keys.length;i++)if(s<=keys[i][0])
    return mix(keys[i-1][1],keys[i][1],smooth(seg(s,keys[i-1][0],keys[i][0])))
  return keys.at(-1)[1]
}
const pieces=[14,21,16].flatMap(id=>spots(id).slice(0,8).map(spot=>({id,...spot})))
// Heights are fractions of the pizza's diameter.
const heights=[.27,.5,.76]
const drops=[[.50,.56],[.61,.67],[.72,.79]]
const captions=[[-1,0,.05,.1],[.16,.21,.32,.36],[.39,.42,.47,.5],[.51,.55,.58,.61],[.62,.66,.69,.72],[.73,.78,.84,.88],[.92,.96,2,3]]
// Loose ingredients: x in % of width, y in screens, depth 0 far to 1 near.
const loose=[[14,58,.18,.5],[21,91,.14,.9],[16,49,.82,.3],[15,95,.66,.6],[21,53,.42,.35],[14,88,.9,.95],[18,70,.08,.25],
  [21,1,1.7,.8],[14,94,2.3,.7],[16,1,3.1,.5],[15,92,3.6,.9],[21,96,4.5,.4],[14,0,5.2,.85],[18,93,6,.6],[21,1,6.7,.7],[14,50,7.4,.3],[21,95,7.7,.9]]

function Story({admin,onBuild,onMenu,counts}){
  const root=useRef(),stack=useRef(),glow=useRef()
  useEffect(()=>{
    const el=root.current,still=matchMedia('(prefers-reduced-motion: reduce)').matches
    const all=name=>[...el.querySelectorAll(name)]
    const layers=all('.sheet'),bits=all('.bit'),texts=all('.caption'),floats=all('.loose'),labels=all('.label')
    const shade=el.querySelector('.shade')
    let frame=0,visible=true,s=-1,last=0,px=0,py=0,mx=0,my=0
    const pointer=e=>{if(e.pointerType==='mouse'){mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5}}
    const lift=k=>{
      const open=smooth(seg(s,.09,.2)),away=smooth(seg(s,.33,.39))
      if(s<.4)return {z:heights[k]*open+1.5*away,seen:1-away}
      return {k}
    }
    const fall=(start,end,height)=>{const t=seg(s,start,end);return {z:height*(1-t*t),seen:seg(t,0,.18)}}
    function draw(now){
      frame=0
      const W=el.clientWidth,H=el.firstChild.clientHeight,phone=W<=820
      const goal=clamp(-el.getBoundingClientRect().top/(el.offsetHeight-H))
      const dt=Math.min(64,now-last);last=now
      s=s<0||still?goal:s+(goal-s)*(1-Math.exp(-dt/110))
      px+=(mx-px)*.06;py+=(my-py)*.06
      const drop=phone?.7:1.25
      const D=phone?Math.min(W*.92,H*.5):Math.min(W*.46,H*.86)
      const scale=track([[0,1],[.09,1],[.2,phone?.68:.8],[.33,phone?.68:.8],[.42,phone?.9:.94],[.86,phone?.9:.94],[.95,phone?1:1.04],[1,phone?1:1.04]],s)
      const x=W*track(phone?[[0,.5],[.09,.5],[.2,.39],[.33,.39],[.42,.5],[1,.5]]:[[0,.735],[.09,.735],[.2,.6],[.33,.6],[.42,.69],[1,.72]],s)
      const y=H*track(phone?[[0,.7],[.09,.7],[.2,.8],[.33,.8],[.42,.7],[.86,.7],[.95,.67],[1,.67]]:[[0,.55],[.09,.55],[.2,.78],[.33,.78],[.42,.62],[.86,.62],[.95,.54],[1,.54]],s)
      const tilt=track([[0,38],[.09,48],[.2,64],[.33,64],[.42,58],[.84,54],[.95,0],[1,0]],s)
      const spin=-18+s*210
      stack.current.style.width=stack.current.style.height=D+'px'
      stack.current.style.transform=`translate3d(${x-D/2}px,${y-D/2}px,0) perspective(${D*3}px) rotateX(${tilt-py*8}deg) rotateY(${px*8}deg) rotateZ(${spin}deg) scale3d(${scale},${scale},${scale})`
      layers.forEach((layer,k)=>{
        const {z,seen}=s<.4?lift(k):fall(...drops[k],drop)
        layer.style.transform=`translateZ(${z*D+2+k*2}px)`
        layer.style.opacity=seen
        if(!k)shade.style.opacity=seen*clamp(1-z*3)*.5
      })
      bits.forEach((bit,i)=>{
        const p=pieces[i],late=i/pieces.length*.05
        const {z,seen}=s<.4?lift(2):fall(drops[2][0]+late,drops[2][1]+late,drop)
        const wobble=(z>.02?Math.sin(i*2.4)*.05*Math.min(1,z*3):0)
        bit.style.transform=`translate3d(${(p.x/600)*D}px,${(p.y/600)*D}px,${(z+wobble)*D+8}px) rotateZ(${p.turn}rad) rotateX(${s<.4?0:z*320*(i%2?1:-1)}deg)`
        bit.style.opacity=seen
      })
      texts.forEach((text,i)=>{
        const [a,b,c,d]=captions[i],show=smooth(seg(s,a,b))*(1-smooth(seg(s,c,d)))
        text.style.opacity=show
        text.style.visibility=show<.02?'hidden':'visible'
        text.style.transform=`translate3d(0,${still?0:(1-smooth(seg(s,a,b)))*46-smooth(seg(s,c,d))*46}px,0)`
      })
      const rise=Math.sin(tilt*Math.PI/180)*D*scale,edge=x+D*scale*.47
      labels.forEach((label,i)=>{
        const show=smooth(seg(s,.18+i*.012,.23+i*.012))*(1-smooth(seg(s,.31,.34)))
        label.style.transform=`translate3d(${edge}px,${y-(i?heights[i-1]:0)*rise}px,0)`
        label.style.opacity=show
        label.firstChild.style.transform=`scaleX(${.2+.8*show})`
      })
      // On phones the text sits at the top, so loose ingredients fade out below it.
      floats.forEach((item,i)=>{
        const [,,top,depth]=loose[i],travel=mix(.75,1.35,depth)*s*8
        const drift=still?0:Math.sin(now/1700+i*1.9)*9
        const yy=(top*(i<7?1:mix(.75,1.35,depth))-travel)*H+drift
        item.style.opacity=phone?seg(yy/H,.4,.5):1
        item.style.visibility=yy<-160||yy>H+160?'hidden':'visible'
        item.style.transform=`translate3d(${px*depth*-60}px,${yy+py*depth*-50}px,0) rotate(${i*47+s*260*(i%2?1:-1)}deg) scale(${mix(.55,1.3,depth)})`
      })
      glow.current.style.transform=`translate3d(${x}px,${y}px,0) scale(${1+smooth(seg(s,.84,.95))*.35})`
      if(visible&&!(still&&s===goal))frame=requestAnimationFrame(draw)
    }
    const wake=()=>{if(!frame&&visible){last=performance.now();frame=requestAnimationFrame(draw)}}
    const watch=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake()})
    watch.observe(el)
    addEventListener('scroll',wake,{passive:true});addEventListener('resize',wake);addEventListener('pointermove',pointer)
    wake()
    return ()=>{cancelAnimationFrame(frame);frame=1;watch.disconnect()
      removeEventListener('scroll',wake);removeEventListener('resize',wake);removeEventListener('pointermove',pointer)}
  },[])
  const cta=admin?'View orders':'Build your pizza'
  return <section className="story" ref={root} aria-label="How a Forno pizza comes together">
    <div className="stage">
      <div className="glow" ref={glow}/>
      <div className="stack" ref={stack} aria-hidden="true">
        {[7,6,5,4,3,2,1].map(i=><i key={i} className="rim" style={{transform:`translateZ(${-i*2.4}px)`}}/>)}
        <Layer id="crust" size={900} draw={ctx=>crust(ctx,0)}/>
        <i className="shade"/>
        <Layer id="sauce" size={900} className="sheet" draw={ctx=>sauce(ctx,5)}/>
        <Layer id="cheese" size={900} className="sheet" draw={ctx=>cheese(ctx,10)}/>
        {pieces.map((p,i)=><Sprite key={i} id={p.id} className="bit"/>)}
      </div>
      {loose.map(([id,left,,depth],i)=><Sprite key={i} id={id} size={160} className={'loose'+(depth>.75?' near':depth<.4?' far':'')} style={{left:left+'%'}}/>)}
      {[['Vegetables',3],['Cheese',2],['Sauce',1],['Base',0]].reverse().map(([name,i])=>
        <p className="label" key={name} aria-hidden="true"><i/><b>{name}</b><span>{counts[i]} to choose</span></p>)}
      <div className="caption lead">
        <small>FORNO PIZZA KITCHEN &nbsp;/&nbsp; KOLKATA</small>
        <h1>Made fresh.<br/><em>Made yours.</em></h1>
        <p>Pick your crust, sauce and toppings. We’ll take it from there.</p>
        <div className="cta"><button className="red" onClick={onBuild}>{cta} <ArrowRight size={19}/></button><button className="ghost" onClick={onMenu}>See the menu</button></div>
      </div>
      <div className="caption"><h2>Four layers.<br/><em>Every one your call.</em></h2></div>
      <div className="caption"><h2>First,<br/><em>the base.</em></h2><p>Hand-tossed, thin, whole wheat, pan or cheese burst.</p></div>
      <div className="caption"><h2>Then<br/><em>the sauce.</em></h2><p>San Marzano red, basil pesto, garlic cream, smoky BBQ or arrabbiata.</p></div>
      <div className="caption"><h2>Cheese,<br/><em>edge to edge.</em></h2><p>Mozzarella, cheddar, parmesan or vegan.</p></div>
      <div className="caption"><h2>Pile on<br/><em>the garden.</em></h2><p>Eight vegetables. Take one, or take them all.</p></div>
      <div className="caption"><h2>Now make<br/><em>it yours.</em></h2><div className="cta"><button className="red" onClick={onBuild}>{cta} <ArrowRight size={19}/></button><button className="ghost" onClick={onMenu}>See the menu</button></div></div>
    </div>
  </section>
}
// The app refreshes stock every five seconds. The scene does not depend on it.
export default memo(Story,(a,b)=>a.admin===b.admin)
