import { Atom } from 'lucide-react'

export function Brand() {
  return <div className="flex items-center gap-2.5">
    <span className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-science to-teal-700 text-white shadow-lg shadow-teal-700/20 sm:h-11 sm:w-11">
      <span className="absolute -right-2 -top-2 h-5 w-5 rounded-full bg-sky/50"/>
      <Atom className="relative" size={23}/>
    </span>
    <div>
      <p className="font-heading text-base font-extrabold leading-tight tracking-tight text-navy sm:text-lg">SCISENSE</p>
      <p className="hidden text-[.68rem] font-semibold text-slate-500 sm:block">Science learning, made meaningful.</p>
    </div>
  </div>
}
