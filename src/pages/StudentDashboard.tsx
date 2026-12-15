import { useEffect, useMemo, useState, type ElementType } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle, ArrowRight, Atom, BarChart3, BookOpen, Check, CheckCircle2, ChevronRight,
  Clock3, FlaskConical, Headphones, LockKeyhole, Play, PlayCircle, RefreshCw, Sparkles,
  TrendingUp, Video
} from 'lucide-react'
import { DashboardShell } from '../components/DashboardShell'
import { InstallAppButton } from '../components/InstallAppButton'
import { request } from '../lib/api'
import { isUuid } from '../lib/identifiers'
import type { AssessmentState, SessionSummary, StudentDashboardData } from '../types/study'

const modeNames = { A: 'Read & Explore', B: 'Listen & Learn', C: 'Watch & Learn' }
const modeIcons = { A: BookOpen, B: Headphones, C: Video }
const OVERALL_ASSESSMENT_ITEMS = 30
const STATUS_REFRESH_MS = 15_000

function canOpenSession(session: SessionSummary, hasMode: boolean) {
  return hasMode && session.status === 'published' && session.unlocked && session.accessStatus !== 'locked' && !session.lockedReason
}

export function StudentDashboard() {
  const [data, setData] = useState<StudentDashboardData | null>(null)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [refreshCount, setRefreshCount] = useState(0)
  const refreshStatus = () => setRefreshCount(count => count + 1)

  useEffect(() => {
    const controller = new AbortController()
    let pending = false
    let waitingForUpdate = true
    const load = async () => {
      if (pending || document.visibilityState !== 'visible') return
      pending = true
      setRefreshing(true)
      try {
        const next = await request<StudentDashboardData>('/student/dashboard', { signal: controller.signal })
        if (controller.signal.aborted) return
        setData(next)
        setError('')
        waitingForUpdate = !next.profile.learning_mode || !next.pretest?.completed
          || next.sessions.some(item => item.unlocked && item.progress_status !== 'completed' && (item.status !== 'published' || item.contentUnavailableReason))
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Could not refresh the dashboard.')
      } finally {
        pending = false
        if (!controller.signal.aborted) setRefreshing(false)
      }
    }
    const refresh = () => void load()
    refresh()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    const timer = window.setInterval(() => { if (waitingForUpdate) refresh() }, STATUS_REFRESH_MS)
    return () => {
      controller.abort()
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
      window.clearInterval(timer)
    }
  }, [refreshCount])

  if (error && !data) return <DashboardShell label="Student"><div role="alert" className="student-card page-enter border-red-100 bg-red-50 p-5 text-red-800">{error}</div><button type="button" onClick={refreshStatus} disabled={refreshing} className="secondary mt-4 w-auto">Retry dashboard</button></DashboardShell>
  if (!data) return <DashboardShell label="Student"><DashboardSkeleton/></DashboardShell>

  return <StudentDashboardContent data={data} error={error} refreshing={refreshing} refreshStatus={refreshStatus}/>
}

