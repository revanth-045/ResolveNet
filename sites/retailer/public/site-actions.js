async function read(path) {
  const response = await fetch('/api/retailer/' + path, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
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
