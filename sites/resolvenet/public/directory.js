// Add trusted peers here, then run scripts/networks.py and rebuild.
// Provider entries share a quote and reservation contract.
export const directory = {
  retailer: {name:'Orbit Store',port:3001,role:'purchase'},
  manufacturer: {name:'Orbit Care',port:3002,role:'warranty'},
  east: {name:'Circuit Works',port:3003,role:'repair'},
  west: {name:'ByteCare',port:3004,role:'repair'},
  courier: {name:'Swift Pickup',port:3005,role:'pickup'},
  central: {name:'Metro Fix',port:3006,role:'repair',optional:true}
}
const configuredOrigins=['http://localhost:3000','http://localhost:3001','http://localhost:3002','http://localhost:3003','http://localhost:3004','http://localhost:3005','http://localhost:3006']
export const siteOrigin=id=>configuredOrigins[directory[id].port-3000]||'http://localhost:'+directory[id].port
export const names=Object.fromEntries(Object.entries(directory).map(([key,value])=>[key,value.name]))
export const repairSites=extra=>Object.keys(directory).filter(key=>
  directory[key].role==='repair'&&(extra||!directory[key].optional))

// Intersect the site's current trust policy with explicit consent and live tools.
export async function discover(ids,log,send=fetch){
  const get=async url=>{
    for(let attempt=0;attempt<2;attempt++){
      try{
        const response=await send(url,{cache:'no-cache',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000)})
        if(response.ok)return await response.json()
        if(response.status<500)break
      }catch{
        // Retry only public metadata. The trust and capability checks still apply.
      }
    }
    throw Error('Unavailable manifest')
  }
  const policy=await get('/agent-manifest.json')
  const found=await Promise.all(ids.map(async id=>{
    if(!Object.hasOwn(directory,id))return null
    const origin=siteOrigin(id)
    try{
      if(!policy.allowed_peers?.includes(origin)||policy.peer_policy?.deny_origins?.includes(origin))throw Error()
      const manifest=await get(origin+'/agent-manifest.json')
      const entry=manifest.networks.find(n=>n.name===id)
      if(!entry||!manifest.actions.agentTools.includes('quote'))throw Error()
      const url=new URL(entry.hocon,origin)
      if(url.origin!==origin||url.pathname!=='/'+id+'.network.json')throw Error()
      const network=await get(url.href)
      if(!network.tools.some(tool=>tool.name==='website_quote'&&tool.toolbox==='website_quote'))throw Error()
      log(id,'Verified published quote tool')
      return id
    }catch{
      log(id,'Skipped · quote tool unavailable or untrusted')
      return null
    }
  }))
  return found.filter(Boolean)
}

// A site operator can publish another approved local repair link without
// changing this module. Read our own public files only until visitor consent.
export async function loadPublishedRepairs(send=fetch){
  const [manifest,network]=await Promise.all(['/agent-manifest.json','/resolvenet.network.json'].map(async path=>{
    const response=await send(path,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)})
    if(!response.ok)throw Error('Directory unavailable')
    return response.json()
  }))
  const links=network.tools.find(t=>t.name==='repair_assistant')?.tools||[]
  for(const link of links){
    const match=/^http:\/\/localhost:(\d{4,5})\/([a-z][a-z0-9_]{1,31})$/.exec(link)
    const label=network.link_labels?.[link]
    if(!match||typeof label!=='string'||!/^repair: .{1,50}$/.test(label))continue
    const [,raw,id]=match,port=Number(raw),origin='http://localhost:'+raw
    if(port<1024||port>65535||String(port)!==raw||id in directory||['model','validator'].includes(id))continue
    if(!manifest.allowed_peers?.includes(origin)||manifest.peer_policy?.deny_origins?.includes(origin))continue
    if(Object.values(directory).some(d=>d.port===port))continue
    names[id]=label.slice(8)
    directory[id]={name:names[id],port,role:'repair',optional:true}
  }
}
