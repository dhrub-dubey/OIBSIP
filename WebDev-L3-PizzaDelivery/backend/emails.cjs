// Builds Forno's emails. Mail apps ignore stylesheets, so styles are inline and the layout uses tables.
const {items,recipes,find}=require('./menu.cjs')
const sans="font-family:'Segoe UI',Helvetica,Arial,sans-serif;"
const serif="font-family:Georgia,'Times New Roman',serif;"
const safe=text=>String(text).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])

const signIn='Sign in to the kitchen,'
// Opens the kitchen form directly, so nobody lands on the customer one.
const kitchen=url=>url+'/#kitchen'
function frame({subject,title,summary,body='',href,label='Open Forno',note}){
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="dark"><title>${safe(subject)}</title></head>
<body bgcolor="#130d09" style="margin:0;padding:0;background:#130d09;">
<div style="display:none;max-height:0;overflow:hidden;">${safe(summary)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#130d09" style="background:#130d09;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="${serif}font-size:26px;color:#f8eddc;padding:0 4px 22px;">forno</td></tr>
<tr><td style="padding:0 4px 20px;"><h1 style="margin:0 0 10px;${serif}font-weight:normal;font-size:32px;line-height:1.15;color:#f8eddc;">${title[0]} <span style="color:#ff8a5c;">${title[1]}</span></h1>
<p style="margin:0;${sans}font-size:16px;line-height:1.5;color:#c9b9a4;">${safe(summary)}</p></td></tr>
${body&&`<tr><td>${body}</td></tr>`}
<tr><td style="padding:${body?24:6}px 4px 0;"><a href="${safe(href)}" style="display:inline-block;padding:13px 26px;border-radius:30px;background:#cc3b20;color:#ffffff;text-decoration:none;${sans}font-size:15px;font-weight:bold;">${label}</a>
<p style="margin:18px 0 0;${sans}font-size:13px;line-height:1.5;color:#c9b9a4;">${safe(note)}</p></td></tr>
</table></td></tr></table></body></html>`
}

function lowStock({counts,threshold},fresh,url){
  const rows=items.map((item,id)=>({...item,left:counts[id],low:counts[id]<threshold}))
  const low=rows.filter(r=>r.low)
  const first=rows[fresh[0]]
  const more=fresh.length-1
  const subject='Forno | Low inventory: '+first.name+' ('+first.left+' left)'+(more>0?' and '+more+' more':'')
  const summary=low.length+(low.length===1?' ingredient is':' ingredients are')+' below your alert level of '+threshold+'.'
  const groups=[...new Set(rows.map(r=>r.group))]
  const text=[...fresh.map(id=>rows[id].name+' — '+rows[id].left),'',summary,'','Full inventory',
    ...groups.flatMap(g=>['',g,...rows.filter(r=>r.group===g).map(r=>(r.low?'LOW  ':'     ')+r.name+' — '+r.left)]),'','Update stock: '+kitchen(url)].join('\n')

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
  const body=`<table width="100%" cellpadding="0" cellspacing="0" bgcolor="#1f1610" style="background:#1f1610;border:1px solid #3a2c22;border-collapse:collapse;">
<tr>${head('Ingredient','left')}${head('Units left','right')}${head('Status','right')}</tr>${table}</table>`
  return {subject,text,html:frame({subject,title:['Time to','restock.'],summary,body,href:kitchen(url),note:signIn+' then open Inventory to update stock.'})}
}

function newOrder(order,url){
  const total='₹'+order.total
  const names=order.lines?order.lines.map(line=>line.qty+' × '+line.title+' — '+line.picks.map(id=>items[id].name).join(', ')):order.picks.map(id=>items[id].name)
  const name=order.title||find(recipes,order.picks)?.title||'Custom pizza'
  const subject='Forno | New order: '+name+' ('+total+')'
  const summary='Order #'+order._id.slice(-6)+' is paid and ready for the kitchen.'
  const rows=names.map((n,i)=>`<tr><td style="padding:11px 16px;${i?'border-top:1px solid #3a2c22;':''}${sans}font-size:15px;color:#f8eddc;">${safe(n)}</td></tr>`).join('')
  const body=`<table width="100%" cellpadding="0" cellspacing="0" bgcolor="#1f1610" style="background:#1f1610;border:1px solid #3a2c22;border-collapse:collapse;">
<tr><td style="padding:18px 16px 12px;${serif}font-size:21px;color:#ff8a5c;">${safe(name)} · ${total}</td></tr>${rows}</table>`
  return {subject,text:[summary,'',name+' — '+total,...names,'','Open orders: '+kitchen(url)].join('\n'),
    html:frame({subject,title:['New','order.'],summary,body,href:kitchen(url),note:signIn+' then open Orders to start it.'})}
}

function welcome(email,password,by,url){
  const subject='Your Forno kitchen login'
  const summary=by+' gave you access to the Forno kitchen. You will also get stock and order emails. You can change this password under Team.'
  const row=(label,value)=>`<tr><td style="padding:16px 16px 0;${sans}font-size:13px;color:#c9b9a4;">${label}</td></tr><tr><td style="padding:4px 16px 14px;font-family:Consolas,Menlo,monospace;font-size:18px;color:#f8eddc;">${safe(value)}</td></tr>`
  const body=`<table width="100%" cellpadding="0" cellspacing="0" bgcolor="#1f1610" style="background:#1f1610;border:1px solid #3a2c22;">${row('Email',email)}${row('Password',password)}</table>`
  return {subject,text:[summary,'','Email: '+email,'Password: '+password,'','Sign in to the kitchen: '+kitchen(url),'If you did not expect this, ignore this email.'].join('\n'),
    html:frame({subject,title:['Welcome to the','kitchen.'],summary,body,href:kitchen(url),note:'This button opens the kitchen sign in page. If you did not expect this, ignore this email.'})}
}
// Customer account emails. Supabase sends its own, from the copies in email-templates.
function account(kind,link,expires=''){
  const reset=kind==='reset'
  const subject=reset?'Reset your Forno password':'Verify your Forno email'
  const summary=reset?'We got a request to reset your password. Choose a new one below.':'Confirm your email address and you can start building your pizza.'
  const note=expires+(reset?'If you did not ask for this, ignore this email. Your password stays the same.':'If you did not sign up for Forno, ignore this email.')
  const label=reset?'Choose a new password':'Verify my email'
  return {subject,text:[summary,'',label+': '+link,'',note].join('\n'),
    html:frame({subject,title:reset?['Reset your','password.']:['Almost','ready.'],summary,href:link,label,note})}
}
const templates=()=>({
  'confirm-sign-up.html':account('verify','{{ .ConfirmationURL }}').html+'\n',
  'reset-password.html':account('reset','{{ .ConfirmationURL }}').html+'\n'
})
module.exports={lowStock,newOrder,welcome,account,templates}
