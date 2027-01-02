import {useEffect,useState,useRef} from 'react'
import {search} from './search.mjs'
import './shop.css'

const money=n=>'₹'+n.toLocaleString('en-IN')
const store='http://localhost:3001'
const session='orbit.shop.session'
const qty=(cart,p)=>cart?.items.find(i=>i.sku===p.sku)?.qty||0
const shapes={
 cover:'M14 4h20q4 0 4 4v32q0 4-4 4H14q-4 0-4-4V8q0-4 4-4M16 10h8v10h-8zM21 39h6',
 glass:'M16 4h19v35H11V4h5M16 44h24V10M17 23l11-11M21 28l8-8',
 audio:'M6 26v-5a18 18 0 0 1 36 0v5M6 25h9v16H9q-3 0-3-3zM42 25h-9v16h6q3 0 3-3z',
 charger:'M16 14V4M32 14V4M10 14h28v23q0 6-6 6H16q-6 0-6-6zM19 32h10',
 cable:'M8 18v11a12 12 0 0 0 24 0V18M4 6h8v12H4zM28 6h8v12h-8z'
}

export default function Shop({dashboard=false,ask,settings}) {
 const [open,show]=useState(!dashboard)
 const [products,setProducts]=useState([])
 const [cart,setCart]=useState(null)
 const [query,setQuery]=useState('')
 const [results,setResults]=useState(null)
 const [busy,setBusy]=useState(false)
 const [notice,say]=useState('')
 const [pending,pick]=useState(null)
 const [register,create]=useState(true)
 const [review,setReview]=useState(false)
 const [token,setToken]=useState(()=>sessionStorage.getItem(session))
 const panel=useRef(null)
 const api=(dashboard?store:'')+'/api/shop'
 function forget(){
   setToken(null);sessionStorage.removeItem(session);window.dispatchEvent(new Event("orbit-account"));setCart(null);setReview(false)
 }
 async function call(path,data,auth=token){
   const headers={}
   if(data)headers['Content-Type']='application/json'
   if(auth&&path!='/catalog')headers.Authorization='Bearer '+auth
   const response=await fetch(api+path,{method:data?(path==='/cart'?'PUT':'POST'):'GET',
     headers,body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(35000),cache:'no-store',redirect:'error'})
   if(auth && path!='/catalog' && sessionStorage.getItem(session)!==auth)throw Error('Session changed.')
   if(response.status===401&&auth)forget()
   if(response.status>=500)throw Error('Orbit Store is waking up. Retry shortly.')
   const value=await response.json()
   if(!response.ok)throw Error(typeof value.detail==='string'?value.detail:'Check your details and try again.')
   return value
 }
 async function run(task){
   if(busy)return
   setBusy(true);say('')
   try{await task()}catch(e){say(e instanceof TypeError?'Orbit Store unavailable. Try Refresh.':e.message)}
   finally{setBusy(false)}
 }
 async function refresh(){
   setProducts(await call('/catalog'));setReview(false)
   if(token)setCart(await call('/cart'))
 }
 useEffect(()=>{if(open)run(refresh)},[open])
 useEffect(()=>{
   function changed(){
     const next=sessionStorage.getItem(session)
     setCart(null);setReview(false);setToken(next);say('')
     if(!next)pick(null)
     else call('/cart',null,next).then(setCart).catch(e=>say(e.message))
   }
   window.addEventListener('rn-session',changed)
   return ()=>window.removeEventListener('rn-session',changed)
 },[])
 useEffect(()=>{
   function reveal(event){
     show(true)
     if(event.detail){
       pick(event.detail);setResults([event.detail.sku])
       say('Confirm the suggested item in your cart.')
     }
     panel.current.scrollIntoView({block:'start'})}
   window.addEventListener('orbit-shop',reveal)
   return ()=>window.removeEventListener('orbit-shop',reveal)
 },[])
 async function find(ai){
   const list=await call('/catalog')
   setProducts(list)
   const matches=search(list,query)
   let chosen=matches
   if(ai){
     const ids=await ask(query,matches)
     if(!Array.isArray(ids)||ids.some(id=>!matches.some(p=>p.sku===id)))throw Error('No verified AI result. Try Search.')
     chosen=matches.filter(p=>ids.includes(p.sku))
   }
   if(chosen.length===1&&/\badd\b/i.test(query)) pick(chosen[0])
   else pick(null)
   setResults(chosen.map(p=>p.sku))
   say(chosen.length? (ai?'AI matched ':'Found ')+chosen.length+' in stock at Orbit. Choose Add to confirm.':'No matching items in stock. Check your model or budget.')
 }
 async function change(p,n){
   setCart(await call('/cart',{sku:p.sku,qty:n}));pick(null);setReview(false)
   say(p.name+(n?' · Cart quantity '+n:' removed'))
 }
 function login(e){
   e.preventDefault()
   const data=Object.fromEntries(new FormData(e.currentTarget))
   run(async()=>{
     const account=await call(register?'/account/register':'/account/login',data,null)
     sessionStorage.setItem(session,account.token);setToken(account.token);window.dispatchEvent(new Event("orbit-account"))
     const saved=await call('/cart',null,account.token);setCart(saved)
     if(pending)say('Signed in. Confirm the selected item below.')
   })
 }
 function checkout(e){
   e.preventDefault()
   const data=Object.fromEntries(new FormData(e.currentTarget))
   run(async()=>{
     const saved=await call('/checkout',{...data,revision:cart.revision})
     setCart(saved);setReview(false);say('Demo pickup confirmed · '+saved.orders[0].id)
     setProducts(await call('/catalog'))
   })
 }
 const visible=products.filter(p=>!results||results.includes(p.sku))
 return <div role="region" aria-label="Orbit accessories" className="orbitShop" ref={panel}>
  <div className="osRow"><button className="osTitle" aria-expanded={open} onClick={()=>show(!open)} disabled={busy}>
   {open?'−':'+'} Shop accessories <small>Orbit Store · Covers, audio &amp; more</small></button>
   {dashboard&&<a href={store} target="_blank" rel="noreferrer">Visit Orbit ↗</a>}</div>
  {open&&<fieldset disabled={busy}>
   <form className="osRow" onSubmit={e=>{e.preventDefault();run(()=>find(false))}}>
    <input aria-label="Accessory request" maxLength={250} value={query} onChange={e=>{setQuery(e.target.value);setResults(null);pick(null);say('')}} placeholder="Earphones under ₹1,000 or an iPhone 15 cover"/>
    <button>Search</button>
    {ask&&<button type="button" disabled={!query.trim()} onClick={()=>run(()=>find(true))}>Ask AI</button>}
    <button type="button" className="osAlt" onClick={()=>{setResults(null);setQuery('');run(refresh)}}>Refresh</button>
   </form>
   {ask&&<small>Ask AI sends your request and matching products to your configured model. <button className="osLink" onClick={settings}>AI settings</button></small>}
   <div role="status">{busy?'Checking Orbit Store…':notice}</div>
   <div className={pending?"osLayout osPending":"osLayout"}><div className="osProducts">{visible.map(p=>
    <article key={p.sku}><svg viewBox="0 0 48 48" aria-hidden="true"><path d={shapes[p.kind]}/></svg>
    <strong>{p.name}</strong><small>{p.fit}</small><div className="osRow"><b>{money(p.price)}</b>
    <button disabled={!p.stock||qty(cart,p)>=Math.min(5,p.stock)} onClick={()=>{
      if(!cart){pick(p);say('Continue as guest or sign in to add '+p.name);panel.current.querySelector('input[name=handle]')?.focus()}
      else run(()=>change(p,qty(cart,p)+1))
    }}>{!p.stock?'Sold out':qty(cart,p)?'Add +1':'Add'}</button></div></article>)}</div>
   <div className="osCart"><strong>Shopping cart {cart&&'· '+cart.handle}</strong>
   <small>Fictional orders only. Use a new demo password. Data can reset on restart.</small>
   {!cart?<form onSubmit={login}>
     {pending&&<p>{pending.name} · {money(pending.price)}</p>}
     <button type="button" disabled={busy} onClick={()=>run(async()=>{
       const data=await call('/auth/guest',{},null)
       sessionStorage.setItem(session,data.token)
       window.dispatchEvent(new Event('orbit-account'))
       window.dispatchEvent(new Event('rn-session'))
     })}>Continue as guest</button>
     <button type="button" onClick={()=>window.dispatchEvent(new Event('rn-login'))}>Google sign-in options</button>
     <label>Username<input name="handle" autoComplete="username" required pattern="[a-z0-9_]{3,24}" title="3–24 lowercase letters, numbers or underscores"/></label>
     <label>Password<input name="password" type="password" required minLength={10} maxLength={100} placeholder="At least 10 characters" autoComplete={register?'new-password':'current-password'}/></label>
     <button>{register?'Create demo account':'Sign in'}</button>
     <button className="osLink" type="button" onClick={()=>create(!register)}>{register?'Already registered? Sign in':'Create an account'}</button>
   </form>:<>
    <button className="osLink" onClick={()=>run(async()=>{try{await call('/logout',{})}finally{forget();pick(null)}})}>Sign out</button>
    {pending&&<div><small>{pending.fit}</small><button disabled={qty(cart,pending)>=5} onClick={()=>run(()=>change(pending,qty(cart,pending)+1))}>Add {pending.name} · {money(pending.price)}</button><button className="osLink" onClick={()=>pick(null)}>Cancel</button></div>}
    {!cart.items.length&&<p>Your cart is empty.</p>}
    {cart.items.map(i=><div className="osItem" key={i.sku}>{i.name}<small>{i.fit}</small><div className="osRow">
     <button aria-label={'Decrease '+i.name} onClick={()=>run(()=>change(i,i.qty-1))}>−</button>{i.qty}
     <button aria-label={'Increase '+i.name} disabled={i.qty>=5} onClick={()=>run(()=>change(i,i.qty+1))}>+</button>
     <b>{money(i.price*i.qty)}</b><button className="osLink" onClick={()=>run(()=>change(i,0))}>Remove</button></div></div>)}
    {!!cart.total&&<><p>Total · <b>{money(cart.total)}</b></p>
    {!review?<button onClick={()=>setReview(true)}>Review pickup</button>:<form onSubmit={checkout}>
      <label>Orbit pickup store<select name="location">{['Madhapur','Jubilee Hills','Kondapur'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Next day pickup (IST)<select name="slot"><option>10 am – 1 pm</option><option>2 pm – 6 pm</option></select></label>
      <button>Place demo order · {money(cart.total)}</button>
      <button type="button" className="osLink" onClick={()=>setReview(false)}>Cancel</button>
    </form>}</>}
    {!!cart.orders.length&&<div><b>Recent pickups</b>{cart.orders.map(o=><div className="osItem" key={o.id}>{o.id} · {money(o.total)}<small>{o.items.map(i=>i.qty+' × '+i.name).join(', ')}<br/>{o.location} · {o.date} · {o.slot}</small></div>)}</div>}
   </>}</div></div>
  </fieldset>}
 </div>
}
