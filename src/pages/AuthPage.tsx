import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, BookOpen, LoaderCircle, LockKeyhole, Sparkles } from 'lucide-react'
import { Brand } from '../components/Brand'
import { useAuth } from '../auth/AuthProvider'
import { api } from '../lib/api'

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { session, profile, setAuthenticatedProfile } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [form, setForm] = useState({ fullName: '', gradeLevel: 'Grade 10', section: '', email: '', password: '' })
  if (session && profile) return <Navigate to={profile.role === 'teacher' ? '/teacher' : '/student'} replace />

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage(null)
    try {
      const result = mode === 'register'
        ? await api.register(form)
        : await api.login({ email: form.email, password: form.password })
      setAuthenticatedProfile(result.profile)
      navigate(result.profile.role === 'teacher' ? '/teacher' : '/student')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Something went wrong.') }
    setBusy(false)
  }

  return <div className="min-h-screen bg-cream lg:grid lg:grid-cols-[1.1fr_.9fr]"><section className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between"><div className="absolute -right-28 -top-28 h-96 w-96 rounded-full border-[70px] border-teal-700/30"/><Brand /><div className="relative max-w-xl"><span className="mb-6 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm"><Sparkles size={16} className="text-sun"/> Science made clearer</span><h1 className="text-6xl leading-[1.04]">Discover the science in everything.</h1><p className="mt-6 max-w-lg text-lg leading-8 text-teal-50">Read, explore new words, take on challenges, and see how much you grow with every lesson.</p></div><div className="flex gap-8 text-sm text-teal-100"><span className="flex items-center gap-2"><BookOpen size={18}/> Interactive lessons</span><span className="flex items-center gap-2"><LockKeyhole size={18}/> Safe student accounts</span></div></section><section className="flex min-h-screen items-center justify-center p-5 sm:p-10"><div className="w-full max-w-md"><div className="mb-10 lg:hidden"><Brand /></div><p className="mb-2 text-sm font-bold uppercase tracking-[.2em] text-leaf">{mode === 'register' ? 'Join your class' : 'Welcome back'}</p><h2 className="text-4xl text-ink">{mode === 'register' ? 'Create your account' : 'Continue learning'}</h2><p className="mb-8 mt-2 text-slate-500">{mode === 'register' ? 'Use your school details to get started.' : 'Sign in to return to your Science lessons.'}</p>{location.state?.message && <div className="mb-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{location.state.message}</div>}<form onSubmit={submit} className="space-y-4">{mode === 'register' && <><div><label className="label" htmlFor="name">Full name</label><input id="name" className="field" required value={form.fullName} onChange={e => setForm({...form, fullName:e.target.value})} placeholder="Juan Dela Cruz" /></div><div className="grid grid-cols-2 gap-3"><div><label className="label" htmlFor="grade">Grade level</label><select id="grade" className="field" value={form.gradeLevel} onChange={e => setForm({...form, gradeLevel:e.target.value})}><option>Grade 10</option></select></div><div><label className="label" htmlFor="section">Section</label><input id="section" className="field" required value={form.section} onChange={e => setForm({...form, section:e.target.value})} placeholder="Einstein" /></div></div></>}<div><label className="label" htmlFor="email">Email</label><input id="email" type="email" className="field" required value={form.email} onChange={e => setForm({...form, email:e.target.value})} placeholder="student@school.edu.ph" /></div><div><label className="label" htmlFor="password">Password</label><input id="password" type="password" minLength={8} className="field" required value={form.password} onChange={e => setForm({...form, password:e.target.value})} placeholder="At least 8 characters" /></div>{message && <div role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{message}</div>}<button disabled={busy} className="primary">{busy ? <LoaderCircle className="animate-spin" size={20}/> : <>{mode === 'register' ? 'Create student account' : 'Sign in'}<ArrowRight size={19}/></>}</button></form><p className="mt-6 text-center text-sm text-slate-600">{mode === 'register' ? 'Already registered?' : 'New student?'} <Link className="font-bold text-leaf hover:underline" to={mode === 'register' ? '/login' : '/register'}>{mode === 'register' ? 'Sign in' : 'Create an account'}</Link></p>{mode === 'login' && <p className="mt-4 text-center text-xs text-slate-400">Teacher access is assigned by an administrator. Use your authorized teacher account here.</p>}</div></section></div>
}
