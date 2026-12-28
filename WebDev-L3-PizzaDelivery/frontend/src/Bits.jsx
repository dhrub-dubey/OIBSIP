import React from 'react'
export const Loading=({text='Warming the oven…'})=><main className="boot"><img src="/icon.svg" alt=""/><p role="status">{text}</p></main>
export const Skeleton=({rows=3})=><div role="status" aria-label="Loading">{Array.from({length:rows},(_,i)=><div key={i} className="panel order skeleton" aria-hidden="true"><i/><i/><i/></div>)}</div>
export const Empty=({title,children})=><div className="empty"><svg viewBox="0 0 240 150" aria-hidden="true">
  <path d="M40 62L62 12h116l22 50z" fill="#3a2418" stroke="#5a3826" strokeWidth="3" strokeLinejoin="round"/><path d="M28 62h184v62a10 10 0 0 1-10 10H38a10 10 0 0 1-10-10z" fill="#4a2c1d"/>
  <path d="M28 62h184" stroke="#6b4530" strokeWidth="4"/><circle cx="120" cy="98" r="24" fill="none" stroke="#ff8a5c" strokeWidth="3" strokeDasharray="7 7"/>
  <g fill="#c98a43"><circle cx="78" cy="120" r="3"/><circle cx="160" cy="116" r="4"/><circle cx="172" cy="123" r="2.5"/></g></svg><h3>{title}</h3>{children}</div>
export const Paid=()=><div className="paid" aria-hidden="true"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" fill="#7fb069"/><path d="M36 62l17 17 32-36" fill="none" stroke="#13200c" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" pathLength="1" className="tick"/></svg>
  {Array.from({length:18},(_,i)=><i key={i} style={{'--x':Math.cos(i*2.4)*(90+i%4*34)+'px','--y':Math.sin(i*2.4)*(70+i%3*30)-30+'px','--t':i*47+'deg',background:['#ff8a5c','#ffe195','#7fb069','#cc3b20'][i%4]}}/>)}</div>
