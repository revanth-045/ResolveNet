// Guided mode uses nsDeploy's native cross-origin transport and a deterministic
// decision adapter. A separate, optional chat uses the regular model router.
import {directory,loadPublishedRepairs,siteOrigin} from './directory.js'
import {Engine} from './runtime/index.js'

function invoke(name,args){
  return {content:'',toolCalls:[{id:name,type:'function',function:{name,arguments:JSON.stringify(args)}}]}
}
function say(content){return {content,toolCalls:[]}}
export const directoryReady=await loadPublishedRepairs().then(()=>true,()=>false)
export const origins=Object.fromEntries(Object.entries(directory).map(([name,entry])=>[name,entry.port]))
export const originOf=siteOrigin

// Warm public services in parallel before the runtime's shorter tool deadlines.
// Only request metadata for sites explicitly included in the visitor's lookup.
export async function prepare(ids,log){
  if(location.protocol!=='https:')return
  await Promise.all(ids.map(async id=>{
    log(id,'Connecting to demo service…')
    try{
      const r=await fetch(originOf(id)+'/agent-manifest.json',{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(90000)})
      if(!r.ok)throw Error()
      log(id,'Service ready')
    }catch{log(id,'Service slow or unavailable')}
  }))
}

export async function query(peer,action,data){
  if(!Object.hasOwn(origins,peer)) throw Error('Unknown provider')
  const origin=originOf(peer)
  const request=JSON.stringify(data)
  class Guided extends Engine {
    async _compile(base,manifest,entry,options){
      const compiled=await super._compile(base,manifest,entry,options)
      const remote=new URL(base).origin===origin
      compiled.llm={chat:async ({messages,tools})=>{
        const answer=messages.find(m=>m.role==='tool')
        if(!answer){
          const name=remote?'website_'+action:peer
          if(!tools.some(t=>t.function.name===name)) throw Error('Missing capability: '+name)
          if(!remote)return invoke(name,{request})
          const input=messages.find(m=>m.role==='user')?.content
          if(input!==request)throw Error('Unexpected peer input')
          return invoke(name,JSON.parse(input))
        }
        const result=JSON.parse(answer.content)
        if(remote){
          if(result.status!=='succeeded')throw Error('Lookup failed')
          return say(JSON.stringify(result.result))
        }
        return say(result.text)
      }}
      return compiled
    }
  }
  const engine=new Guided({originUrl:location.origin})
  engine.onConsent=info=>info.peerOrigin===new URL(origin).host && info.requestText===request?'allow':'decline'
  return JSON.parse(await engine.run('Request approved '+action+' from '+peer))
}
