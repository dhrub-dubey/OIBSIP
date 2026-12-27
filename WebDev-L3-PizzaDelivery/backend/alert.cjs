// Builds the low inventory email. Mail apps ignore stylesheets, so styles are inline and the layout uses tables.
const {items}=require('./menu.cjs')
const sans="font-family:'Segoe UI',Helvetica,Arial,sans-serif;"
const serif="font-family:Georgia,'Times New Roman',serif;"
const safe=text=>String(text).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])

function lowStock({counts,threshold},fresh,url){
  const rows=items.map((item,id)=>({...item,left:counts[id],low:counts[id]<threshold}))
  const low=rows.filter(r=>r.low)
  const first=rows[fresh[0]]
  const more=fresh.length-1
  const subject='Forno | Low inventory: '+first.name+' ('+first.left+' left)'+(more>0?' and '+more+' more':'')
  const summary=low.length+(low.length===1?' ingredient is':' ingredients are')+' below your alert level of '+threshold+'.'
  const groups=[...new Set(rows.map(r=>r.group))]
  const text=[...fresh.map(id=>rows[id].name+' — '+rows[id].left),'',summary,'','Full inventory',
    ...groups.flatMap(g=>['',g,...rows.filter(r=>r.group===g).map(r=>(r.low?'LOW  ':'     ')+r.name+' — '+r.left)]),'','Update stock: '+url].join('\n')

  const badge=r=>r.low?`<span style="display:inline-block;padding:3px 10px;border-radius:20px;background:#cc3b20;color:#ffffff;font-size:12px;font-weight:bold;">${r.left?'Low':'Sold out'}</span>`
    :'<span style="color:#a9c98a;font-size:13px;">In stock</span>'
  const line=r=>{
    const cell=`padding:11px 16px;border-top:1px solid #3a2c22;${sans}font-size:15px;color:${r.low?'#ffffff':'#f8eddc'};`
    const back=r.low?'#4a1a10':'#1f1610'
    return `<tr bgcolor="${back}" style="background:${back};"><td style="${cell}border-left:4px solid ${r.low?'#ff8a5c':back};${r.low?'font-weight:bold;':''}">${safe(r.name)}</td>`+
      `<td align="right" style="${cell}${r.low?'font-weight:bold;color:#ff8a5c;':''}">${r.left}</td><td align="right" style="${cell}white-space:nowrap;">${badge(r)}</td></tr>`
  }
  const table=groups.map(g=>`<tr><td colspan="3" style="padding:22px 16px 9px;${serif}font-size:19px;color:#ff8a5c;">${g}</td></tr>`+
    rows.filter(r=>r.group===g).map(line).join('')).join('')
  const head=(label,align)=>`<th align="${align}" style="padding:12px 16px 0;${sans}font-size:12px;font-weight:normal;color:#c9b9a4;">${label}</th>`
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="dark"><title>${safe(subject)}</title></head>
<body bgcolor="#130d09" style="margin:0;padding:0;background:#130d09;">
<div style="display:none;max-height:0;overflow:hidden;">${safe(summary)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#130d09" style="background:#130d09;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="${serif}font-size:26px;color:#f8eddc;padding:0 4px 22px;">forno</td></tr>
<tr><td style="padding:0 4px 20px;"><h1 style="margin:0 0 10px;${serif}font-weight:normal;font-size:32px;line-height:1.15;color:#f8eddc;">Time to <span style="color:#ff8a5c;">restock.</span></h1>
<p style="margin:0;${sans}font-size:16px;line-height:1.5;color:#c9b9a4;">${safe(summary)}</p></td></tr>
<tr><td><table width="100%" cellpadding="0" cellspacing="0" bgcolor="#1f1610" style="background:#1f1610;border:1px solid #3a2c22;border-collapse:collapse;">
<tr>${head('Ingredient','left')}${head('Units left','right')}${head('Status','right')}</tr>${table}</table></td></tr>
<tr><td style="padding:24px 4px 0;"><a href="${safe(url)}" style="display:inline-block;padding:13px 26px;border-radius:30px;background:#cc3b20;color:#ffffff;text-decoration:none;${sans}font-size:15px;font-weight:bold;">Open Forno</a>
<p style="margin:18px 0 0;${sans}font-size:13px;line-height:1.5;color:#c9b9a4;">Use Kitchen sign in at the bottom of the page, then open Inventory to update stock.</p></td></tr>
</table></td></tr></table></body></html>`
  return {subject,text,html}
}
module.exports=lowStock
