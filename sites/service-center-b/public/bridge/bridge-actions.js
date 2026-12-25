import {quote} from '../site-actions.js'
export function registerActions(actions) {
  actions.register({...quote, availability:'bridge', callerOrigins:['http://localhost:3000']})
}
