import { useEffect, useState } from 'react'
import { CheckCircle2, Download, HelpCircle, X } from 'lucide-react'

interface InstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted'|'dismissed' }> }

function isStandalone(){
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function InstallAppButton(){
  const[prompt,setPrompt]=useState<InstallPromptEvent|null>(null)
  const[installed,setInstalled]=useState(()=>isStandalone())
  const[showGuide,setShowGuide]=useState(false)

  useEffect(()=>{
    const capturePrompt=(event:Event)=>{event.preventDefault();setPrompt(event as InstallPromptEvent)}
    const markInstalled=()=>{setInstalled(true);setPrompt(null);setShowGuide(false)}
    window.addEventListener('beforeinstallprompt',capturePrompt)
    window.addEventListener('appinstalled',markInstalled)
    return()=>{window.removeEventListener('beforeinstallprompt',capturePrompt);window.removeEventListener('appinstalled',markInstalled)}
  },[])

  if(installed)return <span className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-bold text-white"><CheckCircle2 size={17}/>App installed</span>

  const install=async()=>{
    if(!prompt){setShowGuide(true);return}
    await prompt.prompt()
    const choice=await prompt.userChoice
    if(choice.outcome==='accepted')setInstalled(true)
    setPrompt(null)
  }

  return <div className="relative inline-block"><button onClick={()=>void install()} className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20" aria-expanded={showGuide}>{prompt?<Download size={17}/>:<HelpCircle size={17}/>} {prompt?'Install App':'How to install'}</button>{!prompt&&showGuide&&<div className="absolute left-0 top-12 z-20 w-[min(20rem,calc(100vw-3rem))] rounded-2xl bg-white p-5 text-left text-ink shadow-2xl"><button onClick={()=>setShowGuide(false)} className="absolute right-3 top-3 rounded-lg p-1 text-slate-500 hover:bg-slate-100" aria-label="Close installation instructions"><X size={18}/></button><h2 className="font-sans text-base font-bold">Add SCISENSE to your home screen</h2><ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-600"><li>Open this site in Google Chrome on Android.</li><li>Tap Chrome’s three-dot menu.</li><li>Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li><li>Tap <strong>Install</strong> to confirm.</li></ol><p className="mt-3 text-xs text-slate-500">Installation requires HTTPS, except when testing on localhost.</p></div>}</div>
}
