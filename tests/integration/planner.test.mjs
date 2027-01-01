import {test} from 'node:test'
import assert from 'node:assert/strict'
import {planRepair,ranked,parseGoal} from '../../sites/resolvenet/public/planner.js'
const form={consent:true,invoice:'INV-24018',issue:'display_fault',budget:3000,priority:'cost'}
const noop=()=>{}
async function peer(name,action,data){
  if(name==='retailer')return {model:'Orbit Pro 16',serial_number:'ABC',purchased_on:'2024-01-18'}
  if(name==='manufacturer')return {status:'expired',covered:false}
  assert.deepEqual(Object.keys(data).sort(),['covered','issue','model'])
  return {provider:name,available:true,days:name==='east'?1:3,amount:{east:3200,west:2450,courier:199,central:1800}[name],slots:['tomorrow']}
}
test('goal extraction',()=>assert.deepEqual(parseGoal('Fastest Pro 16 screen repair under ₹3,000'),{invoice:'INV-24018',issue:'display_fault',budget:3000,priority:'speed'}))
test('ranking accounts for pickup, optional providers and speed',async()=>{
  const p=await planRepair({...form,extra:true},peer,noop)
  assert.equal(ranked(p,1998,'cost').length,0)
  assert.equal(ranked(p,1999,'cost')[0].provider,'central')
  assert.equal(ranked(p,4000,'speed')[0].provider,'east')
})
test('consent gates all network access',async()=>{
  let called=false
  await assert.rejects(planRepair({...form,consent:false},()=>{called=true},noop))
  assert.equal(called,false)
})
test('unavailable center is retried once and skipped',async()=>{
  let retries=0
  const plan=await planRepair(form,async(...args)=>{if(args[0]==='east'){retries++;throw Error()}return peer(...args)},noop)
  assert.equal(retries,2)
  assert.equal(ranked(plan,5000,'speed')[0].provider,'west')
})
test('no plan without a pickup provider',async()=>{
  await assert.rejects(planRepair(form,async(...args)=>args[0]==='courier'?{}:peer(...args),noop),/pickup/)
})

import {liveRouter,interpret,cleanGoal,objectFrom} from '../../sites/resolvenet/public/intelligence.js'
const fake=chat=>({byokKey:true,modelOverride:'test',top:{llm:{chat}}})
test('ambiguous and untrusted values need clarification',()=>{
  assert.equal(parseGoal('broken screen').issue,'')
  assert.deepEqual(cleanGoal({device:'fake',issue:'constructor',budget:-1}),{invoice:'',issue:'',budget:'',priority:'speed'})
  assert.throws(()=>objectFrom('[]'))
})
test('follow-up receives the earlier goal and returns validated fields',async()=>{
  const previous={device:'Orbit Pro 16',issue:'display_fault',budget:1000,priority:'cost'}
  const engine=fake(({messages})=>{
    assert.deepEqual(JSON.parse(messages[1].content).previous,previous)
    return {content:JSON.stringify({...previous,budget:3000})}
  })
  const {consent,...expected}=form
  assert.deepEqual(await interpret(engine,'raise budget to 3000',previous),expected)
})
test('live routing shares coverage and totals without identifiers',async()=>{
  const rounds=[]
  const route=liveRouter(fake(({tools,messages})=>{
    assert.doesNotMatch(JSON.stringify(messages),/INV-|ABC/)
    const ctx=JSON.parse(messages[1].content)
    rounds.push(ctx)
    return {toolCalls:(ctx.eligible.includes('courier')?[{function:{name:'courier'}}]:tools)}
  }),noop)
  const plan=await planRepair(form,peer,noop,route)
  assert.equal(plan.mode,'live')
  assert.equal(rounds[3].coverage,'expired')
  assert.equal(rounds[3].returned[0].amount,199)
  await assert.rejects(route(['east'],{}),/limit/)
})
test('unauthorized tool requests or provider errors trigger guided reads only',async()=>{
  for(const chat of [()=>({toolCalls:[{function:{name:'reserve'}}]}),()=>{throw Error('503 secret')} ]){
    const logs=[]
    const result=await planRepair(form,peer,(_,s)=>logs.push(s),liveRouter(fake(chat),noop))
    assert.equal(result.mode,'fallback')
    assert.doesNotMatch(logs.join(' '),/secret/)
    assert.equal(ranked(result,3000,'cost')[0].provider,'west')
  }
})
test('guided parser understands negation and rupee shorthand',()=>{
  assert.equal(parseGoal('screen stopped working, no physical damage').issue,'display_fault')
  assert.equal(parseGoal('screen without any liquid damage').issue,'display_fault')
  assert.equal(parseGoal('under 2k').budget,2000)
  assert.equal(parseGoal('budget ₹2.5K').budget,2500)
  assert.equal(parseGoal('under ₹2,000.50').budget,'')
  assert.equal(parseGoal('pickup in the afternoon').window,'afternoon')
})
import {discover} from '../../sites/resolvenet/public/directory.js'
test('trusted discovery filters missing capabilities and ignores unknown sites',async()=>{
  const visited=[]
  const send=async url=>{
    visited.push(url)
    if(url.startsWith('/'))return Response.json({allowed_peers:['http://localhost:3003','http://localhost:3005']})
    if(url.endsWith('network.json'))return Response.json({tools:[{name:'website_quote',toolbox:'website_quote'}]})
    return Response.json({networks:[{name:'courier',hocon:'./courier.network.json'}],actions:{agentTools:['quote']}})
  }
  assert.deepEqual(await discover(['east','courier','west','unknown'],noop,send),['courier'])
  assert.equal(visited.length,4)
  const plan=await planRepair(form,peer,noop,null,async()=>['west','courier'])
  assert.equal(plan.quotes[0].available,false)
})
test('preapproved backup only gets data when standard quotes fail',async()=>{
  for(const budget of [2000,3000]){
    const calls=[]
    const plan=await planRepair({...form,budget,backup:true},async(...args)=>{calls.push(args[0]);return peer(...args)},noop)
    assert.equal(calls.includes('central'),budget===2000)
    assert.equal(ranked(plan,budget,'cost')[0].provider,budget===2000?'central':'west')
  }
})
import {loadPublishedRepairs,repairSites,names} from '../../sites/resolvenet/public/directory.js'
test('new optional repair links require trust, a role label and network membership',async()=>{
  const link='http://localhost:3021/other_shop',blocked='http://localhost:3022/unknown'
  await loadPublishedRepairs(async path=>Response.json(path.includes('manifest')?
    {allowed_peers:['http://localhost:3021']}:
    {tools:[{name:'repair_assistant',tools:[link,blocked]}],link_labels:{[link]:'repair: Other Shop',[blocked]:'repair: Untrusted'}}))
  assert.equal(names.other_shop,'Other Shop')
  assert.ok(repairSites(true).includes('other_shop'))
  assert.ok(!repairSites(false).includes('other_shop'))
  assert.ok(!repairSites(true).includes('unknown'))
})
test('discovery retries transient courier errors while still enforcing the published toolbox',async()=>{
  let attempts=0
  const send=async url=>{
    if(url.startsWith('/'))return Response.json({allowed_peers:['http://localhost:3005']})
    if(url.endsWith('network.json'))return Response.json({tools:[{name:'website_quote',toolbox:'website_quote'}]})
    if(++attempts===1)throw Error('timeout')
    return Response.json({networks:[{name:'courier',hocon:'./courier.network.json'}],actions:{agentTools:['quote']}})
  }
  assert.deepEqual(await discover(['courier'],noop,send),['courier'])
  assert.equal(attempts,2)
})
