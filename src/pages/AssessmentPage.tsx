import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, BarChart3, Check, CheckCircle2, ChevronLeft,
  LoaderCircle, LockKeyhole, Send, ShieldCheck, Sparkles, X
} from 'lucide-react'
import { DashboardShell } from '../components/DashboardShell'
import { request } from '../lib/api'
import { isUuid } from '../lib/identifiers'

interface Question { id: string; position: number; prompt: string; options: string[] }
interface AssessmentData {
  assessment: { id: string; kind: 'pretest' | 'session' | 'posttest'; title: string; sessionNumber: number | null }
  questions: Question[]
}

export function AssessmentPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState<AssessmentData | null>(null)
  const [error, setError] = useState('')
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [reviewing, setReviewing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [result, setResult] = useState<{ score: number; total: number; percentage: number } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!isUuid(id)) {
      setError('The assessment link is missing a valid ID.')
      return
    }
    request<AssessmentData>(`/student/assessments/${id}`).then(setData).catch(error => setError(error.message))
  }, [id])

  const submit = async () => {
    if (!data || !isUuid(id)) return
    setBusy(true)
    setError('')
    try {
      const response = await request<{ score: number; total: number; percentage: number }>(`/student/assessments/${id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers: data.questions.map(question => ({ questionId: question.id, selectedOption: answers[question.id] })) })
      })
      setConfirming(false)
      setResult(response)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not submit assessment.')
      setConfirming(false)
    } finally {
      setBusy(false)
    }
  }

  if (error && !data) return <DashboardShell label="Assessment"><div className="page-enter"><button onClick={() => navigate(-1)} className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-xl px-2 font-extrabold text-science hover:bg-teal-50"><ArrowLeft/>Go back</button><div className="student-card border-amber-100 bg-amber-50 p-5 text-amber-900">{error}</div></div></DashboardShell>
  if (!data) return <DashboardShell label="Assessment"><AssessmentSkeleton/></DashboardShell>
  if (result) return <AssessmentResult data={data} result={result}/>

  const question = data.questions[index]
  if (!question) return <DashboardShell label="Assessment"><div className="student-card p-6 text-center text-slate-600">This assessment has no available questions.</div></DashboardShell>
  const answeredCount = Object.keys(answers).length
  const allAnswered = answeredCount === data.questions.length
  const questionPercent = (index + 1) / data.questions.length * 100
  const typeLabel = data.assessment.kind === 'pretest' ? 'Overall Pre-Test' : data.assessment.kind === 'posttest' ? 'Overall Post-Test' : `Session ${data.assessment.sessionNumber} Assessment`

  return <DashboardShell label={data.assessment.title}>
    <div className="page-enter mx-auto max-w-4xl">
      <button onClick={() => navigate(-1)} className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-extrabold text-science transition hover:bg-teal-50"><ArrowLeft size={18}/>Exit assessment</button>

      <header className="science-grid relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-navy to-[#1d4f6d] p-5 text-white shadow-xl shadow-navy/10 sm:p-7">
        <div className="absolute -right-12 -top-16 h-48 w-48 rounded-full bg-sky/15 blur-xl"/>
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div><div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-extrabold uppercase tracking-[.14em] text-cyan-100"><ShieldCheck size={15}/>Official assessment</div><h1 className="mt-3 text-2xl sm:text-3xl">{typeLabel}</h1><p className="mt-1 text-sm text-cyan-50/80">Your first submitted attempt is saved as your official result.</p></div>
          <div className="shrink-0 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 text-center"><p className="text-2xl font-extrabold">{answeredCount}/{data.questions.length}</p><p className="text-xs font-bold text-cyan-100">answered</p></div>
        </div>
      </header>

      <div className="mt-5 student-card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4 sm:px-8">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-extrabold text-science">{reviewing ? 'Review your answers' : `Question ${index + 1} of ${data.questions.length}`}</span>
            <span className="font-bold text-slate-500">{Math.round(questionPercent)}% through</span>
          </div>
          <div className="progress-track mt-3"><div className="progress-value" style={{ width: `${reviewing ? 100 : questionPercent}%` }}/></div>
        </div>

        <div className="p-5 sm:p-8 lg:p-10">
          {reviewing
            ? <ReviewAnswers data={data} answers={answers} setIndex={setIndex} setReviewing={setReviewing} allAnswered={allAnswered} openConfirmation={() => setConfirming(true)} error={error}/>
            : <QuestionCard question={question} selected={answers[question.id]} select={value => setAnswers(current => ({ ...current, [question.id]: value }))}/>}
        </div>

        {!reviewing && <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4 sm:px-8">
          <button disabled={index === 0} onClick={() => setIndex(index - 1)} className="secondary"><ChevronLeft size={19}/><span className="hidden sm:inline">Previous</span></button>
          {index < data.questions.length - 1
            ? <button disabled={answers[question.id] === undefined} onClick={() => setIndex(index + 1)} className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-science px-5 py-2.5 font-extrabold text-white shadow-md transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-40">Next<ArrowRight size={18}/></button>
            : <button disabled={answers[question.id] === undefined} onClick={() => setReviewing(true)} className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-science px-5 py-2.5 font-extrabold text-white shadow-md transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-40">Review answers<CheckCircle2 size={18}/></button>}
        </div>}
      </div>
    </div>

    {confirming && <SubmitConfirmation answered={answeredCount} total={data.questions.length} busy={busy} cancel={() => setConfirming(false)} submit={submit}/>}
  </DashboardShell>
}

function QuestionCard({ question, selected, select }: { question: Question; selected: number | undefined; select: (value: number) => void }) {
  return <div className="page-enter">
    <p className="eyebrow">Choose the best answer</p>
    <h2 className="mt-3 text-xl leading-relaxed text-navy sm:text-2xl">{question.prompt}</h2>
    <div className="mt-7 grid gap-3">{question.options.map((option, optionIndex) => {
      const chosen = selected === optionIndex
      return <button key={optionIndex} aria-pressed={chosen} onClick={() => select(optionIndex)} className={`group flex min-h-[4.5rem] w-full items-center gap-4 rounded-2xl border p-4 text-left transition duration-200 active:scale-[.99] ${chosen ? 'border-science bg-teal-50 shadow-md shadow-teal-700/10 ring-2 ring-teal-100' : 'border-slate-200 bg-white hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-sm'}`}>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl font-extrabold transition ${chosen ? 'bg-science text-white' : 'bg-slate-100 text-slate-600 group-hover:bg-teal-100 group-hover:text-science'}`}>{chosen ? <Check size={19} strokeWidth={3}/> : String.fromCharCode(65 + optionIndex)}</span>
        <span className={`flex-1 leading-6 ${chosen ? 'font-bold text-navy' : 'text-slate-700'}`}>{option}</span>
      </button>
    })}</div>
  </div>
}

