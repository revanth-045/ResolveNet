import {coverageAction} from '../site-actions.js'
export function registerActions(actions) {
  actions.register({...coverageAction,availability:'bridge',callerOrigins:['http://localhost:3001','http://localhost:3000']})
}
