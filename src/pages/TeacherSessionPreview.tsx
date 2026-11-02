import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Eye, LoaderCircle, Volume2 } from 'lucide-react'
import { DashboardShell } from '../components/DashboardShell'
import { request } from '../lib/api'

interface PreviewPart { id:string;part_number:number;title:string;body:string;source_locator:string }
interface PreviewTerm { id:string;term:string;simple_meaning:string;example:string|null;bisaya:string|null;tagalog:string|null;source_locator:string }
interface PreviewCheck { id:string;position:number;prompt:string;source_locator:string }
interface PreviewQuestion { id:string;position:number;prompt:string;options:string[];correct_option:number|null;explanation:string|null;source_locator:string }
interface PreviewData {
  preview:true
  persisted:false
  session:{id:string;session_number:number;title:string;objective:string;status:string}
  parts:PreviewPart[]
  vocabulary:PreviewTerm[]
  storyChecks:PreviewCheck[]
  assessment:{id:string;title:string;status:string}|null
  questions:PreviewQuestion[]
}

export function TeacherSessionPreview(){
  const {number}=useParams()
  const[data,setData]=useState<PreviewData|null>(null)
  const[error,setError]=useState('')
  const[partIndex,setPartIndex]=useState(0)
  const[visited,setVisited]=useState<Set<number>>(()=>new Set([0]))
  const[selectedTerm,setSelectedTerm]=useState<PreviewTerm|null>(null)
  const[checkResponses,setCheckResponses]=useState<Record<string,string>>({})
  const[questionIndex,setQuestionIndex]=useState(0)
  const[answers,setAnswers]=useState<Record<string,number>>({})
  const[assessmentChecked,setAssessmentChecked]=useState(false)

  useEffect(()=>{request<PreviewData>(`/teacher/sessions/${number}/preview`).then(setData).catch(error=>setError(error.message))},[number])
  const visit=(index:number)=>{setPartIndex(index);setVisited(current=>new Set(current).add(index))}
  if(error)return <DashboardShell label="Teacher preview"><Link to="/teacher" className="mb-5 inline-flex items-center gap-2 text-sm font-bold text-leaf"><ArrowLeft size={17}/>Teacher dashboard</Link><div role="alert" className="rounded-2xl bg-red-50 p-5 text-red-800">{error}</div></DashboardShell>
  if(!data)return <DashboardShell label="Teacher preview"><div className="grid min-h-64 place-items-center"><LoaderCircle className="animate-spin text-leaf"/></div></DashboardShell>
  const part=data.parts[partIndex]
  const readingPercent=data.parts.length?Math.round(visited.size/data.parts.length*100):0
  return <DashboardShell label="Teacher preview">
    <Link to="/teacher" className="mb-5 inline-flex items-center gap-2 text-sm font-bold text-leaf"><ArrowLeft size={17}/>Teacher dashboard</Link>
    <div className={`mb-5 flex items-start gap-3 rounded-2xl border p-4 ${data.session.status==='published'?'border-teal-200 bg-teal-50 text-teal-900':'border-amber-300 bg-amber-50 text-amber-950'}`}><Eye className="mt-0.5 shrink-0"/><div><p className="font-bold">{data.session.status==='published'?'Teacher Preview — Published Session':'Teacher Preview — Not Published'}</p><p className="text-sm">Preview interactions stay in this browser page. No student progress, story responses, assessment attempts, or scores are saved.</p></div></div>
    <header className="rounded-3xl bg-ink p-6 text-white sm:p-8"><p className="flex items-center gap-2 text-sm font-bold text-teal-100"><BookOpen size={18}/>Read & Explore preview</p><h1 className="mt-2 text-3xl sm:text-4xl">Session {data.session.session_number}: {data.session.title}</h1><p className="mt-3 max-w-3xl text-teal-50">{data.session.objective}</p><div className="mt-5 flex items-center gap-3"><div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15"><div className="h-full bg-sun transition-all" style={{width:`${readingPercent}%`}}/></div><span className="text-sm font-bold">{readingPercent}% explored</span></div></header>
    {part?<div className="mt-6 grid gap-6 lg:grid-cols-[1fr_18rem]"><main className="rounded-3xl bg-white p-5 shadow-card sm:p-8"><p className="text-xs font-bold uppercase tracking-[.18em] text-leaf">Part {part.part_number} of {data.parts.length}</p><h2 className="mt-2 text-3xl">{part.title}</h2><div className="mt-6 space-y-4 text-[1.05rem] leading-8 text-slate-700"><PreviewText text={part.body} terms={data.vocabulary} onSelect={setSelectedTerm}/></div><div className="mt-8 flex items-center justify-between gap-3"><button disabled={partIndex===0} onClick={()=>visit(partIndex-1)} className="rounded-xl border px-4 py-2 font-bold disabled:opacity-40">Previous</button><button disabled={partIndex===data.parts.length-1} onClick={()=>visit(partIndex+1)} className="inline-flex items-center gap-2 rounded-xl bg-leaf px-5 py-3 font-bold text-white disabled:opacity-40">Next section<ArrowRight size={18}/></button></div><p className="mt-4 text-xs text-slate-400">Source: {part.source_locator}</p></main><aside className="space-y-4"><div className="rounded-2xl bg-white p-5 shadow-card"><h2 className="font-sans text-lg font-bold">Story sections</h2><div className="mt-3 space-y-2">{data.parts.map((item,index)=><button key={item.id} onClick={()=>visit(index)} className={`flex w-full items-center gap-3 rounded-xl p-3 text-left text-sm ${index===partIndex?'bg-teal-50 text-leaf':'hover:bg-slate-50'}`}><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${visited.has(index)?'bg-emerald-100 text-emerald-700':'bg-slate-100'}`}>{visited.has(index)?<CheckCircle2 size={16}/>:item.part_number}</span><span className="line-clamp-2">{item.title}</span></button>)}</div></div><div className="rounded-2xl bg-white p-5 shadow-card"><h2 className="font-sans text-lg font-bold">Vocabulary</h2><div className="mt-3 flex flex-wrap gap-2">{data.vocabulary.map(term=><button key={term.id} onClick={()=>setSelectedTerm(term)} className="rounded-full bg-teal-50 px-3 py-1.5 text-sm font-semibold text-leaf">{term.term}</button>)}</div></div></aside></div>:<div className="mt-6 rounded-2xl bg-amber-50 p-5 text-amber-900">No Read & Explore story sections were found.</div>}
    <section className="mt-6 rounded-3xl bg-white p-6 shadow-card sm:p-8"><h2 className="text-2xl">Comprehension checks</h2><p className="mt-1 text-sm text-slate-500">Test the response fields below. Preview responses are intentionally not saved.</p><div className="mt-5 space-y-5">{data.storyChecks.map(check=><div key={check.id}><label className="label" htmlFor={`preview-${check.id}`}>{check.position}. {check.prompt}</label><textarea id={`preview-${check.id}`} className="field min-h-24" value={checkResponses[check.id]??''} onChange={event=>setCheckResponses({...checkResponses,[check.id]:event.target.value})} placeholder="Type a preview response…"/><p className="mt-1 text-xs text-slate-400">Not saved · {check.source_locator}</p></div>)}</div></section>
    <PreviewAssessment questions={data.questions} title={data.assessment?.title??'Session assessment'} status={data.assessment?.status??'missing'} index={questionIndex} setIndex={setQuestionIndex} answers={answers} setAnswers={setAnswers} checked={assessmentChecked} setChecked={setAssessmentChecked}/>
    {selectedTerm&&<PreviewVocabularyDialog term={selectedTerm} onClose={()=>setSelectedTerm(null)}/>} 
  </DashboardShell>
}

function PreviewText({text,terms,onSelect}:{text:string;terms:PreviewTerm[];onSelect:(term:PreviewTerm)=>void}){
  const pattern=useMemo(()=>new RegExp(`(${terms.map(term=>term.term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).sort((a,b)=>b.length-a.length).join('|')})`,'gi'),[terms])
  return <>{text.split(/\n\n/).map((paragraph,index)=><p key={index}>{terms.length?paragraph.split(pattern).map((piece,pieceIndex)=>{const term=terms.find(item=>item.term.toLowerCase()===piece.toLowerCase());return term?<button key={pieceIndex} onClick={()=>onSelect(term)} className="rounded bg-amber-100 px-1 font-bold text-amber-900 underline decoration-dotted underline-offset-4">{piece}</button>:piece}):paragraph}</p>)}</>
}

function PreviewVocabularyDialog({term,onClose}:{term:PreviewTerm;onClose:()=>void}){
  const speak=()=>{speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(term.term))}
  return <div className="fixed inset-0 z-50 grid place-items-end bg-ink/50 sm:place-items-center sm:p-5" role="dialog" aria-modal="true" aria-labelledby="preview-vocab-title"><div className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl sm:p-8"><p className="text-xs font-bold uppercase tracking-widest text-leaf">Teacher vocabulary preview</p><h2 id="preview-vocab-title" className="mt-1 text-4xl">{term.term}</h2><button onClick={speak} className="mt-3 inline-flex items-center gap-2 rounded-full bg-teal-50 px-4 py-2 text-sm font-bold text-leaf"><Volume2 size={17}/>Pronounce</button><dl className="mt-6 space-y-4"><div><dt className="text-sm font-bold text-slate-500">English meaning</dt><dd>{term.simple_meaning}</dd></div>{term.example&&<div><dt className="text-sm font-bold text-slate-500">Example</dt><dd>{term.example}</dd></div>}<div><dt className="text-sm font-bold text-slate-500">Bisaya</dt><dd>{term.bisaya||'Not supplied in the source.'}</dd></div><div><dt className="text-sm font-bold text-slate-500">Tagalog</dt><dd>{term.tagalog||'Not supplied in the source.'}</dd></div></dl><p className="mt-5 text-xs text-slate-400">Source: {term.source_locator}</p><button onClick={onClose} className="primary mt-6">Close preview</button></div></div>
}

function PreviewAssessment({questions,title,status,index,setIndex,answers,setAnswers,checked,setChecked}:{questions:PreviewQuestion[];title:string;status:string;index:number;setIndex:(index:number)=>void;answers:Record<string,number>;setAnswers:(answers:Record<string,number>)=>void;checked:boolean;setChecked:(checked:boolean)=>void}){
  if(!questions.length)return <section className="mt-6 rounded-3xl bg-amber-50 p-6"><h2 className="text-2xl">Assessment preview unavailable</h2><p className="mt-2 text-sm text-amber-900">No session assessment questions are currently loaded.</p></section>
  const question=questions[index]
  const allAnswered=questions.every(item=>answers[item.id]!==undefined)
  const keyed=questions.filter(item=>item.correct_option!==null)
  const score=keyed.filter(item=>answers[item.id]===item.correct_option).length
  return <section className="mt-6 rounded-3xl bg-white p-6 shadow-card sm:p-8"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-widest text-leaf">Teacher-only assessment preview</p><h2 className="mt-1 text-2xl">{title}</h2></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{status}</span></div><p className="mt-2 text-sm text-slate-500">Selections and preview results stay in local React state and never create an official attempt.</p><div className="mt-6 rounded-2xl border p-5"><p className="text-sm font-bold text-leaf">Question {index+1} of {questions.length}</p><h3 className="mt-3 font-sans text-xl font-bold">{question.prompt}</h3><div className="mt-4 space-y-2">{question.options.map((option,optionIndex)=>{const isCorrect=checked&&question.correct_option===optionIndex;const isWrong=checked&&answers[question.id]===optionIndex&&question.correct_option!==optionIndex;return <button key={optionIndex} onClick={()=>{setChecked(false);setAnswers({...answers,[question.id]:optionIndex})}} className={`flex w-full gap-3 rounded-xl border p-3 text-left ${isCorrect?'border-emerald-500 bg-emerald-50':isWrong?'border-red-400 bg-red-50':answers[question.id]===optionIndex?'border-leaf bg-teal-50':'border-slate-200'}`}><strong>{String.fromCharCode(65+optionIndex)}.</strong><span>{option}</span></button>})}</div>{checked&&question.correct_option===null&&<p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">The source document does not provide an explicit approved key for this item.</p>}{checked&&question.explanation&&<p className="mt-4 text-sm text-slate-600">{question.explanation}</p>}<p className="mt-4 text-xs text-slate-400">Source: {question.source_locator}</p></div><div className="mt-5 flex flex-wrap items-center justify-between gap-3"><button disabled={index===0} onClick={()=>setIndex(index-1)} className="rounded-xl border px-4 py-2 font-bold disabled:opacity-40">Previous</button><div className="flex flex-wrap gap-2">{checked&&<span className="rounded-xl bg-teal-50 px-4 py-2 text-sm font-bold text-leaf">Preview score on keyed items: {score}/{keyed.length}</span>}<button disabled={!allAnswered} onClick={()=>setChecked(true)} className="rounded-xl bg-leaf px-4 py-2 font-bold text-white disabled:opacity-40">Check preview answers</button></div><button disabled={index===questions.length-1} onClick={()=>setIndex(index+1)} className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 font-bold disabled:opacity-40">Next<ArrowRight size={17}/></button></div></section>
}
