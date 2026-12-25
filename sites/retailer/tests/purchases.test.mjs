import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import {JSDOM} from 'jsdom'

test('invoice browsing survives a failed assistant and retries the selected invoice', async t => {
  const html = await readFile('dist/index.html','utf8')
  const {window} = new JSDOM(html,{runScripts:'outside-only',url:'http://localhost:3001/'})
  t.after(()=>window.close())
  const doc = window.document
  const items = ['First','Second'].map((model,i)=>({
    model,id:i,invoice_id:'INV-0000'+i,purchased_on:'2026-03-12'
  }))
  const calls = []
  window.loadAssistant = async () => {throw Error('offline')}
  window.loadPurchases = async () => ({
    getProducts: async () => items,
    getInvoice: async ({invoice_id}) => {
      calls.push(invoice_id)
      if (calls.length===2) throw Error('interrupted')
      return {...items.find(p=>p.invoice_id===invoice_id),id:invoice_id,amount_paise:500}
    }
  })
  const entry = doc.querySelector('script[type=module]').getAttribute('src')
  window.eval(await readFile('dist'+entry,'utf8'))
  async function waitFor(text) {
    for(let i=0;i<100;i++) {
      if(doc.body.textContent.includes(text)) return
      await delay(10)
    }
    assert.fail(doc.body.textContent)
  }
  await waitFor('Assistant unavailable')
  await waitFor('INV-00000')
  doc.querySelectorAll('.grid button')[1].click()
  await waitFor('Retry')
  doc.querySelector('section button').click()
  await waitFor('Total paid')
  assert.equal(doc.querySelector('section code').textContent,'INV-00001')
  assert.deepEqual(calls,['INV-00000','INV-00001','INV-00001'])
})