function StudentDashboardContent({ data, error, refreshing, refreshStatus }: { data: StudentDashboardData; error: string; refreshing: boolean; refreshStatus: () => void }) {
  const { profile } = data
  const firstName = profile.full_name.trim().split(/\s+/)[0]
  const ModeIcon = profile.learning_mode ? modeIcons[profile.learning_mode] : Clock3
  const preReady = isUuid(data.pretest?.id) && data.pretest?.status === 'published' && data.pretest.item_count === OVERALL_ASSESSMENT_ITEMS && data.pretest.missing_keys === 0
  const preCompleted = Boolean(data.pretest?.completed)
  const postReady = isUuid(data.posttest?.id) && data.posttest?.status === 'published' && data.posttest.item_count === OVERALL_ASSESSMENT_ITEMS && data.posttest.missing_keys === 0
  const continueTask = useMemo(() => {
    if (!profile.learning_mode) return null
    if (!preCompleted && preReady && data.pretest) return {
      eyebrow: 'First step',
      title: 'Take the Overall Pre-Test',
      description: 'Show what you already know. There is no passing score required.',
      href: `/assessment/${data.pretest.id}`,
      action: 'Start pre-test',
      icon: BarChart3
    }
    if (preCompleted) {
      const session = data.sessions.find(item => canOpenSession(item, Boolean(profile.learning_mode)) && item.progress_status !== 'completed')
      if (session) return {
        eyebrow: session.progress_status === 'in_progress' ? 'Continue where you left off' : 'Next in your journey',
        title: `Session ${session.session_number}: ${session.title}`,
        description: session.contentUnavailableReason ?? session.objective,
        href: `/session/${session.session_number}`,
        action: session.contentUnavailableReason ? 'Open session' : session.progress_status === 'in_progress' ? 'Continue learning' : 'Begin session',
        icon: profile.learning_mode ? modeIcons[profile.learning_mode] : BookOpen
      }
    }
    if (data.completedSessions === 8 && postReady && !data.posttest?.completed && data.posttest) return {
      eyebrow: 'Final step',
      title: 'Take the Overall Post-Test',
      description: 'Complete your SCISENSE journey and compare your learning growth.',
      href: `/assessment/${data.posttest.id}`,
      action: 'Start post-test',
      icon: TrendingUp
    }
    return null
  }, [data, postReady, preCompleted, preReady, profile.learning_mode])
  const ContinueIcon = continueTask?.icon

  return <DashboardShell label={`${profile.research_id ?? 'Student'} · ${profile.section ?? 'Grade 10'}`}>
    <div className="page-enter">
      <section className="science-grid relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-navy via-[#173f5f] to-teal-700 p-6 text-white shadow-2xl shadow-navy/15 sm:p-9 lg:min-h-[21rem] lg:p-11">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_80%_20%,rgba(56,189,248,.25),transparent_25rem)]"/>
        <div className="relative z-10 max-w-2xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-extrabold uppercase tracking-[.16em] text-cyan-50"><Sparkles size={15} className="text-sun"/>Grade 10 Science journey</div>
          <p className="text-sm font-bold text-cyan-100">Hello, {firstName}!</p>
          <h1 className="mt-2 max-w-xl text-4xl leading-tight sm:text-5xl lg:text-[3.35rem]">Ready to discover how your body stays in balance?</h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-cyan-50/90 sm:text-lg">Build your understanding one session at a time. Your progress is saved automatically.</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {continueTask && <Link to={continueTask.href} className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-sun px-5 py-3 font-extrabold text-navy shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-amber-300 active:scale-[.98]">{continueTask.action}<ArrowRight size={18}/></Link>}
            <button type="button" onClick={refreshStatus} disabled={refreshing} className="inline-flex min-h-12 items-center gap-2 rounded-2xl border border-white/30 px-4 py-3 text-sm font-bold text-white disabled:opacity-60"><RefreshCw size={16} className={refreshing ? 'animate-spin' : ''}/>Refresh status</button>
            <InstallAppButton/>
          </div>
        </div>
        <ScienceHeroVisual/>
      </section>

      {error && <p role="alert" className="mt-4 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {!profile.learning_mode && <section className="mt-5 flex items-start gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-100"><Clock3 size={21}/></span>
        <div><h2 className="font-sans text-base font-extrabold">Your learning mode is being assigned</h2><p className="mt-1 text-sm leading-6 text-amber-800">Your teacher will assign Read & Explore, Listen & Learn, or Watch & Learn. Your required path will unlock after assignment.</p></div>
      </section>}

      <section aria-labelledby="progress-heading" className="mt-7">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div><p className="eyebrow">Your progress</p><h2 id="progress-heading" className="mt-1 text-2xl text-navy sm:text-3xl">Learning at a glance</h2></div>
          <Link to="/progress" className="hidden min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-extrabold text-science transition hover:bg-teal-50 sm:inline-flex">View results<ChevronRight size={17}/></Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard icon={ModeIcon} accent="purple" label="Assigned mode" value={profile.learning_mode ? `Mode ${profile.learning_mode}` : 'Pending'} detail={profile.learning_mode ? modeNames[profile.learning_mode] : 'Teacher assignment required'}/>
          <StatCard icon={CheckCircle2} accent="teal" label="Completed sessions" value={`${data.completedSessions} / 8`} detail={data.completedSessions === 8 ? 'All sessions completed' : `${8 - data.completedSessions} session${8 - data.completedSessions === 1 ? '' : 's'} remaining`}/>
          <StatCard icon={TrendingUp} accent="sky" label="Overall completion" value={`${Math.round(data.completionPercentage)}%`} detail="Based on the eight sessions" progress={data.completionPercentage}/>
        </div>
      </section>

      {continueTask && <section aria-labelledby="continue-heading" className="mt-8 overflow-hidden rounded-[1.75rem] border border-teal-100 bg-gradient-to-r from-teal-50 via-white to-sky-50 p-5 shadow-student sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-[1.4rem] bg-gradient-to-br from-science to-teal-700 text-white shadow-lg shadow-teal-700/20">{ContinueIcon && <ContinueIcon size={30}/>}</span>
          <div className="min-w-0 flex-1"><p className="eyebrow">{continueTask.eyebrow}</p><h2 id="continue-heading" className="mt-1 text-2xl text-navy">{continueTask.title}</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{continueTask.description}</p></div>
          <Link to={continueTask.href} className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-2xl bg-science px-5 py-3 font-extrabold text-white shadow-lg shadow-teal-700/15 transition hover:-translate-y-0.5 hover:bg-teal-700 active:scale-[.98]"><Play size={17} fill="currentColor"/>{continueTask.action}</Link>
        </div>
      </section>}

      <section aria-labelledby="path-heading" className="mt-10">
        <div className="mb-5">
          <p className="eyebrow">Required sequence</p>
          <h2 id="path-heading" className="mt-1 text-2xl text-navy sm:text-3xl">Your SCISENSE learning path</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Complete each step in order. Completion—not a passing score—unlocks the next session.</p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {data.sessions.map((session, index) => <SessionCard
            key={session.id}
            session={session}
            index={index}
            hasMode={Boolean(profile.learning_mode)}
          />)}
        </div>
      </section>

      <section aria-labelledby="assessments-heading" className="mt-10">
        <p className="eyebrow">Measure your growth</p>
        <h2 id="assessments-heading" className="mt-1 text-2xl text-navy sm:text-3xl">Overall assessments</h2>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <AssessmentJourneyCard kind="pretest" assessment={data.pretest} ready={preReady} unlocked={Boolean(profile.learning_mode && preReady)} completed={preCompleted}/>
          <AssessmentJourneyCard kind="posttest" assessment={data.posttest} ready={postReady} unlocked={data.completedSessions === 8 && postReady} completed={Boolean(data.posttest?.completed)}/>
        </div>
      </section>
    </div>
  </DashboardShell>
}

