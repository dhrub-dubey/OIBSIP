import React,{useEffect,useState} from 'react'
import {Avatar} from './Profile'
// Photos are too big to send with every order update, so each customer is looked up once and kept for five minutes.
const known=new Map()
export const forgetCustomers=()=>known.clear()
function lookUp(order,api){
  const old=known.get(order.owner)
  if(old&&Date.now()-old.at<300000)return old.profile
  const profile=api('admin/customer/'+order._id).catch(()=>{known.delete(order.owner);return {}})
  known.set(order.owner,{at:Date.now(),profile})
  return profile
}
export default function Customer({order,api,size=44,children}){
  const [who,setWho]=useState({})
  useEffect(()=>{
    let active=true
    lookUp(order,api).then(p=>{if(active)setWho(p)})
    return ()=>{active=false}
  },[order._id])
  return <><Avatar photo={who.photo} size={size}/>{children?.(who.name)}</>
}
