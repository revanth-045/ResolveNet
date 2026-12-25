import {ranked} from './planner.js'

export function approve(plan,form,provider,windowId,consent){
  const repair=ranked(plan,form.budget,form.priority).find(q=>q.provider===provider)
  if(!consent || !repair || !plan.pickup.slots.includes(windowId) || !Number.isSafeInteger(form.budget))
    throw Error('Please review the available plan and approve its total.')
  const make=(q,slot)=>({provider:q.provider,body:{reference:crypto.randomUUID(),
    request:plan.request,amount:q.amount,slot,approved:true}})
  return {model:plan.request.model,total:repair.amount+plan.pickup.amount,
    steps:[make(repair,repair.slots[0]),make(plan.pickup,windowId)]}
}

export async function reserve(order,origins,persist,log,send=fetch){
  // Persist before each write. Resume by checking the same reference first.
  for(const step of order.steps){
    if(step.receipt)continue
    const {provider,body}=step
    if(!Object.hasOwn(origins,provider))throw Error('Provider outside the approved directory.')
    const endpoint=origins[provider]+'/api/bookings'
    const verify=async()=>{
      const r=await send(endpoint+'/'+body.reference,{cache:'no-store',signal:AbortSignal.timeout(5000)})
      if(r.status===404)return null
      if(!r.ok)throw Error('Status unavailable')
      const row=await r.json()
      if(row.reference!==body.reference||row.provider!==provider||row.amount!==body.amount||
        row.slot!==body.slot||row.status!=='confirmed'||!row.confirmation)throw Error('Receipt mismatch')
      return row
    }
    try{
      let row=step.started?await verify():null
      if(!row){
        step.started=true
        persist(order)
        log(provider,'Sending approved reservation')
        const response=await send(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify(body),signal:AbortSignal.timeout(7000)}).catch(()=>null)
        row=await verify()
        if(!row&&response?.status===409){
          step.rejected=true
          persist(order)
          throw Error('Quote changed')
        }
      }
      if(!row)throw Error('Awaiting verification')
      step.receipt=row
      persist(order)
      log(provider,'Confirmed · '+row.confirmation)
    }catch{
      log(provider,step.rejected?'Quote expired':'Status not verified')
      throw Error(step.rejected?'Provider declined the quote. Review confirmed reservations before replanning.':'Confirmation interrupted. Resume to check the original reference before retrying.')
    }
  }
  return order
}

export async function release(order,origins,persist,log,approved,send=fetch){
  const [repair,pickup]=order.steps
  if(!approved||!repair.receipt||!pickup.rejected||pickup.receipt||!Object.hasOwn(origins,repair.provider))
    throw Error('Only a confirmed repair with declined pickup can be released.')
  const ref=repair.body.reference
  const result=await send(origins[repair.provider]+'/api/bookings/'+ref+'/cancel',{
    method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(7000),
    body:JSON.stringify({approved:true,confirmation:repair.receipt.confirmation})
  })
  const row=await result.json()
  if(!result.ok||row.reference!==ref||row.provider!==repair.provider||row.status!=='cancelled')
    throw Error('Cancellation unverified. Retry with the same reference.')
  repair.cancelled=true
  persist(order)
  log(repair.provider,'Repair cancelled')
}
