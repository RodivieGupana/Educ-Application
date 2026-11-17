import { useEffect, useState, type ElementType } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, BarChart3, CheckCircle2, FlaskConical, Target, TrendingUp } from 'lucide-react'
import { DashboardShell } from '../components/DashboardShell'
import { request } from '../lib/api'

interface Score {
  kind?: string
  session_number?: number
  title?: string
  score: number | null
  total_items: number | null
  percentage: number | null
  submitted_at: string | null
}
interface Results { pretest: Score | null; posttest: Score | null; improvement: number | null; sessions: Score[] }

export function ResultsPage() {
  const [data, setData] = useState<Results | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    request<Results>('/student/results').then(setData).catch(error => setError(error.message))
  }, [])

  return <DashboardShell label="Progress">
    <div className="page-enter">
      <Link to="/student" className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-extrabold text-science transition hover:bg-teal-50"><ArrowLeft size={18}/>Back to dashboard</Link>
      {error
        ? <div role="alert" className="student-card border-red-100 bg-red-50 p-5 text-red-800">{error}</div>
        : !data
          ? <ResultsSkeleton/>
          : <ResultsContent data={data}/>}
    </div>
  </DashboardShell>
}

function ResultsContent({ data }: { data: Results }) {
  const completedSessions = data.sessions.filter(item => item.score !== null).length
  return <>
    <header className="science-grid relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-navy via-[#173f5f] to-teal-800 p-6 text-white shadow-xl shadow-navy/10 sm:p-9">
      <div className="absolute -right-12 -top-20 h-64 w-64 rounded-full bg-sky/15 blur-2xl"/>
      <div className="relative max-w-3xl">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-extrabold uppercase tracking-[.16em] text-cyan-100"><TrendingUp size={16}/>Saved learning record</span>
        <h1 className="mt-4 text-3xl sm:text-4xl">Your learning progress</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-cyan-50/90 sm:text-base">Every value below comes directly from your official saved assessment records.</p>
        <div className="mt-6 flex flex-wrap gap-3 text-sm font-bold text-cyan-50"><span className="rounded-xl bg-white/10 px-3 py-2">{completedSessions}/8 sessions assessed</span>{data.improvement !== null && <span className="rounded-xl bg-white/10 px-3 py-2">{formatDifference(data.improvement)} percentage-point change</span>}</div>
      </div>
    </header>

    <section aria-labelledby="overall-results" className="mt-8">
      <p className="eyebrow">Overall assessments</p>
      <h2 id="overall-results" className="mt-1 text-2xl text-navy sm:text-3xl">Pre-test and post-test</h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <ScoreCard label="Overall Pre-Test" score={data.pretest} icon={FlaskConical} tone="purple"/>
        <ScoreCard label="Overall Post-Test" score={data.posttest} icon={Target} tone="teal"/>
        <article className="student-card p-5">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-sky-50 text-sky-600"><ArrowUpRight size={22}/></span>
          <p className="mt-4 text-xs font-extrabold uppercase tracking-wide text-slate-400">Learning difference</p>
          <p className="mt-2 font-heading text-3xl font-extrabold text-navy">{data.improvement === null ? '—' : formatDifference(data.improvement)}</p>
          <p className="mt-1 text-sm text-slate-500">{data.improvement === null ? 'Complete both overall tests' : 'percentage points'}</p>
        </article>
      </div>
    </section>

    <section aria-labelledby="session-performance" className="mt-10">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="eyebrow">Session performance</p><h2 id="session-performance" className="mt-1 text-2xl text-navy sm:text-3xl">Assessment results by session</h2></div>
        <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-500"><BarChart3 size={18} className="text-science"/>{completedSessions} completed</span>
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-2">{data.sessions.map((item, index) => <SessionResult key={item.session_number} score={item} index={index}/>)}</div>
    </section>
  </>
}

function ScoreCard({ label, score, icon: Icon, tone }: { label: string; score: Score | null; icon: ElementType; tone: 'purple' | 'teal' }) {
  const complete = score?.score !== null && score?.score !== undefined
  return <article className="student-card p-5">
    <span className={`grid h-11 w-11 place-items-center rounded-2xl ${tone === 'purple' ? 'bg-violet-50 text-purple' : 'bg-teal-50 text-science'}`}><Icon size={22}/></span>
    <p className="mt-4 text-xs font-extrabold uppercase tracking-wide text-slate-400">{label}</p>
    <p className="mt-2 font-heading text-3xl font-extrabold text-navy">{complete ? `${score!.score}/${score!.total_items}` : '—'}</p>
    <p className="mt-1 text-sm text-slate-500">{score?.percentage === null || score?.percentage === undefined ? 'Not completed' : `${Number(score.percentage).toFixed(1)}%`}</p>
    {score?.percentage !== null && score?.percentage !== undefined && <div className="progress-track mt-4"><div className="progress-value" style={{ width: `${Math.min(100, Number(score.percentage))}%` }}/></div>}
  </article>
}

function SessionResult({ score, index }: { score: Score; index: number }) {
  const complete = score.score !== null
  const percentage = Number(score.percentage ?? 0)
  return <article className="student-card stagger-card p-5" style={{ animationDelay: `${Math.min(index * 45, 300)}ms` }}>
    <div className="flex items-start gap-4">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl font-extrabold ${complete ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{complete ? <CheckCircle2 size={20}/> : score.session_number}</span>
      <div className="min-w-0 flex-1"><p className="text-xs font-extrabold uppercase tracking-wide text-slate-400">Session {score.session_number}</p><h3 className="mt-1 text-base leading-snug text-navy">{score.title}</h3></div>
      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold ${complete ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{complete ? `${score.score}/${score.total_items}` : 'Not completed'}</span>
    </div>
    <div className="mt-4"><div className="progress-track"><div className="progress-value" style={{ width: `${Math.min(100, percentage)}%` }}/></div><div className="mt-2 flex justify-between text-xs font-bold text-slate-500"><span>{complete ? 'Official result saved' : 'Assessment pending'}</span><span>{complete ? `${percentage.toFixed(1)}%` : '0%'}</span></div></div>
  </article>
}

function formatDifference(value: number) {
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)}`
}

function ResultsSkeleton() {
  return <div className="animate-pulse space-y-6" aria-label="Loading results"><div className="h-64 rounded-[2rem] bg-slate-200"/><div className="grid gap-4 sm:grid-cols-3">{[1,2,3].map(item => <div key={item} className="h-44 rounded-3xl bg-white"/>)}</div><div className="grid gap-4 lg:grid-cols-2">{[1,2,3,4].map(item => <div key={item} className="h-40 rounded-3xl bg-white"/>)}</div></div>
}
