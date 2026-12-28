const empty={name:'',photo:'',addresses:[],favourites:[],notifications:true}
module.exports=function profiles(app,db,ensure){
  const owner=req=>req.user.subject||req.user.email
  app.get('/api/customer/profile',async(req,res)=>{
    const row=await db(t=>t.get('profiles',owner(req)))
    res.json(row?.settings||empty)
  })
  app.post('/api/customer/profile',async(req,res)=>{
    const {name,photo,addresses,favourites,notifications}=req.body
    ensure(typeof name==='string'&&name.length<=60,'Use a name up to 60 characters')
    ensure(typeof photo==='string'&&photo.length<=48000&&(!photo||/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(photo)),'Choose a smaller photo')
    ensure(Array.isArray(addresses)&&addresses.length<=5&&addresses.every(a=>typeof a==='string'&&a.trim().length>=8&&a.length<=300),'Enter up to five complete addresses')
    ensure(Array.isArray(favourites)&&favourites.length<=40&&favourites.every(id=>typeof id==='string'&&/^(house-\d+|[0-9a-f]{20})$/.test(id)),'Invalid favourite')
    ensure(typeof notifications==='boolean','Invalid notification preference')
    const settings={name:name.trim(),photo,addresses:[...new Set(addresses.map(a=>a.trim()))],favourites:[...new Set(favourites)],notifications}
    await db(t=>t.put('profiles',{_id:owner(req),settings}))
    res.json(settings)
  })
}
