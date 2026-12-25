import {useState} from 'react'

export function Coverage({invoice}) {
  const [issue,setIssue]=useState('')
  const [busy,setBusy]=useState(false)
  const [result,setResult]=useState(null)
  async function check() {
    setBusy(true)
    setResult(null)
    try {
      const {verifyPurchase}=await window.loadHandoff()
      setResult(await verifyPurchase(invoice,issue))
    } catch (error) {
      console.warn('Warranty check failed',error.message)
      setResult({status:'Unavailable',reason:'Coverage could not be verified. Check both services and try again.'})
    } finally { setBusy(false) }
  }
  return <div className="coverage">
    <label>Check warranty with Orbit Care
      <select value={issue} disabled={busy} onChange={e=>{setIssue(e.target.value);setResult(null)}}>
        <option value="">Select an issue</option>
        <option value="display_fault">Display defect without external damage</option>
        <option value="accidental_damage">Accidental damage</option>
        <option value="liquid_damage">Liquid damage</option>
        <option value="other">Other or unsure</option>
      </select>
    </label>
    {issue && <>
      <p>Share only {invoice.serial_number}, {invoice.purchased_on} and the selected issue with Orbit Care (localhost:3002) for this check. No AI key needed.</p>
      <button disabled={busy} onClick={check}>{busy?'Checking…':'Share and check coverage'}</button>
    </>}
    {result && <div role="status"><b>{result.status}</b> · {result.reason}
      {result.expires_on && <div>Warranty end date · {result.expires_on}</div>}</div>}
  </div>
}
