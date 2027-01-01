import Shop from '../../shop/Shop.jsx'
import {Coverage} from './Coverage'
import {createRoot} from 'react-dom/client'
import {useState, useEffect, useRef} from 'react'
import './style.css'

const money = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'})
const date = value => new Date(value+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})

function Purchases() {
  const [items,setItems] = useState([])
  const [invoice,setInvoice] = useState(null)
  const [error,setError] = useState(null)
  const [busy,setBusy] = useState(true)
  const [runtime,setRuntime] = useState('Loading assistant…')
  const request = useRef(0)

  async function lookup(id) {
    const current = ++request.current
    setError(null)
    setBusy(true)
    setInvoice(null)
    try {
      const api = await window.loadPurchases()
      if (!id) {
        const products = await api.getProducts()
        if (request.current !== current) return
        setItems(products)
        id = products[0]?.invoice_id
      }
      if (id) {
        const record = await api.getInvoice({invoice_id:id})
        if (request.current === current) setInvoice(record)
      }
    } catch {
      if (request.current === current) setError({invoiceId:id})
    } finally {
      if (request.current === current) setBusy(false)
    }
  }

  useEffect(() => {
    lookup()
    window.loadAssistant().then((agent) => agent.boot('#agent-app',{originUrl:location.origin}))
      .then(()=>setRuntime('Ask about your purchases. Live chat requires a configured model.'))
      .catch(()=>setRuntime('Assistant unavailable.'))
  },[])

  return <>
    <header><div className="wrap"><strong>◉ Orbit</strong><span>Sample invoices · Arun Rao</span></div></header>
    <main className="wrap">
      <Shop/>
      <h1>My purchases</h1>
      <p>Select a laptop to view its invoice and serial number.</p>
      <div className="grid">
        <div>{items.map(p=><button key={p.id} aria-pressed={invoice?.id===p.invoice_id} onClick={()=>lookup(p.invoice_id)}>
          <span className="device" aria-hidden="true"></span>
          <span><b>{p.model}</b><small>{date(p.purchased_on)}</small></span><span>›</span>
        </button>)}</div>
        <section aria-live="polite">
          {busy ? 'Loading purchase…' : error ? <>Could not load {error.invoiceId || "your purchases"}. <button onClick={()=>lookup(error.invoiceId)}>Retry</button></> :
          invoice ? <>
            <div className="row"><strong>Invoice</strong><code>{invoice.id}</code></div>
            <h2>{invoice.model}</h2>
            <div className="row"><span>Purchase date</span>{date(invoice.purchased_on)}</div>
            <div className="row"><span>Serial number</span><code>{invoice.serial_number}</code></div>
            <div className="row total"><span>Total paid</span>{money.format(invoice.amount_paise/100)}</div>
            <Coverage key={invoice.id} invoice={invoice}/>
          </> : 'No purchases found.'}
        </section>
      </div>
      <details className="optional"><summary>Purchase assistant · Optional AI settings</summary><p>{runtime}</p><div id="agent-app"/></details>
    </main>
  </>
}
createRoot(document.querySelector('#root')).render(<Purchases/>)