function ReviewAnswers({ data, answers, setIndex, setReviewing, allAnswered, openConfirmation, error }: {
  data: AssessmentData
  answers: Record<string, number>
  setIndex: (index: number) => void
  setReviewing: (reviewing: boolean) => void
  allAnswered: boolean
  openConfirmation: () => void
  error: string
}) {
  return <div className="page-enter">
    <div className="flex items-start gap-3 rounded-2xl bg-sky-50 p-4 text-sm leading-6 text-sky-900"><BarChart3 className="mt-0.5 shrink-0" size={19}/><p>Check every answer before submitting. You can return to any question and make changes.</p></div>
    <div className="mt-6 grid gap-3 sm:grid-cols-2">{data.questions.map((item, itemIndex) => {
      const answer = answers[item.id]
      return <button key={item.id} onClick={() => { setIndex(itemIndex); setReviewing(false) }} className="flex min-h-20 items-center gap-3 rounded-2xl border border-slate-200 p-4 text-left transition hover:-translate-y-0.5 hover:border-teal-200 hover:bg-teal-50">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-extrabold ${answer === undefined ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>{itemIndex + 1}</span>
        <span className="min-w-0 flex-1"><span className="line-clamp-2 text-sm font-bold text-navy">{item.prompt}</span><span className="mt-1 block text-xs text-slate-500">{answer === undefined ? 'Not answered' : `Selected: ${String.fromCharCode(65 + answer)}`}</span></span>
      </button>
    })}</div>
    {error && <p role="alert" className="mt-5 rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-800">{error}</p>}
    <button disabled={!allAnswered} onClick={openConfirmation} className="primary mt-7"><Send size={18}/>Submit official attempt</button>
  </div>
}

function SubmitConfirmation({ answered, total, busy, cancel, submit }: { answered: number; total: number; busy: boolean; cancel: () => void; submit: () => Promise<void> }) {
  return <div className="fixed inset-0 z-50 grid place-items-end bg-navy/65 p-0 backdrop-blur-sm sm:place-items-center sm:p-5" role="dialog" aria-modal="true" aria-labelledby="submit-title">
    <div className="pop-in w-full max-w-md rounded-t-[2rem] bg-white p-6 shadow-2xl sm:rounded-[2rem] sm:p-8">
      <button onClick={cancel} disabled={busy} className="icon-button float-right text-slate-500" aria-label="Close confirmation"><X/></button>
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-700"><LockKeyhole size={25}/></span>
      <h2 id="submit-title" className="mt-5 text-2xl text-navy">Submit your official attempt?</h2>
      <p className="mt-3 text-sm leading-6 text-slate-600">You answered {answered} of {total} questions. After submission, this official attempt cannot be restarted or replaced.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <button disabled={busy} onClick={cancel} className="secondary">Keep reviewing</button>
        <button disabled={busy} onClick={() => void submit()} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-science px-5 py-3 font-extrabold text-white shadow-lg transition hover:bg-teal-700 disabled:opacity-50">{busy ? <LoaderCircle className="animate-spin" size={19}/> : <Send size={18}/>}Submit now</button>
      </div>
    </div>
  </div>
}

function AssessmentResult({ data, result }: { data: AssessmentData; result: { score: number; total: number; percentage: number } }) {
  return <DashboardShell label="Assessment complete">
    <div className="page-enter relative mx-auto max-w-2xl overflow-hidden rounded-[2rem] border border-emerald-100 bg-white p-6 text-center shadow-2xl shadow-emerald-900/10 sm:p-10">
      <Celebration/>
      <div className="relative">
        <span className="pop-in mx-auto grid h-20 w-20 place-items-center rounded-[1.75rem] bg-gradient-to-br from-emerald-400 to-science text-white shadow-xl shadow-emerald-700/20"><CheckCircle2 size={42}/></span>
        <p className="eyebrow mt-6">Official attempt saved</p>
        <h1 className="mt-2 text-3xl text-navy sm:text-4xl">Assessment complete!</h1>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-slate-600">Your answers and score were saved successfully to your learning record.</p>

        <div className="mx-auto mt-7 grid max-w-md grid-cols-2 gap-3">
          <div className="rounded-2xl bg-teal-50 p-5"><p className="text-xs font-extrabold uppercase tracking-wide text-science">Score</p><p className="mt-1 font-heading text-4xl font-extrabold text-navy">{result.score}/{result.total}</p></div>
          <div className="rounded-2xl bg-sky-50 p-5"><p className="text-xs font-extrabold uppercase tracking-wide text-sky-700">Percentage</p><p className="mt-1 font-heading text-4xl font-extrabold text-navy">{Math.round(result.percentage)}%</p></div>
        </div>

        {data.assessment.kind === 'pretest' && <p className="mx-auto mt-5 max-w-lg rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">The pre-test measures your starting knowledge. Correct answers are not shown, and no passing score is required to continue.</p>}
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link to="/student" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-science px-6 py-3 font-extrabold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-teal-700">Return to dashboard<ArrowRight size={18}/></Link>
          <Link to="/progress" className="secondary">View progress</Link>
        </div>
      </div>
    </div>
  </DashboardShell>
}

function Celebration() {
  return <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    <Sparkles className="float-soft absolute left-8 top-10 text-sun" size={25}/>
    <span className="absolute right-12 top-12 h-3 w-3 rotate-45 rounded-sm bg-purple"/>
    <span className="absolute bottom-20 left-14 h-3 w-3 rounded-full bg-sky"/>
    <span className="absolute bottom-28 right-10 h-4 w-2 rotate-12 rounded-full bg-sun"/>
  </div>
}

function AssessmentSkeleton() {
  return <div className="mx-auto max-w-4xl animate-pulse space-y-5" aria-label="Loading assessment"><div className="h-10 w-40 rounded-xl bg-slate-200"/><div className="h-40 rounded-3xl bg-slate-200"/><div className="h-[30rem] rounded-3xl bg-white"/></div>
}
