import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkCoverage} from '../public/site-actions.js'

test('manufacturer fails closed on a service error', async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('',{status:503}))
  await assert.rejects(checkCoverage({}),/Unable to verify/)
})
