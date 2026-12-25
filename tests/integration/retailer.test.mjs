import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { AgentNetwork, ActionRegistry, TraceBus } from '../../sites/retailer/public/runtime/index.js'
import { runAgent } from '../../sites/retailer/public/runtime/runner.js'
import { registerActions } from '../../sites/retailer/public/site-actions.js'

const getJson = async name => JSON.parse(await readFile(new URL('../../sites/retailer/public/' + name, import.meta.url)))

test('retailer agent finds a laptop and retrieves its invoice through the live API', async t => {
  const manifest = await getJson('agent-manifest.json')
  const entry = manifest.networks[0]
  const network = new AgentNetwork(await getJson(entry.hocon), entry.name)
  const actions = new ActionRegistry()
  const base = 'http://localhost:3001'
  registerActions({register: def => actions.register({base, network: entry.name}, def)})
  const realFetch = globalThis.fetch
  t.mock.method(globalThis, 'fetch', (path, options) => realFetch(new URL(path, base), options))
  const call = (name,args) => ({content:'',toolCalls:[{id:name,type:'function',
    function:{name,arguments:JSON.stringify(args)}}]})
  const llm = { async chat({tools,messages}) {
    const results = messages.filter(m=>m.role==='tool').map(m=>m.content)
    assert.ok(tools.some(t=>t.function.name==='website_get_products'))
    if (!results.length) return call('website_get_products',{})
    assert.match(results[0], /Orbit Air 14/)
    assert.doesNotMatch(results[0], /INV-26040/)
    if (results.length===1) return call('website_get_invoice',{invoice_id:results[0].match(/INV-\d+/)[0]})
    assert.match(results[1], /6299900/)
    assert.doesNotMatch(results[1], /serial_number|OA14-HYD-26031/)
    return {content:'Invoice retrieved',toolCalls:[]}
  }}
  const ctx = { network, manifest, actions, baseOrigin:base, displayOrigin:'localhost:3001',
    trace:new TraceBus(), isTop:true, frontMan:network.findFrontMan(), history:[], llm }
  const result = await runAgent(ctx,ctx.frontMan,'Find my Orbit Air 14 invoice',null,[])
  assert.equal(result.text,'Invoice retrieved')
})

test('invoice action scopes lookups and minimizes returned data', async t => {
  const tools = {}
  registerActions({register: definition => { tools[definition.name] = definition.execute }})
  const realFetch = globalThis.fetch
  t.mock.method(globalThis, 'fetch', (path, options) => realFetch(new URL(path, 'http://localhost:3001'), options))
  const args = {invoice_id:'INV-24018'}
  assert.equal((await tools.get_invoice(args)).serial_number, undefined)
  assert.equal((await tools.get_invoice({...args,include_serial:true})).serial_number, 'OP16-HYD-24018')
  await assert.rejects(tools.get_invoice({invoice_id:'INV-26040'}), /not found/)
  await assert.rejects(tools.get_invoice({invoice_id:'invalid'}), /Invalid invoice/)
})

test('only discovery files are readable from another local site', async () => {
  for (const path of ['/agent-manifest.json','/links.json','/retailer.network.json','/api/retailer/products','/api/retailer/invoices/INV-24018']) {
    const response = await fetch('http://localhost:3001'+path,{headers:{Origin:'http://localhost:3002'}})
    assert.equal(response.status,200)
    assert.equal(response.headers.get('access-control-allow-origin'),path.startsWith('/api/') ? null : '*')
  }
})
