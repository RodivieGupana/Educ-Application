import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpenCheck, CheckCircle2, Eye, FileWarning, LoaderCircle, Radio, Users } from 'lucide-react'
import { DashboardShell } from '../components/DashboardShell'
import { request } from '../lib/api'
import { isUuid } from '../lib/identifiers'
import { groupOverallVersions } from '../lib/overallVersions'

interface Student {
  id: string
  research_id: string
  full_name: string
  grade_level: string
  section: string
  learning_mode: 'A' | 'B' | 'C' | null
  sessions_completed: number
}

interface ReadinessSession {
  id: string
  session_number: number
  title: string
  status: string
  read_parts: number
  audio_parts: number
  video_parts: number
  audio_assets: number
  video_assets: number
  assessment_id: string | null
  assessment_items: number
  missing_keys: number
}

interface Overall {
  id: string
  kind: 'pretest' | 'posttest'
  status: string
  item_count: number
  missing_keys: number
  active_for_students: boolean
  source_version: string | null
  source_name: string | null
  official_attempts: number
  created_at: string
}

export function TeacherDashboard() {
  const [students, setStudents] = useState<Student[]>([])
  const [sessions, setSessions] = useState<ReadinessSession[]>([])
  const [overall, setOverall] = useState<Overall[]>([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const overallVersions = useMemo(() => groupOverallVersions(overall), [overall])

  const load = () => Promise.all([
    request<{ students: Student[] }>('/teacher/students'),
    request<{ sessions: ReadinessSession[]; overall: Overall[] }>('/teacher/content-readiness')
  ]).then(([studentData, content]) => {
    setStudents(studentData.students)
    setSessions(content.sessions)
    setOverall(content.overall)
  }).catch(error => setMessage(error.message)).finally(() => setLoading(false))

  useEffect(() => { void load() }, [])

  const assign = async (student: Student, mode: 'A' | 'B' | 'C') => {
    setMessage('')
    if (!isUuid(student.id)) {
      setMessage('This student record has an invalid ID. Reload the dashboard before assigning a mode.')
      return
    }
    try {
      await request(`/teacher/students/${student.id}/mode`, {
        method: 'PATCH',
        body: JSON.stringify({ mode, reason: 'Teacher research-group assignment' })
      })
      setMessage(`${student.research_id} assigned to Mode ${mode}.`)
      await load()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not assign mode.')
    }
  }

  const publishSession = async (session: ReadinessSession) => {
    setMessage('')
    try {
      await request(`/teacher/sessions/${session.session_number}/publish`, { method: 'POST' })
      setMessage(`Session ${session.session_number} published.`)
      await load()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not publish session.')
    }
  }

  if (loading) return <DashboardShell label="Teacher"><div className="grid min-h-64 place-items-center"><LoaderCircle className="animate-spin text-leaf"/></div></DashboardShell>

  return <DashboardShell label="Teacher research administration">
    <section className="rounded-3xl bg-ink p-7 text-white">
      <p className="text-teal-100">SCISENSE administration</p>
      <h1 className="mt-2 text-4xl">Research learning control center</h1>
      <p className="mt-3 max-w-3xl text-teal-50">Assign fixed learning modes, preview source lessons, review instruments, and monitor completion without changing official attempts.</p>
    </section>

    {message && <div role="status" className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{message}</div>}

    <div className="mt-6 grid gap-4 sm:grid-cols-3">
      <Stat icon={Users} label="Registered students" value={students.length}/>
      <Stat icon={Radio} label="Modes assigned" value={students.filter(student => student.learning_mode).length}/>
      <Stat icon={BookOpenCheck} label="Published sessions" value={`${sessions.filter(session => session.status === 'published').length}/8`}/>
    </div>
    <a href="/api/teacher/export.csv" className="mt-4 inline-flex rounded-lg bg-teal-50 px-4 py-2 text-sm font-bold text-leaf">Export de-identified CSV</a>

    <section className="mt-8">
      <h2 className="text-2xl">Student mode assignment</h2>
      <p className="mt-1 text-sm text-slate-500">Assignments are audited. A mode cannot be changed after intervention progress starts.</p>
      <div className="mt-4 overflow-x-auto rounded-2xl bg-white shadow-card">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="bg-slate-50 text-slate-500"><tr><th className="p-4">Research ID</th><th className="p-4">Student</th><th className="p-4">Class</th><th className="p-4">Mode</th><th className="p-4">Progress</th></tr></thead>
          <tbody>
            {students.map(student => <tr key={student.id} className="border-t">
              <td className="p-4 font-bold text-leaf">{student.research_id}</td>
              <td className="p-4">{student.full_name}</td>
              <td className="p-4">{student.grade_level} · {student.section}</td>
              <td className="p-4"><select aria-label={`Assign mode to ${student.full_name}`} className="rounded-lg border px-3 py-2" value={student.learning_mode ?? ''} onChange={event => void assign(student, event.target.value as 'A' | 'B' | 'C')}><option value="" disabled>Unassigned</option><option value="A">A · Read & Explore</option><option value="B">B · Listen & Learn</option><option value="C">C · Watch & Learn</option></select></td>
              <td className="p-4">{student.sessions_completed}/8</td>
            </tr>)}
            {!students.length && <tr><td colSpan={5} className="p-8 text-center text-slate-500">No registered students yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>

    <section className="mt-8">
      <h2 className="text-2xl">Overall instruments</h2>
      <p className="mt-1 text-sm text-slate-500">The newest intended 30-item version of each instrument is shown here.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {overallVersions.current.map(item => <OverallInstrumentCard key={item.id} item={item}/>)}
      </div>
      {overallVersions.previous.length > 0 && <details className="mt-4 rounded-2xl border border-slate-200 bg-white shadow-card">
        <summary className="cursor-pointer list-none px-5 py-4 font-bold text-navy marker:hidden">View Previous Versions <span className="ml-2 rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600">{overallVersions.previous.length}</span></summary>
        <div className="grid gap-4 border-t border-slate-100 p-4 sm:grid-cols-2">
          {overallVersions.previous.map(item => <OverallInstrumentCard key={item.id} item={item} historical/>)}
        </div>
      </details>}
    </section>

    <section className="mt-8">
      <h2 className="text-2xl">Session readiness</h2>
      <p className="mt-1 text-sm text-slate-500">To publish a session, publish its assessment and prepare one complete learning mode. Audio and video become available as you publish each recording.</p>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {sessions.map(session => <article key={session.id} className="rounded-2xl bg-white p-5 shadow-card">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-leaf">Session {session.session_number}</p><h3 className="mt-1 font-sans text-lg font-bold">{session.title}</h3></div><Status status={session.status}/></div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs"><Readiness label="Read" value={`${session.read_parts} parts`} ready={session.read_parts > 0}/><Readiness label="Audio" value={`${session.audio_assets}/${session.audio_parts}`} ready={session.audio_parts > 0 && session.audio_assets >= session.audio_parts}/><Readiness label="Video" value={`${session.video_assets}/${session.video_parts}`} ready={session.video_parts > 0 && session.video_assets >= session.video_parts}/></div>
          <p className={`mt-4 text-sm ${session.missing_keys ? 'text-amber-800' : 'text-emerald-700'}`}>{session.assessment_items}/5 assessment items · {session.missing_keys} missing keys</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to={`/teacher/preview/${session.session_number}`} className="inline-flex items-center gap-2 rounded-lg bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900"><Eye size={16}/>Preview Session</Link>
            {isUuid(session.assessment_id)
              ? <Link to={`/teacher/assessment/${session.assessment_id}`} className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-bold">Review assessment</Link>
              : <span className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-500">Assessment not imported</span>}
            {session.status !== 'published' && <button onClick={() => void publishSession(session)} className="rounded-lg bg-leaf px-4 py-2 text-sm font-bold text-white">Publish session</button>}
          </div>
        </article>)}
      </div>
    </section>

    <section className="mt-8 rounded-2xl bg-white p-5 shadow-card">
      <h2 className="text-2xl">Audio and video assets</h2>
      <p className="mt-1 text-sm text-slate-500">Upload and publish the authorized recordings for each session. Missing resources remain clearly unavailable to students.</p>
      <div className="mt-4 flex flex-wrap gap-2">{sessions.map(session => <Link key={session.id} to={`/teacher/media/${session.session_number}`} className="rounded-lg bg-teal-50 px-4 py-2 text-sm font-bold text-leaf">Session {session.session_number} media</Link>)}</div>
    </section>
  </DashboardShell>
}

function Stat({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: string | number }) {
  return <article className="rounded-2xl bg-white p-5 shadow-card"><Icon className="text-leaf"/><p className="mt-3 text-2xl font-bold">{value}</p><p className="text-sm text-slate-500">{label}</p></article>
}

function Status({ status }: { status: string }) {
  return <span className={`rounded-full px-3 py-1 text-xs font-bold ${status === 'published' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{status}</span>
}

function OverallInstrumentCard({ item, historical = false }: { item: Overall; historical?: boolean }) {
  const versionLabel = item.active_for_students ? 'Active for students' : historical ? 'Previous version' : item.status === 'draft' ? 'Draft version' : 'Current selection'
  return <article className={`rounded-2xl bg-white p-5 ${historical ? 'border border-slate-200' : 'shadow-card'}`}>
    <div className="flex items-start justify-between gap-3"><div><h3 className="font-sans text-lg font-bold">{item.kind === 'pretest' ? 'Overall Pre-Test' : 'Overall Post-Test'}</h3><p className="mt-1 break-all text-xs text-slate-400">{item.source_version ?? 'Legacy version'}</p></div><Status status={item.status}/></div>
    <p className="mt-3 text-sm text-slate-500">{item.item_count}/30 items · {item.missing_keys} missing keys</p>
    <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold"><span className={`rounded-full px-2.5 py-1 ${item.active_for_students ? 'bg-emerald-100 text-emerald-700' : item.status === 'draft' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>{versionLabel}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">{item.official_attempts} official attempts</span></div>
    {isUuid(item.id)
      ? <Link to={`/teacher/assessment/${item.id}`} className="mt-4 inline-flex rounded-lg bg-teal-50 px-4 py-2 text-sm font-bold text-leaf">{historical ? 'Open version' : 'Manage instrument'}</Link>
      : <p className="mt-4 text-sm font-semibold text-amber-800">Instrument record is unavailable.</p>}
  </article>
}

function Readiness({ label, value, ready }: { label: string; value: string; ready: boolean }) {
  return <div className={`rounded-xl p-3 ${ready ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-50 text-slate-500'}`}>{ready ? <CheckCircle2 className="mx-auto mb-1" size={17}/> : <FileWarning className="mx-auto mb-1" size={17}/>}<strong>{label}</strong><br/>{value}</div>
}
