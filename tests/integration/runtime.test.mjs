import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { AgentNetwork, ActionRegistry, TraceBus } from '../../sites/resolvenet/public/runtime/index.js'
import { runAgent } from '../../sites/resolvenet/public/runtime/runner.js'
import { registerActions } from '../../sites/resolvenet/public/site-actions.js'

const getJson = async name => JSON.parse(await readFile(new URL('../../sites/resolvenet/public/' + name, import.meta.url)))

test('repair assistant sends the health result back to the model', async t => {
  const manifest = await getJson('agent-manifest.json')
  const entry = manifest.networks[0]
  const network = new AgentNetwork(await getJson(entry.hocon), entry.name)
  const actions = new ActionRegistry()
  const base = 'http://localhost:5173'
  registerActions({register: def => actions.register({base, network: entry.name}, def)})
  const health = t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, '/health')
    return Response.json({ status: 'ok' })
  })
  let calls = 0
  const llm = { async chat({tools, messages}) {
    if (++calls === 1) {
      assert.ok(tools.some(tool => tool.function.name === 'website_check_api'))
      return {content: '', toolCalls: [{id:'check', type:'function', function:{name:'website_check_api', arguments:'{}'}}]}
    }
    const result = messages.find(message => message.role === 'tool')
    assert.match(result.content, /Connected/)
    return {content: 'API connected', toolCalls: []}
  }}
  const ctx = { network, manifest, actions, baseOrigin:base, displayOrigin:'localhost:5173',
    trace:new TraceBus(), isTop:true, frontMan:network.findFrontMan(), history:[], llm }
  const result = await runAgent(ctx, ctx.frontMan, 'Is the API online?', null, [])
  assert.equal(result.text, 'API connected')
  assert.equal(health.mock.callCount(), 1)
  assert.equal(calls, 2)
})
