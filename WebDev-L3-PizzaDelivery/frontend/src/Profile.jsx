import React,{useState} from 'react'
import {UserRound,Heart} from 'lucide-react'
import Pizza from './Pizza'
// Photos are cropped to a small square in the browser, so the original never leaves the device.
async function shrink(file){
  const picture=await createImageBitmap(file).catch(()=>{throw Error('That file is not a photo this browser can open')})
  const side=Math.min(picture.width,picture.height),canvas=document.createElement('canvas')
  canvas.width=canvas.height=192
  canvas.getContext('2d').drawImage(picture,(picture.width-side)/2,(picture.height-side)/2,side,side,0,0,192,192)
  for(const quality of [.85,.7,.5]){
    const url=canvas.toDataURL('image/jpeg',quality)
    if(url.length<=48000)return url
  }
  throw Error('Choose a simpler photo')
}
export const Avatar=({photo,size=88})=>photo?<img className="avatar" src={photo} width={size} height={size} alt=""/>:<span className="avatar" style={{width:size,height:size}}><UserRound size={size*.45}/></span>
export default function Profile({profile,email,recipes,busy,save,fail,onOrders,onOrder,soldOut,price,onMenu}){
  const [name,setName]=useState(profile.name),[address,setAddress]=useState('')
  const favourites=recipes.filter(r=>profile.favourites.includes(r.id))
  const pick=async e=>{
    const [file]=e.target.files
    e.target.value=''
    if(file)try{await save({photo:await shrink(file)},'Photo updated')}catch(err){fail(err.message)}
  }
  return <div className="profile">
   <section className="panel"><div className="who"><Avatar photo={profile.photo}/><div><h3>{profile.name||'Your profile'}</h3><p>{email}</p></div></div>
    <p>The kitchen sees your name and photo with your orders.</p>
    <div className="split start"><label className="outline file">{profile.photo?'Change photo':'Add a photo'}<input type="file" accept="image/*" onChange={pick} disabled={busy}/></label>
    {profile.photo&&<button disabled={busy} onClick={()=>save({photo:''},'Photo removed')}>Remove photo</button>}</div>
    <form onSubmit={e=>{e.preventDefault();save({name},'Name saved')}}><label>Name<input value={name} onChange={e=>setName(e.target.value)} maxLength="60" autoComplete="name"/></label><button className="outline" disabled={busy||name.trim()===profile.name}>Save name</button></form>
    <label className="switch"><input type="checkbox" checked={profile.notifications} disabled={busy} onChange={e=>save({notifications:e.target.checked},e.target.checked?'Order notifications are on':'Order notifications are off')}/><span>Order notifications<small>Applies to every device you allowed.</small></span></label>
    <button className="outline" onClick={onOrders}>My orders</button></section>
   <section className="panel"><h3>Delivery addresses</h3>{!profile.addresses.length&&<p>Save an address to fill it in with one tap at checkout.</p>}
    {profile.addresses.map(a=><div key={a} className="member"><span>{a}</span><button disabled={busy} onClick={()=>save({addresses:profile.addresses.filter(x=>x!==a)},'Address removed')}>Remove</button></div>)}
    {profile.addresses.length<5&&<form onSubmit={e=>{e.preventDefault();save({addresses:[...profile.addresses,address.trim()]},'Address saved').then(ok=>ok&&setAddress(''))}}>
     <label>New address<textarea value={address} onChange={e=>setAddress(e.target.value)} required minLength="8" maxLength="300" autoComplete="street-address" placeholder="House, street, city and PIN"/></label><button className="outline" disabled={busy}>Save address</button></form>}</section>
   <section className="panel wide-panel"><h3>Favourite pizzas</h3>{!favourites.length&&<p>Tap <Heart size={15}/> on a pizza you like. It waits here so you can order it again in one tap. <button className="link" onClick={onMenu}>Open the menu</button></p>}
    {favourites.map(r=><div key={r.id} className="member fave"><Pizza picks={r.picks} size={120}/><span>{r.title}<small>{price(r)}</small></span><button className="red" disabled={soldOut(r)} onClick={()=>onOrder(r)}>{soldOut(r)?'Sold out':'Order now'}</button><button disabled={busy} onClick={()=>save({favourites:profile.favourites.filter(id=>id!==r.id)},r.title+' removed from favourites')}>Remove</button></div>)}</section>
  </div>
}
