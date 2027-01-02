const key='resolvenet-local-booking-v1'
export const reference=order=>order?.steps[0].body.reference
export function loadBookings(){
  const data=JSON.parse(localStorage.getItem(key))
  // Older versions stored the active booking directly.
  return data?.steps ? {active:data, saved:[]} : data || {active:null,saved:[]}
}
export function save(active){
  const state=loadBookings()
  if(state.active && reference(state.active)!==reference(active))
    throw Error('Booking changed in another tab. Refresh before continuing.')
  localStorage.setItem(key,JSON.stringify({...state,active}))
}
export function switchBooking(current,target){
  const {active,saved}=loadBookings()
  if(reference(active)!==reference(current))throw Error('Refresh to see the latest booking.')
  const next=target ? saved.find(o=>reference(o)===target) : null
  if(target && !next)throw Error('Refresh to see the latest booking.')
  const rest=saved.filter(o=>reference(o)!==target)
  if(active)rest.unshift(active)
  const state={active:next,saved:rest}
  localStorage.setItem(key,JSON.stringify(state))
  return state
}
