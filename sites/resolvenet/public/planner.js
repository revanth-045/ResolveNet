export const devices={'INV-26031':'Orbit Air 14','INV-24018':'Orbit Pro 16'}
import {names as providers,repairSites} from './directory.js'
export {providers,repairSites}
export {discover} from './directory.js'
export const issues={display_fault:'Display defect',accidental_damage:'Accidental damage',liquid_damage:'Liquid damage',other:'Other / unsure'}

export function parseGoal(text){
  const input=text.toLowerCase().replace(/\b(?:no|without|never|not)(?: any)? (?:physical damage|accidental damage|water damage|liquid damage|cracks?|spills?|dropped|damaged|cracked)\b/g,' ')
  const match=input.match(/(?:₹|rs\.?|inr|under|budget(?: of| to| is)?|within|max(?:imum)?)\s*(?:₹|rs\.?)?\s*([\d,]+(?:\.\d+)?)\s*(k|thousand)?\b/)
  const values={}
  if(match){
    const amount=Number(match[1].replaceAll(',',''))*(match[2]?1000:1)
    values.budget=Number.isSafeInteger(amount)&&amount<=999999?amount:''
  }
  if(/pro\s*16/.test(input)) values.invoice='INV-24018'
  if(/air\s*14/.test(input)) values.invoice='INV-26031'
  if(/spill|water|liquid/.test(input))values.issue='liquid_damage'
  else if(/crack|dropped|accidental damage|physical damage|shattered/.test(input))values.issue='accidental_damage'
  else if(/broken|damaged/.test(input)) values.issue=''
  else if(/display|screen/.test(input))values.issue='display_fault'
  else if(/battery|keyboard|unknown|unsure|other/.test(input)) values.issue='other'
  if(/afternoon/.test(input))values.window='afternoon'
  else if(/morning/.test(input))values.window='morning'
  if(/cheap|lowest|affordable/.test(input)) values.priority='cost'
  else if(/fast|quick|soon/.test(input)) values.priority='speed'
  return values
}

export function ranked(plan,budget,priority){
  const total=q=>q.amount+plan.pickup.amount
  return plan.quotes.filter(q=>q.available && total(q)<=budget).sort((a,b)=>
    priority==='speed'?a.days-b.days||total(a)-total(b):total(a)-total(b)||a.days-b.days)
}

function validateQuote(q,name){
  if(q?.provider!==name||!Number.isSafeInteger(q.amount)||q.amount<0||
     !Number.isSafeInteger(q.days)||q.days<0||typeof q.available!=='boolean'||
     !Array.isArray(q.slots)||!q.slots.every(s=>typeof s==='string'&&s.length>0)||
     (q.available&&!q.slots.length))throw Error('Invalid quote')
  return q
}

export async function planRepair(form,query,log,route=null,discover=null){
  if(!form.consent)throw Error('Review the data sharing notice first.')
  if(!Object.hasOwn(devices,form.invoice)||!Object.hasOwn(issues,form.issue)||!Number.isSafeInteger(form.budget)||form.budget<0)
    throw Error('Choose a device, issue and budget first.')
  const summary={device:devices[form.invoice],issue:form.issue,budget:form.budget,priority:form.priority}
  let mode=route?'live':'guided'
  const choose=async eligible=>{
    if(!route)return eligible
    try{
      const selected=await route([...eligible],{...summary,eligible})
      if(!selected.length||selected.some(k=>!eligible.includes(k)))throw Error('Invalid tool selection.')
      return [...new Set(selected)]
    }catch(error){
      log('model',error.message+' Continuing with guided reads.')
      mode='fallback'
      route=null
      return eligible
    }
  }
  const read=async(peer,action,args)=>{
    for(let attempt=0;attempt<2;attempt++){
      try{
        const result=await query(peer,action,args)
        return action==='quote'?validateQuote(result,peer):result
      }catch{
        if(!attempt)log(peer,'Read failed. Retrying once.')
      }
    }
    throw Error((providers[peer]||peer)+' could not be reached. Try again.')
  }
  await choose(['retailer'])
  log('retailer','Verifying purchase')
  const invoice=await read('retailer','get_invoice',{invoice_id:form.invoice,include_serial:true})
  if(!invoice?.serial_number||!invoice.purchased_on||invoice.model!==devices[form.invoice])throw Error('Invoice mismatch. Select the device again.')
  log('retailer',invoice.model+' verified')
  summary.purchaseVerified=true
  await choose(['manufacturer'])
  const warranty=await read('manufacturer','check_coverage',{serial_number:invoice.serial_number,purchased_on:invoice.purchased_on,issue:form.issue})
  log('manufacturer',warranty.status)
  if(!['covered','expired','excluded'].includes(warranty.status)||warranty.covered!==(warranty.status==='covered')||form.issue==='other')
    throw Error(warranty.reason||'Warranty needs manual review.')
  const request={model:invoice.model,issue:form.issue,covered:warranty.covered}
  const centers=repairSites(form.extra||form.backup)
  summary.coverage=warranty.status
  const active=discover?await discover([...centers,'courier'],log):[...centers,'courier']
  if(!active.includes('courier'))throw Error('Pickup service unavailable. Retry discovery.')
  const unavailable=centers.filter(id=>!active.includes(id))
  const pending=new Set([...centers,'courier'].filter(id=>active.includes(id)))
  const received=Object.fromEntries(unavailable.map(provider=>[provider,{provider,available:false,reason:'Quote capability unavailable'}]))
  const standby=form.backup&&!form.extra?centers.filter(id=>!repairSites(false).includes(id)&&pending.delete(id)):[]
  while(pending.size){
    const batch=await choose([...pending])
    await Promise.all(batch.map(async name=>{
      pending.delete(name)
      received[name]=await getQuote(name)
    }))
    if(!pending.size&&standby.length){
      const pickup=received.courier
      const affordable=pickup?.available&&centers.some(k=>received[k]?.available&&received[k].amount+pickup.amount<=form.budget)
      if(!affordable&&pickup?.available){
        log('validator','No standard quote fits. Checking approved backup.')
        standby.forEach(k=>pending.add(k))
      }else standby.forEach(k=>{received[k]={provider:k,available:false,reason:'Backup not needed'};log(k,'Backup not needed')})
      standby.length=0
    }
    summary.returned=Object.entries(received).map(([provider,q])=>({provider,available:q.available,amount:q.amount}))
  }
  async function getQuote(name){
    log(name,'Checking availability')
    try{
      const q=await read(name,'quote',request)
      log(name,q.available?'Quote received':q.reason)
      return q
    }catch{
      log(name,'No response')
      return {provider:name,available:false,reason:'Provider offline'}
    }
  }
  const results=centers.map(k=>received[k])
  const pickup=received.courier
  if(!pickup.available)throw Error('No verified pickup window. Try again later.')
  const plan={request,warranty,pickup,quotes:results,mode}
  const options=ranked(plan,form.budget,form.priority)
  log('validator',options.length?providers[options[0].provider]+' meets your constraints':'No option within budget')
  return plan
}
