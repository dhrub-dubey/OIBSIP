import {createClient} from '@supabase/supabase-js'

const storageKey='forno-customer'
export function customerAuth(config){
  if(!config)return null
  const {auth}=createClient(config.url,config.key,{
    auth:{storage:sessionStorage,storageKey}
  })
  const redirectTo=location.origin+'/'
  async function submit(action,{email,password}){
    let result
    switch(action){
      case 'login': result=await auth.signInWithPassword({email,password});break
      case 'register': result=await auth.signUp({email,password,options:{emailRedirectTo:redirectTo}});break
      case 'forgot': result=await auth.resetPasswordForEmail(email,{redirectTo});break
      case 'reset': result=await auth.updateUser({password});break
      case 'google': result=await auth.signInWithOAuth({provider:'google',options:{redirectTo,queryParams:{prompt:'select_account'}}});break
      default: throw Error('Open the latest link from your email.')
    }
    if(result.error)throw result.error
    return result.data
  }
  // Supabase shares sign-in events between tabs, but each tab keeps its own session.
  const isOwn=session=>JSON.parse(sessionStorage.getItem(storageKey))?.user?.id===session?.user?.id
  return {auth,submit,isOwn}
}
