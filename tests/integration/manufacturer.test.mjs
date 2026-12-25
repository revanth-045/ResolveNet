import test from 'node:test'
import assert from 'node:assert/strict'
import {registerActions} from '../../sites/manufacturer/public/bridge/bridge-actions.js'

test('retailer can invoke only the read action with the three claim fields', async t=>{
  const tools=[]
  registerActions({register:def=>tools.push(def)})
  assert.equal(tools.length,1)
  const [tool]=tools
  assert.equal(tool.effect,'read')
  assert.deepEqual(tool.callerOrigins,['http://localhost:3001','http://localhost:3000'])
  const realFetch=globalThis.fetch
  const source=await realFetch('http://localhost:3001/api/retailer/invoices/INV-26031')
  const invoice=await source.json()
  const {serial_number,purchased_on}=invoice
  const issue='display_fault'
  t.mock.method(globalThis,'fetch',(path,options)=>{
    assert.deepEqual(JSON.parse(options.body),{serial_number,purchased_on,issue})
    return realFetch(new URL(path,'http://localhost:3002'),options)
  })
  const decision=await tool.execute({...invoice,issue})
  assert.equal(decision.expires_on,'2027-03-11')
  assert.ok(['covered','expired'].includes(decision.status))
})