function StatCard({ icon: Icon, accent, label, value, detail, progress }: { icon: ElementType; accent: 'teal' | 'purple' | 'sky'; label: string; value: string; detail: string; progress?: number }) {
  const tones = { teal: 'bg-teal-50 text-science', purple: 'bg-violet-50 text-purple', sky: 'bg-sky-50 text-sky-600' }
  return <article className="student-card stagger-card p-5">
    <div className="flex items-start justify-between gap-3"><span className={`grid h-11 w-11 place-items-center rounded-2xl ${tones[accent]}`}><Icon size={22}/></span><span className="text-xs font-extrabold uppercase tracking-wide text-slate-400">{label}</span></div>
    <p className="mt-5 font-heading text-2xl font-extrabold text-navy">{value}</p>
    <p className="mt-1 text-sm text-slate-500">{detail}</p>
    {progress !== undefined && <div className="progress-track mt-4" aria-label={`${Math.round(progress)} percent complete`}><div className="progress-value" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}/></div>}
  </article>
}

function SessionCard({ session, index, hasMode }: { session: SessionSummary; index: number; hasMode: boolean }) {
  const completed = session.progress_status === 'completed'
  const inProgress = session.progress_status === 'in_progress'
  const canOpen = canOpenSession(session, hasMode)
  const unavailable = canOpen && Boolean(session.contentUnavailableReason)
  const state = !canOpen ? 'Locked' : unavailable ? 'Content unavailable' : completed ? 'Completed' : inProgress ? 'In progress' : 'Available'
  const tone = !canOpen ? 'slate' : unavailable ? 'amber' : completed ? 'emerald' : inProgress ? 'purple' : 'teal'
  const reason = session.lockedReason ?? session.contentUnavailableReason ?? session.objective
  const StateIcon = !canOpen ? LockKeyhole : unavailable ? AlertCircle : completed ? CheckCircle2 : PlayCircle
  const tones = {
    emerald: { badge: 'bg-emerald-100 text-emerald-700', number: 'from-emerald-500 to-teal-600', border: 'border-emerald-100' },
    purple: { badge: 'bg-violet-100 text-violet-700', number: 'from-purple to-indigo-600', border: 'border-violet-100' },
    teal: { badge: 'bg-teal-100 text-science', number: 'from-science to-teal-700', border: 'border-teal-100' },
    amber: { badge: 'bg-amber-100 text-amber-900', number: 'from-amber-500 to-orange-600', border: 'border-amber-200' },
    slate: { badge: 'bg-slate-100 text-slate-500', number: 'from-slate-300 to-slate-400', border: 'border-slate-200' }
  }[tone]
  const card = <article className={`student-card stagger-card h-full overflow-hidden border ${tones.border} p-5 sm:p-6`} style={{ animationDelay: `${Math.min(index * 45, 300)}ms` }}>
    <div className="flex items-start gap-4">
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-lg font-extrabold text-white shadow-md ${tones.number}`}>{completed ? <Check size={22} strokeWidth={3}/> : session.session_number}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-extrabold uppercase tracking-[.16em] text-slate-400">Session {session.session_number}</p><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ${tones.badge}`}><StateIcon size={14}/> {state}</span></div>
        <h3 className="mt-2 text-lg leading-snug text-navy sm:text-xl">{session.title}</h3>
      </div>
    </div>
    <p className="mt-4 text-sm leading-6 text-slate-600">{reason}</p>
    {unavailable && Boolean(session.missingParts?.length) && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">
      {session.missingParts?.map(part => <li key={part.part_number}>Part {part.part_number} · {part.title} — {part.reason}</li>)}
    </ul>}
    {inProgress && <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 text-xs font-bold text-violet-700"><Clock3 size={15}/>You have started this session</p>}
    {completed && <div className="mt-4 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800"><span className="font-bold">Session complete</span>{session.score !== null && <span>Assessment: <strong>{session.score}/{session.total_items ?? 5}</strong></span>}</div>}
    {canOpen && <div className="mt-5 flex items-center justify-between text-sm font-extrabold text-science"><span>{unavailable ? 'View session details' : completed ? 'Review session' : inProgress ? 'Continue session' : 'Open session'}</span><ArrowRight size={18}/></div>}
  </article>
  return canOpen ? <Link to={`/session/${session.session_number}`} className="block rounded-[1.5rem]">{card}</Link> : card
}

