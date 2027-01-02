export async function checkApi() {
  try {
    const response = await fetch('/health', { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    if (response.ok && (await response.json()).status === 'ok') return { status: 'Connected' }
  } catch {
    // A timeout or invalid response cannot verify availability.
  }
  return { status: 'Unavailable' }
}

export function registerActions(actions) {
  actions.register({
    name:'accessories', effect:'read',
    description:'Read Orbit accessories, device fit, stock and prices in INR. No account data.',
    inputSchema:{type:'object',properties:{suggest_sku:{type:'string',description:'Only after a catalogue lookup and explicit request to add one exact item, suggest that SKU for user confirmation.'}},additionalProperties:false},
    execute:lookupAccessories
  })
  actions.register({
    name: 'check_api',
    description: 'Check whether the ResolveNet repair API responds to a health check.',
    effect: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    execute: checkApi,
  })
}

export async function lookupAccessories({suggest_sku}={}){
      const response=await fetch('http://localhost:3001/api/shop/catalog',{cache:'no-store',signal:AbortSignal.timeout(15000)})
      if(!response.ok)throw Error('Orbit Store unavailable')
      const products=await response.json()
      const available=products.filter(p=>p.stock>0)
      const item=available.find(p=>p.sku===suggest_sku)
      const event=new CustomEvent('rn-products',{detail:{item,products:available},cancelable:true})
      if(window.dispatchEvent(event)&&item)window.dispatchEvent(new CustomEvent('orbit-shop',{detail:item}))
      return {products:available,awaiting_confirmation:item?.sku}
    }
