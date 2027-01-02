import {useEffect,useRef,useState} from 'react'
import {search} from '../../shop/search.mjs'
import './chat.css'

const paths={
 chat:'M21 11a9 9 0 0 1-9 9H4l1-3a9 9 0 1 1 16-6 M8 11h.1m3.9 0h.1m3.9 0h.1',
 gear:'M10 2h4l.6 2.4 2 .9 2.2-1.1 2 3.5-1.8 1.8v4.8l1.8 1.8-2 3.5-2.2-1-2 .9L14 22h-4l-.6-2.5-2-.9-2.2 1-2-3.5L5 14.3V9.5L3.2 7.7l2-3.5 2.2 1.1 2-.9Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
 back:'M20 12H4m7-7-7 7 7 7',down:'M5 9l7 7 7-7',expand:'M4 10V4h6m4 16h6v-6M4 4l6 6m10 10-6-6',shrink:'M10 4v6H4m10 10v-6h6M4 4l6 6m10 10-6-6'
}
function Icon({name}){return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>}
function Settings({engine,close}){
 const [choices,list]=useState([]),[name,pick]=useState(''),[key,enter]=useState(''),[note,tell]=useState(''),[busy,wait]=useState(false)
 const provider=choices.find(p=>p.name===name)
 const active=engine.current?.top?.llm?.baseUrl
 useEffect(()=>{window.loadAgentModule('/runtime/ui.js').then(({API_KEY_PROVIDERS:all})=>{
   list(all);pick(engine.current?.byokKey && all.find(p=>p.router===active)?.name||'Google AI Studio')
 }).catch(()=>tell('Could not load providers. Refresh and retry.'))},[active])
 async function save(e){
   e.preventDefault()
   if(!provider||busy)return
   wait(true);tell('Checking your connection…')
   try{
     const {providerForApiKey}=await window.loadAgentModule('/runtime/ui.js')
     const known=providerForApiKey(key.trim())
     if(known&&known!==provider)throw Error('This key belongs to '+known.name+'. Select that provider.')
     const response=await fetch(provider.router+'/models',{headers:{Authorization:'Bearer '+key.trim()},signal:AbortSignal.timeout(12000),redirect:'error',cache:'no-store'})
     if(!response.ok)throw Error(response.status===429?'Provider busy or quota reached. Retry later.':'Could not verify this key ('+response.status+'). Check your key and provider.')
     const models=(await response.json()).data?.map(m=>m.id)||[]
     const model=active===provider.router&&engine.current.modelOverride||provider.model
     const match=models.find(m=>m===model)||models.find(m=>m.replace(/^models\//,'')===model.replace(/^models\//,''))
     if(!match)throw Error('This key does not list '+model+'. Check your model access.')
     const store=await window.loadAgentModule('/runtime/byok.js')
     const old=store.getSelectedByokProfile()
     const {profile}=store.upsertByokProfile({id:old?.router===provider.router?old.id:undefined,name,router:provider.router,key:key.trim(),model:match})
     if(!profile)throw Error('Could not save this key.')
     store.saveTabByokSetup(profile)
     sessionStorage.setItem('rn-return-chat','1')
     location.reload()
   }catch(error){tell(error.name==='Error'?error.message:'Connection unavailable. Check your network and try again.');wait(false)}
 }
 return <form className="rn-config" onSubmit={save}>
 <label>Provider<select disabled={busy} value={name} onChange={e=>{pick(e.target.value);enter('');tell('')}}>{choices.map(p=><option key={p.name}>{p.name}</option>)}</select></label>
 <label>API key<input type="password" autoComplete="off" required disabled={busy} placeholder={active===provider?.router&&engine.current?.byokKey?'Enter a replacement key':'Paste your API key'} value={key} onChange={e=>enter(e.target.value)}/></label>
 <small>Saved in this browser. Your key goes to the selected provider. Requests may use API quota.</small>
 {provider&&<a href={provider.keyUrl} target="_blank" rel="noreferrer">Get a {name} key ↗</a>}
 <p role="status">{note}</p>
 <small>Saving reloads the page and starts a fresh chat.</small>
 <button disabled={busy||!provider||!key.trim()} className="primary">{busy?'Checking…':'Save & return to chat'}</button>
 <button type="button" disabled={busy} onClick={close}>Back to chat</button></form>
}

export default function Chat({engine,connected,ai,repair,stage}){
 const [open,show]=useState(()=>{try{return sessionStorage.getItem('rn-return-chat')==='1'}catch{return false}})
 const [wide,expand]=useState(false),[config,settings]=useState(false)
 const host=useRef(),launcher=useRef()
 useEffect(()=>{
   try{sessionStorage.removeItem('rn-return-chat')}catch{}
   const reveal=()=>{settings(true);show(true)}
   const hide=()=>show(false)
   window.addEventListener('rn-config',reveal)
   window.addEventListener('orbit-shop',hide)
   return ()=>{window.removeEventListener('rn-config',reveal);window.removeEventListener('orbit-shop',hide)}
 },[])
 useEffect(()=>{
   const root=host.current
   function cards(e){
     const msgs=root.querySelector('#ns-msgs')
     if(!msgs)return
     const question=[...msgs.querySelectorAll('.user')].at(-1)?.textContent||''
     const items=e.detail.item?[e.detail.item]:search(e.detail.products,question).slice(0,3)
     const group=document.createElement('div')
     group.className='rn-stock'
     group.textContent=items.length?'✓ Checked Orbit Store':'No matching items in stock.'
     for(const item of items){
       const row=document.createElement('div'),label=document.createElement('strong'),button=document.createElement('button')
       label.textContent=item.name+' · ₹'+item.price.toLocaleString('en-IN')
       button.textContent='Add to cart'
       button.onclick=()=>window.dispatchEvent(new CustomEvent('orbit-shop',{detail:item}))
       row.append(label,button);group.append(row)
     }
     msgs.append(group);msgs.scrollTop=msgs.scrollHeight
     e.preventDefault()
   }
   window.addEventListener('rn-products',cards)
   const observer=new MutationObserver(()=>{const m=root.querySelector('#ns-msgs');if(m)m.scrollTop=m.scrollHeight})
   observer.observe(root,{childList:true,subtree:true,characterData:true})
   return ()=>{observer.disconnect();window.removeEventListener('rn-products',cards)}
 },[])
 useEffect(()=>{
   if(open&&!config){
     const m=host.current.querySelector('#ns-msgs')
     if(m)m.scrollTop=m.scrollHeight
   }
 },[open,config,wide])
 function minimize(){show(false);requestAnimationFrame(()=>launcher.current?.focus())}
 function control(icon,label,fn){return <button type="button" title={label} aria-label={label} onClick={fn}><Icon name={icon}/></button>}
 return <>
 <button ref={launcher} className="rn-launch" hidden={open} aria-label="Open ResolveNet chat" aria-expanded={open} onClick={()=>show(true)}><Icon name="chat"/></button>
 <section className={'rn-chat'+(wide?' wide':'')} hidden={!open} aria-label="ResolveNet chat" onKeyDown={e=>{if(e.key==='Escape')config?settings(false):minimize()}}>
 <div className="rn-top">
 {config?control('back','Back to conversation',()=>settings(false)):<span>∿</span>}
 <div><strong>{config?'Chat settings':'ResolveNet'}</strong><small>{connected?'AI configured':'Guided mode'}</small></div>
 {!config&&control('gear','API key settings',()=>settings(true))}
 {control(wide?'shrink':'expand',wide?'Restore chat':'Expand chat',()=>expand(!wide))}
 {control('down','Minimize chat',minimize)}
 </div>
 {config&&<Settings engine={engine} close={()=>settings(false)}/>}
 <div className="rn-body" hidden={config}>
 {!connected&&<div className="rn-tip">{ai.startsWith('Chat unavailable')?ai:'Search accessories here. For AI replies, connect a provider.'} <button onClick={()=>settings(true)}>Set up AI</button></div>}
 <div id="agent-app" ref={host}/>
 <div className="rn-foot"><button onClick={()=>{show(false);repair(host.current.querySelector('#ns-input')?.value||'')}}>{['Review repair request','View repair quotes','Review booking','View booking'][stage]}</button>
 <button onClick={()=>window.dispatchEvent(new CustomEvent('orbit-shop'))}>Orbit Store ↗</button></div>
 </div></section></>
}
