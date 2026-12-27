// Checks each configured service. Prints results and setting names, never values.
const env=process.env
const checks={
  async Settings(){
    require('./services.cjs').services(false)
    new URL(env.APP_URL)
  },
  async MongoDB(){
    const {MongoClient}=require('mongodb')
    const client=new MongoClient(env.MONGODB_URI,{serverSelectionTimeoutMS:10000})
    try{
      if(client.db().databaseName==='test')throw Error('Add a database name such as /forno to MONGODB_URI')
      const rows=client.db().collection('checks')
      await client.withSession(s=>s.withTransaction(async()=>{
        await rows.insertOne({_id:'check'},{session:s})
        await rows.deleteOne({_id:'check'},{session:s})
      }))
    }finally{await client.close()}
  },
  async Email(){
    const {services}=require('./services.cjs')
    if(process.argv.includes('--send-mail'))
      return services(false).mail(env.ADMIN_EMAIL,'Forno | Test alert','Stock alerts from Forno will arrive here.')
    if(env.BREVO_API_KEY){
      const res=await fetch('https://api.brevo.com/v3/account',{headers:{'api-key':env.BREVO_API_KEY},signal:AbortSignal.timeout(10000)})
      if(!res.ok)throw Error('Brevo returned status '+res.status)
    }else await require('nodemailer').createTransport({host:env.SMTP_HOST,port:Number(env.SMTP_PORT||587),
      secure:env.SMTP_PORT==='465',requireTLS:true,auth:{user:env.SMTP_USER,pass:env.SMTP_PASS}}).verify()
  },
  async Razorpay(){
    if(!env.RAZORPAY_KEY_ID?.startsWith('rzp_test_'))throw Error('RAZORPAY_KEY_ID must be a test key')
    const res=await fetch('https://api.razorpay.com/v1/orders?count=1',{signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Basic '+Buffer.from(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET).toString('base64')}})
    if(!res.ok)throw Error('Razorpay returned status '+res.status)
  },
  async Supabase(){
    if(!env.SUPABASE_URL)return 'not used'
    const res=await fetch(new URL('auth/v1/settings',env.SUPABASE_URL.replace(/\/?$/,'/')),{
      headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY},signal:AbortSignal.timeout(10000)})
    if(!res.ok)throw Error('Supabase returned status '+res.status)
    const {external}=await res.json()
    return 'email '+(external.email?'on':'off')+', Google '+(external.google?'on':'off')
  }
}
const secrets=['MONGODB_URI','JWT_SECRET','ADMIN_PASSWORD','SMTP_PASS','BREVO_API_KEY','RAZORPAY_KEY_SECRET'].map(k=>env[k]).filter(Boolean)
Promise.all(Object.entries(checks).map(async([name,run])=>{
  try{const note=await run();return 'OK    '+name+(typeof note==='string'?' — '+note:'')}
  catch(e){
    process.exitCode=1
    return 'FIX   '+name+' — '+secrets.reduce((text,s)=>text.replaceAll(s,'(hidden)'),e.message)
  }
})).then(lines=>console.log(lines.join('\n')))
