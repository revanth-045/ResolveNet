import {Engine} from './runtime/index.js'

const peer = 'http://localhost:3002'
function call(name, args) {
  return {content:'',toolCalls:[{id:name,type:'function',function:{name,arguments:JSON.stringify(args)}}]}
}
function receipt(value) {
  const parsed = JSON.parse(value)
  if (parsed.status !== 'succeeded') throw Error('Action unavailable')
  return parsed.result
}

// The guided flow uses real nsDeploy tool dispatch, consent and cross-origin
// transport. Only model decisions are scripted, so no credentials are needed.
export async function verifyPurchase(invoice, issue) {
  const claim = {serial_number:invoice.serial_number,purchased_on:invoice.purchased_on,issue}
  const request = JSON.stringify(claim)
  class GuidedEngine extends Engine {
    async _compile(base, manifest, entry, options) {
      const compiled = await super._compile(base, manifest, entry, options)
      const manufacturer = new URL(base).origin === peer
      compiled.llm = {chat:async ({messages,tools})=>{
        const results=messages.filter(m=>m.role==='tool').map(m=>m.content)
        if (manufacturer) {
          if (!results.length) {
            if (!tools.some(t=>t.function.name==='website_check_coverage')) throw Error('Warranty tool unavailable')
            const incoming = messages.find(m=>m.role==='user')?.content
            if (incoming !== request) throw Error('Unexpected handoff data')
            return call('website_check_coverage', JSON.parse(incoming))
          }
          return {content:JSON.stringify(receipt(results[0])), toolCalls:[]}
        }
        if (!results.length) return call('website_get_invoice',{invoice_id:invoice.id,include_serial:true})
        const verified=receipt(results[0])
        if (verified.serial_number!==claim.serial_number || verified.purchased_on!==claim.purchased_on) {
          throw Error('Invoice changed')
        }
        if (results.length===1) return call('manufacturer',{request})
        const response=JSON.parse(results[1])
        return {content:response.text,toolCalls:[]}
      }}
      return compiled
    }
  }
  const engine=new GuidedEngine({originUrl:location.origin})
  // The button authorizes just the displayed fields for this single call.
  engine.onConsent=info=>info.peerOrigin===new URL(peer).host && info.requestText===request?'allow':'decline'
  const result=JSON.parse(await engine.run('Verify the selected invoice with Orbit Care.'))
  if (!['covered','excluded','expired','review','unverified'].includes(result.status)) throw Error('Unknown result')
  return result
}
