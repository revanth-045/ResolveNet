import {createRoot} from 'react-dom/client'
import {useState,useEffect} from 'react'
import './style.css'

function Warranty() {
  const [result,setResult]=useState(null)
  const [busy,setBusy]=useState(false)
  const [runtime,setRuntime]=useState('Loading assistant…')
  useEffect(()=>{
    window.loadAssistant().then(({boot})=>boot('#agent-app',{originUrl:location.origin}))
      .then(()=>setRuntime('Use the form without a model, or connect a provider for chat.'))
      .catch(()=>setRuntime('Chat unavailable. The form still works.'))
  },[])
  async function submit(event) {
    event.preventDefault()
    const data=Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setResult(null)
    try {
      const {checkCoverage}=await window.loadWarranty()
      setResult(await checkCoverage(data))
    } catch {
      setResult({status:'Unavailable',reason:'Check your input and try again.'})
    } finally { setBusy(false) }
  }
  return <>
    <header><div><b>◉ Orbit Care</b><span>Manufacturer demo</span></div></header>
    <main>
      <h1>Check warranty coverage</h1>
      <p>Use the sample device below or enter details from an Orbit demo invoice.</p>
      <form onSubmit={submit} onChange={()=>setResult(null)}>
        <fieldset disabled={busy}>
          <label>Serial number<input required name="serial_number" defaultValue="OA14-HYD-26031"/></label>
          <label>Purchase date<input type="date" name="purchased_on" required defaultValue="2026-03-12"/></label>
          <label>Reported issue<select name="issue">
            <option value="display_fault">Display defect without external damage</option>
            <option value="accidental_damage">Accidental damage</option>
            <option value="liquid_damage">Liquid damage</option>
            <option value="other">Other or unsure</option>
          </select></label>
          <button>{busy?'Checking…':'Check coverage'}</button>
        </fieldset>
        <div aria-live="polite">{result && <article><strong>{result.status}</strong> · {result.reason}
          {result.expires_on && <div>Warranty end date · {result.expires_on}</div>}</article>}</div>
      </form>
      <details className="optional"><summary>Warranty assistant · Optional AI settings</summary><p>{runtime}</p><div id="agent-app"/></details>
    </main>
  </>
}
createRoot(document.querySelector('#root')).render(<Warranty/>)