function AssessmentJourneyCard({ kind, assessment, ready, unlocked, completed }: { kind: 'pretest' | 'posttest'; assessment?: AssessmentState; ready: boolean; unlocked: boolean; completed: boolean }) {
  const pretest = kind === 'pretest'
  const href = isUuid(assessment?.id) ? `/assessment/${assessment.id}` : undefined
  const title = pretest ? 'Overall Pre-Test' : 'Overall Post-Test'
  const description = completed
    ? `Completed · ${assessment?.score ?? 0}/${assessment?.total_items ?? assessment?.item_count ?? OVERALL_ASSESSMENT_ITEMS}`
    : !ready
      ? 'Waiting for a complete teacher-approved 30-item instrument.'
      : !unlocked
        ? pretest ? 'A learning mode must be assigned first.' : 'Complete all eight sessions first.'
        : pretest ? 'Complete this once before Session 1. No passing score is required.' : 'Complete this once to measure your learning growth.'
  const Icon = pretest ? FlaskConical : TrendingUp
  const body = <article className={`student-card h-full border p-5 sm:p-6 ${completed ? 'border-emerald-100' : unlocked ? 'border-teal-100' : 'border-slate-200'}`}>
    <div className="flex items-start gap-4">
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${completed ? 'bg-emerald-100 text-emerald-700' : unlocked ? 'bg-teal-100 text-science' : 'bg-slate-100 text-slate-400'}`}><Icon size={23}/></span>
      <div className="flex-1"><p className="eyebrow">{pretest ? 'Before Session 1' : 'After Session 8'}</p><h3 className="mt-1 text-xl text-navy">{title}</h3></div>
      {completed ? <CheckCircle2 className="text-emerald-600"/> : unlocked ? <PlayCircle className="text-science"/> : <LockKeyhole className="text-slate-400"/>}
    </div>
    <p className="mt-4 text-sm leading-6 text-slate-600">{description}</p>
    {unlocked && !completed && href && <p className="mt-4 inline-flex items-center gap-1 text-sm font-extrabold text-science">Open assessment<ArrowRight size={17}/></p>}
  </article>
  return unlocked && !completed && href ? <Link to={href} className="block rounded-[1.5rem]">{body}</Link> : body
}

function ScienceHeroVisual() {
  return <div className="pointer-events-none absolute -right-16 -top-8 hidden h-[25rem] w-[25rem] lg:block" aria-hidden="true">
    <div className="orbit-slow absolute inset-12 rounded-full border border-dashed border-cyan-200/35">
      <span className="absolute left-1/2 top-[-.65rem] h-5 w-5 rounded-full bg-sun shadow-lg shadow-amber-300/40"/>
      <span className="absolute bottom-8 right-3 h-4 w-4 rounded-full bg-sky shadow-lg shadow-sky/50"/>
    </div>
    <div className="absolute inset-[5.6rem] rounded-full border border-cyan-100/25"/>
    <div className="float-soft absolute inset-[7.5rem] grid place-items-center rounded-[2.5rem] border border-white/15 bg-white/10 text-white shadow-2xl backdrop-blur-md"><Atom size={88} strokeWidth={1.4}/></div>
    <span className="absolute bottom-16 left-7 grid h-14 w-14 place-items-center rounded-2xl bg-purple/80 text-white shadow-xl"><FlaskConical size={27}/></span>
  </div>
}

function DashboardSkeleton() {
  return <div className="animate-pulse space-y-6" aria-label="Loading dashboard">
    <div className="h-72 rounded-[2rem] bg-slate-200"/>
    <div className="grid gap-4 sm:grid-cols-3">{[1,2,3].map(item => <div key={item} className="h-36 rounded-3xl bg-white"/>)}</div>
    <div className="grid gap-4 lg:grid-cols-2">{[1,2,3,4].map(item => <div key={item} className="h-48 rounded-3xl bg-white"/>)}</div>
  </div>
}
