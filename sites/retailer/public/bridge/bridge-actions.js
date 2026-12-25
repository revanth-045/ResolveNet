import {getProducts,getInvoice} from '../site-actions.js'
export function registerActions(actions){
  const share={availability:'bridge',callerOrigins:['http://localhost:3000'],effect:'read'}
  actions.register({...share,name:'get_products',description:'List the demo account devices.',
    inputSchema:{type:'object',properties:{},additionalProperties:false},
    execute:async()=>({products:await getProducts()})})
  actions.register({...share,name:'get_invoice',description:'Verify the selected demo invoice for warranty lookup.',
    inputSchema:{type:'object',properties:{invoice_id:{type:'string'},include_serial:{type:'boolean'}},required:['invoice_id'],additionalProperties:false},
    execute:async args=>{
      const {model,purchased_on,serial_number}=await getInvoice(args)
      return args.include_serial===true?{model,purchased_on,serial_number}:{model,purchased_on}
    }})
}
