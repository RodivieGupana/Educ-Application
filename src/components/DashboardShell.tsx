import type { ReactNode } from 'react'
import { BarChart3, Home, LogOut } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { Brand } from './Brand'
import { useAuth } from '../auth/AuthProvider'

export function DashboardShell({ children, label }: { children: ReactNode; label: string }) {
  const { profile, signOut } = useAuth()
  const student = profile?.role === 'student'

  return <div className="min-h-screen bg-transparent">
    <a href="#main-content" className="fixed left-3 top-3 z-[60] -translate-y-24 rounded-xl bg-navy px-4 py-2 font-bold text-white transition focus:translate-y-0">Skip to content</a>
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between px-4 sm:px-6">
        <Brand/>
        <div className="flex items-center gap-2 sm:gap-3">
          {student && <nav className="hidden items-center gap-1 md:flex" aria-label="Student navigation">
            <NavLink to="/student" className={({ isActive }) => `inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-extrabold transition ${isActive ? 'bg-teal-50 text-science' : 'text-slate-500 hover:bg-slate-50 hover:text-navy'}`}><Home size={17}/>Home</NavLink>
            <NavLink to="/progress" className={({ isActive }) => `inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-extrabold transition ${isActive ? 'bg-teal-50 text-science' : 'text-slate-500 hover:bg-slate-50 hover:text-navy'}`}><BarChart3 size={17}/>Progress</NavLink>
          </nav>}
          <span className="hidden max-w-56 truncate rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600 sm:block">{label}</span>
          <button onClick={() => void signOut()} className="icon-button border border-slate-200 text-slate-600" aria-label="Sign out">
            <LogOut size={18}/><span className="sr-only">Sign out</span>
          </button>
        </div>
      </div>
    </header>
    <main id="main-content" className={`mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 ${student ? 'pb-28 md:pb-10' : ''}`}>{children}</main>
    {student && <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl md:hidden" aria-label="Student mobile navigation">
      <div className="mx-auto grid max-w-sm grid-cols-2 gap-2">
        <MobileNavLink to="/student" label="Home" icon={Home}/>
        <MobileNavLink to="/progress" label="Progress" icon={BarChart3}/>
      </div>
    </nav>}
  </div>
}

function MobileNavLink({ to, label, icon: Icon }: { to: string; label: string; icon: typeof Home }) {
  return <NavLink to={to} className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-extrabold transition ${isActive ? 'bg-teal-50 text-science' : 'text-slate-500'}`}><Icon size={20}/>{label}</NavLink>
}
