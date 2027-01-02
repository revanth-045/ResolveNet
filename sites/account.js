// Each site owns its tab session. Only Orbit receives identity credentials.
;(() => {
  if (window.top !== window) return
  const key = 'orbit.shop.session'
  const api = 'http://localhost:3001/api/shop'
  const host = document.createElement('div')
  document.body.prepend(host)
  const root = host.attachShadow({mode:'open'})
  root.innerHTML = `
    <style>
      :host {display:block;font:14px/1.5 system-ui;color:#143b35}
      section {display:flex;align-items:center;justify-content:flex-end;gap:14px;background:#103e37;color:white;padding:6px 4%}
      button {border:1px solid #bad7ce;border-radius:24px;background:white;color:#103e37;font:600 14px system-ui;padding:7px 16px;cursor:pointer}
      dialog {width:min(345px,76vw);border:0;border-radius:20px;padding:25px;color:inherit;background:white}
      dialog::backdrop {background:#03262088}
      h2 {margin:0} footer {display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
    </style>
    <section><span>Guest</span><button>Sign in</button></section>
    <dialog aria-label="ResolveNet account">
      <h2>ResolveNet account</h2>
      <p>Use the demo without signing in. Guest carts last up to two hours and stay separate from signed-in carts. Repair history stays in this browser.</p>
      <div></div><p role="status"></p>
      <footer><button>Continue as guest</button><button>Close</button></footer>
    </dialog>`
  const [account,guest,close] = root.querySelectorAll('button')
  const dialog = root.querySelector('dialog')
  const status = root.querySelector('[role=status]')
  const provider = root.querySelector('div')
  const label = root.querySelector('span')
  const current = () => sessionStorage.getItem(key)
  async function request(path, body, token) {
    const headers = {'Content-Type':'application/json'}
    if (token) headers.Authorization = 'Bearer '+token
    const response = await fetch(api+path, {
      method:body?'POST':'GET', headers, body:JSON.stringify(body),
      cache:'no-store', redirect:'error', signal:AbortSignal.timeout(15000)
    })
    if (!response.ok) throw Object.assign(Error('Account unavailable. Please try again.'),{code:response.status})
    return response.json()
  }
  function display(name) {
    label.textContent = name || 'Guest'
    account.textContent = !name ? 'Sign in' : name==='Guest' ? 'End guest session' : 'Sign out'
  }
  function update(result) {
    if (result) sessionStorage.setItem(key,result.token)
    else sessionStorage.removeItem(key)
    display(result?.label)
    window.dispatchEvent(new Event('rn-session'))
  }
  async function sync() {
    const token = current()
    if (!token) return display()
    try {
      const data = await request('/auth/me',undefined,token)
      if (current()===token) display(data.label)
    } catch(error) {
      if (current()!==token) return
      if (error.code===401) update(null)
      else display('Session unavailable')
    }
  }
  let loading
  function googleSdk() {
    if (!loading) loading = new Promise((resolve,reject)=>{
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.onload = resolve
      script.onerror = ()=>{loading=undefined;reject(Error('Google could not load.'))}
      document.head.append(script)
    })
    return loading
  }
  async function login(credential) {
    if (!dialog.open || current() || guest.disabled) return
    guest.disabled = true
    try {
      const data = await request('/auth/google',{credential})
      if (dialog.open && !current()) {update(data);dialog.close()}
    } catch { status.textContent='Google sign-in failed. Retry or continue as guest.' }
    finally {guest.disabled=false}
  }
  async function open() {
    if (current() || dialog.open) return
    dialog.showModal()
    status.textContent='Checking Google sign-in…'
    provider.replaceChildren()
    try {
      const {client_id} = await request('/auth/config')
      if (!client_id) throw Error()
      await googleSdk()
      if (!dialog.open) return
      const id = window.google.accounts.id
      id.initialize({client_id,callback:response=>login(response.credential),auto_select:false})
      id.renderButton(provider,{theme:'outline',size:'large'})
      status.textContent=''
    } catch {status.textContent='Google sign-in is unavailable. You can still use the demo.'}
  }
  account.onclick=async()=>{
    const token=current()
    if (!token) return open()
    try {
      await request('/logout',{},token)
      if (token===current()) update(null)
    } catch {label.textContent='Sign-out failed. Retry.'}
  }
  close.onclick=guest.onclick=()=>dialog.close()
  window.addEventListener('rn-login',open)
  window.addEventListener('orbit-account',sync)
  sync()
})()
