const crypto=require('node:crypto')
const scrypt=require('node:util').promisify(crypto.scrypt)
const env=process.env
const token=()=>crypto.randomBytes(32).toString('hex')
const digest=str=>crypto.createHash('sha256').update(str).digest('hex')
async function hash(password,salt=token()){
  return salt+':'+(await scrypt(password,salt,64)).toString('hex')
}
async function matches(password,saved){
  return crypto.timingSafeEqual(Buffer.from(await hash(password,saved.split(':')[0])),Buffer.from(saved))
}
const demoLogin={email:'admin@forno.test',password:'FornoDemo123!'}
function services(demo){
  if(!demo){
    for(const key of ['MONGODB_URI','APP_URL','ADMIN_EMAIL','ADMIN_PASSWORD',...(env.BREVO_API_KEY?[]:['SMTP_HOST','SMTP_USER','SMTP_PASS']),'MAIL_FROM','JWT_SECRET','RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET']){
      if(!env[key])throw Error('Missing '+key+' in .env')
    }
    if(!env.RAZORPAY_KEY_ID.startsWith('rzp_test_')||env.JWT_SECRET.length<32||env.ADMIN_PASSWORD.length<12)
      throw Error('Use test keys, a 32+ character secret and a 12+ character admin password.')
  }
  const admin=demo?demoLogin.email:env.ADMIN_EMAIL.toLowerCase()
  const url=demo?'http://localhost:'+(env.PORT||3000):env.APP_URL.replace(/\/$/,'')
  const smtp=demo||env.BREVO_API_KEY?null:require('nodemailer').createTransport({host:env.SMTP_HOST,port:Number(env.SMTP_PORT||587),
    secure:env.SMTP_PORT==='465',requireTLS:true,auth:{user:env.SMTP_USER,pass:env.SMTP_PASS}})
  const jwt=demo?null:require('jsonwebtoken')
  const sessions=new Map()
  async function mail(to,subject,text,html){
    if(demo)return console.log('[Demo mail]',to,subject,text)
    if(smtp)return smtp.sendMail({from:env.MAIL_FROM,to,subject,text,html})
    // Some hosts block SMTP ports, so mail can also go through Brevo over HTTPS.
    const [,name,address]=env.MAIL_FROM.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/)||[,'',env.MAIL_FROM.trim()]
    const res=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',signal:AbortSignal.timeout(12000),
      headers:{'Content-Type':'application/json','api-key':env.BREVO_API_KEY},
      body:JSON.stringify({sender:{email:address,name:name||'Forno'},to:[{email:to}],subject,textContent:text,...(html&&{htmlContent:html})})})
    if(!res.ok)throw Error('Brevo rejected the email with status '+res.status)
  }
  async function razor(path,body){
    const res=await fetch('https://api.razorpay.com/v1/'+path,{method:body?'POST':'GET',
      signal:AbortSignal.timeout(12000),headers:{'Content-Type':'application/json',
      Authorization:'Basic '+Buffer.from(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET).toString('base64')},
      body:body&&JSON.stringify(body)})
    if(!res.ok)throw Error('Razorpay request failed')
    return res.json()
  }
  return {admin,url,mail,adminPassword:demo?demoLogin.password:env.ADMIN_PASSWORD,
    sign(payload){
      if(jwt)return jwt.sign(payload,env.JWT_SECRET,{expiresIn:'8h',algorithm:'HS256'})
      const id=token()
      sessions.set(id,payload)
      return id
    },
    read(id){
      try{return jwt?jwt.verify(id,env.JWT_SECRET,{algorithms:['HS256']}):sessions.get(id)}catch{return null}
    },
    async create(order){
      if(demo)return 'demo_'+order._id
      const result=await razor('orders',{amount:order.total*100,currency:'INR',receipt:order._id})
      return result.id
    },
    async check(order,body){
      if(demo)return body.success===true
      const {razorpay_payment_id:id,razorpay_signature:sig}=body
      if(!/^pay_[a-zA-Z0-9]+$/.test(id)||!/^[a-f0-9]{64}$/.test(sig))return false
      const expected=crypto.createHmac('sha256',env.RAZORPAY_KEY_SECRET).update(order.gateway+'|'+id).digest()
      if(!crypto.timingSafeEqual(expected,Buffer.from(sig,'hex')))return false
      const amount=order.total*100
      let pay=await razor('payments/'+id)
      if(pay.order_id!==order.gateway||pay.amount!==amount||pay.currency!=='INR')return false
      // Capture here if the account has not already done so automatically.
      if(pay.status==='authorized')
        pay=await razor('payments/'+id+'/capture',{amount,currency:'INR'}).catch(()=>razor('payments/'+id))
      return pay.status==='captured'
    }}
}
// Readable random password without look-alike characters.
const password=()=>Array.from({length:4},()=>Array.from({length:4},()=>'abcdefghjkmnpqrstuvwxyz23456789'[crypto.randomInt(31)]).join('')).join('-')
module.exports={demoLogin,password,services,hash,matches,digest,token}
