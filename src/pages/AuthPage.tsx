import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Atom, BookOpen, FlaskConical, LoaderCircle, LockKeyhole, Sparkles } from 'lucide-react'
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
  if (session && profile) return <Navigate to={profile.role === 'teacher' ? '/teacher' : '/student'} replace/>

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const result = mode === 'register'
        ? await api.register(form)
        : await api.login({ email: form.email, password: form.password })
      setAuthenticatedProfile(result.profile)
      navigate(result.profile.role === 'teacher' ? '/teacher' : '/student')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  const registering = mode === 'register'
  return <div className="min-h-screen bg-cream lg:grid lg:grid-cols-[1.05fr_.95fr]">
    <section className="science-grid relative hidden min-h-screen overflow-hidden bg-gradient-to-br from-navy via-[#173f5f] to-teal-800 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
      <div className="absolute -right-28 -top-28 h-96 w-96 rounded-full border-[70px] border-sky/10"/>
      <div className="relative flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10"><Atom/></span><div><p className="font-heading text-xl font-extrabold">SCISENSE</p><p className="text-xs text-cyan-100">Science learning, made meaningful.</p></div></div>
      <div className="relative max-w-xl">
        <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-bold"><Sparkles size={16} className="text-sun"/>Built for Grade 10 learners</span>
        <h1 className="text-5xl leading-[1.08] xl:text-6xl">Understand the science happening inside you.</h1>
        <p className="mt-6 max-w-lg text-lg leading-8 text-cyan-50/90">Explore stories, discover new vocabulary, and build your understanding of homeostasis one session at a time.</p>
        <div className="mt-9 grid max-w-lg grid-cols-2 gap-3">
          <Feature icon={BookOpen} label="Interactive lessons"/>
          <Feature icon={FlaskConical} label="Real learning progress"/>
        </div>
      </div>
      <p className="relative flex items-center gap-2 text-sm font-semibold text-cyan-100"><LockKeyhole size={17}/>Secure student records and authorized teacher access</p>
    </section>

    <section className="flex min-h-screen items-center justify-center px-4 py-8 sm:px-8 lg:px-12">
      <div className="w-full max-w-lg page-enter">
        <div className="mb-9 lg:hidden"><Brand/></div>
        <div className="rounded-[2rem] border border-white bg-white p-5 shadow-2xl shadow-navy/10 sm:p-8">
          <p className="eyebrow">{registering ? 'Join your Science class' : 'Welcome back'}</p>
          <h2 className="mt-2 text-3xl text-navy sm:text-4xl">{registering ? 'Create your student account' : 'Continue your journey'}</h2>
          <p className="mb-7 mt-3 text-sm leading-6 text-slate-500">{registering ? 'Enter your school details exactly as your teacher knows them.' : 'Sign in to return to your saved Science lessons and results.'}</p>

          {location.state?.message && <div className="mb-5 flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800"><Sparkles size={17}/>{location.state.message}</div>}
          <form onSubmit={submit} className="space-y-4">
            {registering && <>
              <div><label className="label" htmlFor="name">Full name</label><input id="name" className="field" autoComplete="name" required value={form.fullName} onChange={event => setForm({ ...form, fullName: event.target.value })} placeholder="Juan Dela Cruz"/></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label className="label" htmlFor="grade">Grade level</label><select id="grade" className="field" value={form.gradeLevel} onChange={event => setForm({ ...form, gradeLevel: event.target.value })}><option>Grade 10</option></select></div>
                <div><label className="label" htmlFor="section">Section</label><input id="section" className="field" autoComplete="organization" required value={form.section} onChange={event => setForm({ ...form, section: event.target.value })} placeholder="Einstein"/></div>
              </div>
            </>}
            <div><label className="label" htmlFor="email">Email address</label><input id="email" type="email" className="field" autoComplete="email" required value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} placeholder="student@school.edu.ph"/></div>
            <div><label className="label" htmlFor="password">Password</label><input id="password" type="password" minLength={8} className="field" autoComplete={registering ? 'new-password' : 'current-password'} required value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} placeholder={registering ? 'At least 8 characters' : 'Enter your password'}/></div>
            {message && <div role="alert" className="rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm font-semibold text-amber-900">{message}</div>}
            <button disabled={busy} className="primary">{busy ? <LoaderCircle className="animate-spin" size={20}/> : <>{registering ? 'Create student account' : 'Sign in'}<ArrowRight size={19}/></>}</button>
          </form>
          <p className="mt-6 text-center text-sm text-slate-600">{registering ? 'Already registered?' : 'New student?'} <Link className="font-extrabold text-science hover:underline" to={registering ? '/login' : '/register'}>{registering ? 'Sign in' : 'Create an account'}</Link></p>
          {!registering && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-center text-xs leading-5 text-slate-500">Teachers sign in here using an account authorized by the school administrator.</p>}
        </div>
      </div>
    </section>
  </div>
}

function Feature({ icon: Icon, label }: { icon: typeof BookOpen; label: string }) {
  return <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/10 p-4 text-sm font-bold"><Icon className="text-sun" size={20}/>{label}</div>
}
