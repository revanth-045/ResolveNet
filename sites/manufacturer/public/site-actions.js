export async function checkCoverage({serial_number, purchased_on, issue}) {
  const response = await fetch('/api/manufacturer/coverage', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({serial_number,purchased_on,issue}), signal:AbortSignal.timeout(16000)
  })
  if (!response.ok) throw Error('Unable to verify the supplied details.')
  return response.json()
}

export const coverageAction = {
  name:'check_coverage', effect:'read',
  description:'Verify a registered device and check demo warranty coverage for the reported issue.',
  inputSchema:{type:'object',additionalProperties:false,
    required:['serial_number','purchased_on','issue'],
    properties:{
      serial_number:{type:'string',description:'Serial on the invoice'},
      purchased_on:{type:'string',description:'Purchase date YYYY-MM-DD'},
      issue:{type:'string',enum:['display_fault','accidental_damage','liquid_damage','other']}
    }},
  execute:checkCoverage
}
export function registerActions(actions) { actions.register(coverageAction) }
