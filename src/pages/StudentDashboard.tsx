import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, CheckCircle2, Clock3, Headphones, LockKeyhole, PlayCircle, TrendingUp, Video } from 'lucide-react'
import { DashboardShell } from '../components/DashboardShell'
import { request } from '../lib/api'
import type { StudentDashboardData } from '../types/study'
import { InstallAppButton } from '../components/InstallAppButton'
import { isUuid } from '../lib/identifiers'

const modeNames = { A: 'Read & Explore', B: 'Listen & Learn', C: 'Watch & Learn' }
const modeIcons = { A: BookOpen, B: Headphones, C: Video }

export function StudentDashboard() {
  const [data, setData] = useState<StudentDashboardData | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { request<StudentDashboardData>('/student/dashboard').then(setData).catch(error => setError(error.message)) }, [])
  if (error) return <DashboardShell label="Student"><div role="alert" className="rounded-2xl bg-red-50 p-5 text-red-800">{error}</div></DashboardShell>
  if (!data) return <DashboardShell label="Student"><div className="animate-pulse rounded-3xl bg-white p-10 text-slate-500">Loading your SCISENSE journey…</div></DashboardShell>
  const { profile } = data
  const ModeIcon = profile.learning_mode ? modeIcons[profile.learning_mode] : Clock3
  const preReady = isUuid(data.pretest?.id) && data.pretest?.status === 'published' && data.pretest.item_count === 16 && data.pretest.missing_keys === 0
  return <DashboardShell label={`${profile.research_id ?? 'Student'} · ${profile.section}`}>
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-700 to-teal-950 p-7 text-white shadow-card sm:p-10"><div className="relative z-10 max-w-2xl"><p className="font-semibold text-teal-100">Welcome, {profile.full_name.split(' ')[0]}</p><h1 className="mt-2 text-4xl sm:text-5xl">Your SCISENSE journey</h1><p className="mt-4 text-teal-50">One pre-test, eight ordered learning sessions, then one post-test.</p><div className="mt-5"><InstallAppButton/></div></div><div className="absolute -bottom-20 -right-12 h-72 w-72 rounded-full bg-amber-300/20" /></section>
    {!profile.learning_mode && <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5"><h2 className="font-sans text-lg font-bold text-amber-950">Learning mode assignment pending</h2><p className="mt-1 text-sm text-amber-800">Your teacher must assign Mode A, B, or C before you can begin. Students cannot change their own mode.</p></section>}
    <div className="mt-6 grid gap-4 sm:grid-cols-3"><article className="rounded-2xl bg-white p-5 shadow-card"><ModeIcon className="text-leaf"/><p className="mt-3 text-sm text-slate-500">Assigned mode</p><p className="font-bold">{profile.learning_mode ? `Mode ${profile.learning_mode}: ${modeNames[profile.learning_mode]}` : 'Not assigned'}</p></article><article className="rounded-2xl bg-white p-5 shadow-card"><CheckCircle2 className="text-leaf"/><p className="mt-3 text-sm text-slate-500">Sessions completed</p><p className="text-2xl font-bold">{data.completedSessions} / 8</p></article><article className="rounded-2xl bg-white p-5 shadow-card"><TrendingUp className="text-leaf"/><p className="mt-3 text-sm text-slate-500">Overall completion</p><p className="text-2xl font-bold">{Math.round(data.completionPercentage)}%</p></article></div>
    <section className="mt-8"><div className="flex items-center justify-between gap-3"><h2 className="text-2xl">Required learning path</h2><Link to="/progress" className="rounded-lg bg-teal-50 px-4 py-2 text-sm font-bold text-leaf">View results</Link></div><div className="mt-4 space-y-3">
      <PathCard title="Overall Pre-Test" subtitle={!preReady ? 'Waiting for teacher-approved 16-item pre-test' : data.pretest?.completed ? 'Official attempt completed' : 'Required before Session 1'} unlocked={Boolean(profile.learning_mode && preReady)} completed={Boolean(data.pretest?.completed)} href={preReady ? `/assessment/${data.pretest?.id}` : undefined} />
      {data.sessions.map(session => <PathCard key={session.id} title={`Session ${session.session_number}: ${session.title}`} subtitle={session.status !== 'published' ? 'Teacher review and publication pending' : session.progress_status === 'completed' ? `Completed · ${session.score ?? 0}/${session.total_items ?? 5}` : session.objective} unlocked={Boolean(profile.learning_mode && session.unlocked && session.status === 'published')} completed={session.progress_status === 'completed'} href={`/session/${session.session_number}`} />)}
      <PathCard title="Overall Post-Test" subtitle={data.posttest?.status !== 'published' ? 'Teacher review and publication pending' : data.posttest?.completed ? 'Official attempt completed' : 'Unlocks after Session 8'} unlocked={data.completedSessions === 8 && data.posttest?.status === 'published' && isUuid(data.posttest?.id)} completed={Boolean(data.posttest?.completed)} href={isUuid(data.posttest?.id) ? `/assessment/${data.posttest.id}` : undefined} />
    </div></section>
  </DashboardShell>
}

function PathCard({ title, subtitle, unlocked, completed, href }: { title: string; subtitle: string; unlocked: boolean; completed: boolean; href?: string }) {
  const body = <div className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"><span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${completed ? 'bg-emerald-100 text-emerald-700' : unlocked ? 'bg-teal-100 text-leaf' : 'bg-slate-100 text-slate-400'}`}>{completed ? <CheckCircle2/> : unlocked ? <PlayCircle/> : <LockKeyhole/>}</span><div className="min-w-0 flex-1"><h3 className="font-sans font-bold">{title}</h3><p className="line-clamp-2 text-sm text-slate-500">{subtitle}</p></div>{unlocked && href && <ArrowRight className="shrink-0 text-leaf"/>}</div>
  return unlocked && href ? <Link to={href} className="block rounded-2xl transition hover:-translate-y-0.5">{body}</Link> : body
}
