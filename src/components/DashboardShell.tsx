import type { ReactNode } from 'react'
import { LogOut } from 'lucide-react'
import { Brand } from './Brand'
import { useAuth } from '../auth/AuthProvider'

export function DashboardShell({ children, label }: { children: ReactNode; label: string }) {
  const { signOut } = useAuth()
  return <div className="min-h-screen bg-cream"><header className="border-b border-teal-100 bg-white/90 backdrop-blur"><div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6"><Brand /><div className="flex items-center gap-3"><span className="hidden rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-leaf sm:block">{label}</span><button onClick={() => void signOut()} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50"><LogOut size={17} /><span className="hidden sm:inline">Sign out</span></button></div></div></header><main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main></div>
}
