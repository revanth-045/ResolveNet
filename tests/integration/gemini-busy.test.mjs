import test from 'node:test'
import assert from 'node:assert/strict'
import {LlmClient} from '../../sites/resolvenet/public/runtime/llm.js'

const client=new LlmClient({baseUrl:'https://generativelanguage.googleapis.com/v1beta/openai',apiKey:'test'})
const call=signal=>client.chat({model:'gemini-test',messages:[],signal})
test('a busy Gemini request retries once before consuming the stream',async t=>{
 const requests=[]
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   requests.push(opts.body)
   if(requests.length===1)return new Response('',{status:503,headers:{'Retry-After':'0'}})
   return new Response('data: {"choices":[{"delta":{"content":"ready"}}]}\n\ndata: [DONE]\n\n')
 })
 assert.equal((await call()).content,'ready')
 assert.equal(requests.length,2)
 assert.equal(requests[0],requests[1])
})
for(const [status,delay,count] of [[503,0,2],[503,60,1],[401,0,1],[429,0,1]]){
 test('HTTP '+status+' delay '+delay+' limits requests to '+count,async t=>{
   const fetch=t.mock.method(globalThis,'fetch',async()=>new Response('',{status,headers:{'Retry-After':String(delay)}}))
   await assert.rejects(call())
   assert.equal(fetch.mock.callCount(),count)
 })
}
