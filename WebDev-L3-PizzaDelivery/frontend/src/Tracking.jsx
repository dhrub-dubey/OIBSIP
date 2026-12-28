import React from 'react'
import {isActive,paidAt} from './shop'
const clock=t=>new Date(t).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'})
// Three small scenes, one per stage. Without motion each one rests in its finished state.
const Received=()=><svg viewBox="0 0 640 220" className="scene" role="img" aria-label="Your order receipt has printed">
  <g className="paper"><path d="M250 60h140v128l-14-9-14 9-14-9-14 9-14-9-14 9-14-9-14 9-14-9-14 9z" fill="#f8eddc"/>
   <path d="M272 88h60M272 106h92M272 124h78M272 142h92" stroke="#c9b9a4" strokeWidth="6" strokeLinecap="round"/></g>
  <rect x="222" y="34" width="196" height="32" rx="16" fill="#3a2418"/><rect x="242" y="52" width="156" height="7" rx="3.5" fill="#130d09"/>
  <circle cx="398" cy="150" r="30" fill="#7fb069" className="stamp"/><path d="M384 151l10 10 18-21" fill="none" stroke="#13200c" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" pathLength="1" className="tick"/>
 </svg>
const Kitchen=()=><svg viewBox="0 0 640 220" className="scene" role="img" aria-label="Your pizza is baking in the oven">
  <defs><radialGradient id="heat" cx=".5" cy=".8" r=".8"><stop offset="0" stopColor="#ffb14a"/><stop offset=".5" stopColor="#d9481c"/><stop offset="1" stopColor="#3b1207"/></radialGradient></defs>
  <path d="M170 200V130a150 118 0 0 1 300 0v70z" fill="#7a3a22"/><path d="M170 200V130a150 118 0 0 1 300 0v70" fill="none" stroke="#a5583a" strokeWidth="10" strokeDasharray="34 6"/>
  <path d="M222 200v-54a98 78 0 0 1 196 0v54z" fill="url(#heat)" className="heat"/>
  {[[244,0],[272,1],[372,2],[398,3]].map(([x,i])=><path key={x} d={`M${x} 184c-16-16-2-28 0-46 14 14 20 30 0 46z`} fill={i%2?'#ffd27a':'#ff9a3c'} className="flame" style={{animationDelay:i*-.23+'s'}}/>)}
  <g className="bake"><ellipse cx="320" cy="180" rx="62" ry="15" fill="#c98a43"/><ellipse cx="320" cy="177" rx="53" ry="11" fill="#cc3b20"/><ellipse cx="320" cy="176" rx="47" ry="9" fill="#ffdf96"/>
   {[[292,175],[318,172],[344,177],[312,180]].map(([x,y])=><ellipse key={x} cx={x} cy={y} rx="7" ry="2.6" fill="#c52b0d"/>)}</g>
  <rect x="150" y="198" width="340" height="12" rx="6" fill="#4a2a1b"/>
  {[300,322,344].map((x,i)=><path key={x} d={`M${x} 20c-8-8 8-12 0-20`} fill="none" stroke="#c9b9a4" strokeWidth="4" strokeLinecap="round" className="smoke" style={{animationDelay:i*.6+'s'}}/>)}
 </svg>
const Delivery=()=><svg viewBox="0 0 640 220" className="scene" role="img" aria-label="Your pizza is on its way">
  <circle cx="540" cy="46" r="20" fill="#f1ddb6" opacity=".8"/>
  <path d="M0 176c90-60 150-60 240-22s170 20 230-14 110-20 170 8v60H0z" fill="#2a1b12"/>
  <g fill="#3a2418"><path d="M70 176v-52l30-24 30 24v52zM204 176v-74h44v74zM400 176v-56l34-26 34 26v56z"/></g>
  <g fill="#ffc16c"><path d="M90 132h18v18H90zM214 114h9v12h-9zM230 114h9v12h-9zM214 138h9v12h-9zM424 128h20v18h-20z"/></g>
  <rect y="176" width="640" height="44" fill="#1a120c"/><path d="M0 198h640" stroke="#f8eddc" strokeOpacity=".35" strokeWidth="4" strokeDasharray="26 22" className="road"/>
  <g><path d="M578 176c-22-28-26-38-26-50a26 26 0 0 1 52 0c0 12-4 22-26 50z" fill="#cc3b20"/><circle cx="578" cy="126" r="10" fill="#f8eddc"/></g>
  <g className="ride"><g className="bump">
   <rect x="-66" y="100" width="46" height="38" rx="5" fill="#cc3b20"/><path d="M-59 119h32" stroke="#ffe195" strokeWidth="5" strokeLinecap="round"/>
   <path d="M-62 144h58l16 18h30l-8-52h-14" fill="none" stroke="#ff8a5c" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round"/>
   <path d="M-6 138l-2-36 26 14" fill="none" stroke="#7fb069" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round"/><circle cx="-4" cy="80" r="13" fill="#f8eddc"/><path d="M-18 78a14 14 0 0 1 28-2z" fill="#cc3b20"/></g>
   {[-46,40].map(x=><g key={x} transform={`translate(${x} 170)`}><g className="wheel"><circle r="15" fill="#130d09" stroke="#c9b9a4" strokeWidth="5"/><path d="M-9 0H9M0-9V9" stroke="#c9b9a4" strokeWidth="3"/></g></g>)}
  </g>
 </svg>
const scenes=[Received,Kitchen,Delivery]
export function Progress({order,stages}){
  const times=order.times||[paidAt(order)]
  return <div className="track"><div className="rail"><i style={{transform:`scaleX(${order.stage/2})`}}/></div>
   <ol>{stages.map((s,i)=><li key={s} className={i<=order.stage?'done':''} aria-current={i===order.stage?'step':undefined}><b/>{s}<time>{i<=order.stage&&times[i]?clock(times[i]):''}</time></li>)}</ol></div>
}
export default function Tracking({order,stages}){
  const Scene=scenes[order.stage]
  return <>{isActive(order)&&<Scene key={order.stage}/>}<Progress order={order} stages={stages}/></>
}
