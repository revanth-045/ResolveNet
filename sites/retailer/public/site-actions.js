async function read(path) {
  const response = await fetch('/api/retailer/' + path, { cache: 'no-store', signal: AbortSignal.timeout(16000) })
  if (!response.ok) throw new Error(response.status === 404 ? 'Invoice not found' : 'Retailer unavailable')
  return response.json()
}

export const getProducts = () => read('products')
export function getInvoice({invoice_id}) {
  if (typeof invoice_id !== 'string' || !/^INV-\d{5}$/.test(invoice_id)) throw new Error('Invalid invoice number')
  return read('invoices/' + invoice_id)
}

export function registerActions(actions) {
  actions.register({
    name:'accessories', effect:'read',
    description:'Read Orbit accessories, device fit, stock and prices in INR. No account data.',
    inputSchema:{type:'object',properties:{suggest_sku:{type:'string',description:'Only after a catalogue lookup and explicit request to add one exact item, suggest that SKU for user confirmation.'}},additionalProperties:false},
    execute:async({suggest_sku}={})=>{
      const response=await fetch('/api/shop/catalog',{cache:'no-store',signal:AbortSignal.timeout(30000)})
      if(!response.ok)throw Error('Orbit Store unavailable')
      const products=await response.json()
      const available=products.filter(p=>p.stock>0)
      const item=available.find(p=>p.sku===suggest_sku)
      window.dispatchEvent(new CustomEvent('orbit-shop',{detail:item}))
      return {products:available,awaiting_confirmation:item?.sku}
    }
  })
  actions.register({
    name: 'get_products', effect: 'read',
    description: 'List purchased laptop models, purchase dates and invoice IDs for this demo account.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    execute: async () => ({ products: await getProducts() }),
  })
  actions.register({
    name: 'get_invoice', effect: 'read',
    description: 'Read one invoice by its exact invoice ID. Amounts are in Indian paise.',
    inputSchema: { type: 'object', properties: { invoice_id: {type:'string', description:'Invoice ID from get_products'},
      include_serial: {type:'boolean', description:'Only true when the visitor explicitly requests their serial number.'} },
      required: ['invoice_id'], additionalProperties: false },
    // Keep the serial number out of routine model requests.
    execute: async ({invoice_id, include_serial = false}) => {
      const {serial_number, ...invoice} = await getInvoice({invoice_id})
      if (include_serial === true) invoice.serial_number = serial_number
      return invoice
    },
  })
}
