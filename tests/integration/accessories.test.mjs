import test from 'node:test'
import assert from 'node:assert/strict'
import {search} from '../../sites/shop/search.mjs'
import {registerActions} from '../../sites/resolvenet/public/site-actions.js'
const inventory=[
 {sku:'a',name:'Wired earphones',kind:'audio',price:649,stock:2},
 {sku:'b',name:'Wireless earphones',kind:'audio',price:1299,stock:2},
 {sku:'c',name:'Screen guard',kind:'glass',price:349,stock:2,fit:'Galaxy S23 Ultra'},
 {sku:'d',name:'Clear cover',kind:'cover',price:399,stock:2,fit:'iPhone 15'},
 {sku:'e',name:'Sold out',kind:'cover',price:299,stock:0,fit:'iPhone 15'}
]
test('search respects stock, budgets, phone models and wired vs wireless',()=>{
 for(const [q,ids] of [['earphones under ₹1,000',['a']],['add wireless earphones',['b']],['iphone 15 pro cover',[]],['iphone 15 phone cover',['d']],['s23 ultra screen gaurd',['c']],['wired earphones under 649',[]]])
    assert.deepEqual(search(inventory,q).map(p=>p.sku),ids)
})
test('chat reads retailer inventory without credentials, proposes only an available SKU and cannot order', async t=>{
 const defs={}
 registerActions({register:def=>{defs[def.name]=def}})
 const fn=defs.accessories
 assert.equal(fn.effect,'read')
 const old=globalThis.window
 globalThis.window=new EventTarget()
 t.after(()=>{globalThis.window=old})
 let proposal
 window.addEventListener('orbit-shop',e=>{proposal=e.detail})
 t.mock.method(globalThis,'fetch',async (url,options)=>{
   assert.equal(url,'http://localhost:3001/api/shop/catalog')
   assert.equal(options.headers,undefined)
   assert.equal(options.method,undefined)
   return Response.json(inventory)
 })
 assert.equal((await fn.execute({})).products.length,4)
 await fn.execute({suggest_sku:'e'})
 assert.ok(!proposal)
 await fn.execute({suggest_sku:'c'})
 assert.equal(proposal.sku,'c')
})
