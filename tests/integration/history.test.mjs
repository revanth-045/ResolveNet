import test from 'node:test'
import assert from 'node:assert/strict'
import {save,loadBookings,switchBooking} from '../../sites/resolvenet/src/history.mjs'

test('old unverified booking survives a new request, reload and resume',()=>{
  const first={steps:[{started:true,body:{reference:'old'}},{body:{reference:'pickup'}}]}
  let value=JSON.stringify(first)
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:()=>value,setItem:(key,v)=>{value=v}
  }})
  assert.deepEqual(loadBookings().active,first)
  switchBooking(first,null)
  assert.deepEqual(loadBookings(),{active:null,saved:[first]})
  const second={steps:[{body:{reference:'new'}}]}
  save(second)
  assert.throws(()=>switchBooking(first,null),/Refresh/)
  switchBooking(second,null)
  switchBooking(null,'old')
  assert.deepEqual(loadBookings(),{active:first,saved:[second]})
  assert.throws(()=>save(second),/changed/)
  globalThis.localStorage.setItem=()=>{throw Error('quota')}
  assert.throws(()=>switchBooking(first,null),/quota/)
  assert.deepEqual(loadBookings().active,first)
})
