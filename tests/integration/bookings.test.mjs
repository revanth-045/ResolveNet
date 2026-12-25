import {test} from 'node:test'
import assert from 'node:assert/strict'
import {approve,reserve} from '../../sites/resolvenet/public/bookings.js'
const form={budget:2000}
const quote={available:true,slots:['tomorrow'],amount:1800,provider:'central'}
const plan={request:{model:'Orbit Pro 16'},quotes:[quote],pickup:{...quote,amount:199,provider:'courier'}}
const start=()=>approve(plan,form,'central','tomorrow',true)
const hosts={central:'http://localhost:3006',courier:'http://localhost:3005'}
const noop=()=>{}
test('approval, available time and budget required',()=>{
  assert.throws(()=>approve(plan,form,'central','tomorrow',false))
  assert.throws(()=>approve(plan,form,'central','today',true))
  assert.throws(()=>approve(plan,{budget:1900},'central','tomorrow',true))
})
test('lost acknowledgement and status outage resume without duplicate writes',async()=>{
  const order=start()
  let writes=0,offline=true
  const send=async(url,opts)=>{
    const provider=url.includes('3006')?'central':'courier'
    if(opts.method==='POST'){writes++;throw Error('response lost')}
    if(offline)throw Error('offline')
    const {body}=order.steps.find(s=>s.provider===provider)
    return Response.json({...body,status:'confirmed',provider,confirmation:'TEST'})
  }
  await assert.rejects(reserve(order,hosts,noop,noop,send))
  assert.equal(writes,1)
  offline=false
  await reserve(order,hosts,noop,noop,send)
  assert.equal(writes,2)
  assert.ok(order.steps.every(s=>s.receipt))
})
test('mismatched receipt blocks pickup',async()=>{
  const order=start()
  let count=0
  await assert.rejects(reserve(order,hosts,noop,noop,async()=>{count++;return Response.json({amount:1})}))
  assert.equal(count,2)
  assert.ok(!order.steps[1].started)
})
import {release} from '../../sites/resolvenet/public/bookings.js'
test('partial booking cancellation requires approval and verified decline',async()=>{
  const o=start()
  o.steps[0].receipt={confirmation:'demo'}
  await assert.rejects(release(o,hosts,noop,noop,true,noop),/declined/)
  o.steps[1].rejected=true
  await assert.rejects(release(o,hosts,noop,noop,false,noop),/declined/)
  await release(o,hosts,noop,noop,true,async()=>Response.json({provider:'central',reference:o.steps[0].body.reference,status:'cancelled'}))
  assert.ok(o.steps[0].cancelled)
})
