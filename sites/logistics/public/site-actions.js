export async function api(path, body) {
  const response=await fetch('/api/'+path,{method:body?'POST':'GET',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(16000)})
  if(!response.ok) throw Error('Provider could not verify this request ('+response.status+').')
  return response.json()
}
const request={type:'object',additionalProperties:false,required:['model','issue','covered'],properties:{
  model:{type:'string',enum:['Orbit Air 14','Orbit Pro 16']},
  issue:{type:'string',enum:['display_fault','accidental_damage','liquid_damage']},
  covered:{type:'boolean',description:'Verified warranty decision'}
}}
export const quote={name:'quote',description:'Read current availability, dates, duration and fee in INR.',effect:'read',inputSchema:request,execute:data=>api('quote',data)}
export function registerActions(actions){
  actions.register(quote)
  actions.register({name:'lookup',description:'Check an existing demo reservation by UUID.',effect:'read',
    inputSchema:{type:'object',properties:{reference:{type:'string'}},required:['reference'],additionalProperties:false},
    execute:({reference})=>api('bookings/'+encodeURIComponent(reference))})
}
