import 'dotenv/config'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import AdmZip from 'adm-zip'
import pg from 'pg'

type ParsedQuestion = { prompt: string; options: string[]; correct: number | null; locator: string }
const { Pool } = pg
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing.')
const db = new Pool({ connectionString: process.env.DATABASE_URL })

function decodeXml(value: string) {
  return value.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
}

function readDocx(path: string) {
  const bytes = readFileSync(path)
  const xml = new AdmZip(bytes).readAsText('word/document.xml')
  const lines: string[] = []
  for (const paragraph of xml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g) ?? []) {
    const expanded = paragraph.replace(/<w:(?:br|tab)(?:\s[^>]*)?\/>/g, '\n')
    const text = [...expanded.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(match => decodeXml(match[1])).join('')
    for (const line of text.split(/\r?\n/).map(item => item.trim()).filter(Boolean)) lines.push(line)
  }
  return { lines, checksum: createHash('sha256').update(bytes).digest('hex') }
}

function sessionBlocks(lines: string[], storyFormat = false) {
  const starts: { session: number; index: number }[] = []
  lines.forEach((line, index) => {
    const direct = storyFormat ? line.match(/^Session ([1-8]):/) : null
    if (direct) starts.push({ session: Number(direct[1]), index })
    if (!storyFormat && line === 'Session' && /^[1-8]$/.test(lines[index + 1] ?? '')) starts.push({ session: Number(lines[index + 1]), index })
  })
  return starts.map((start, index) => ({ session: start.session, lines: lines.slice(start.index, starts[index + 1]?.index ?? lines.length) }))
}

function parseQuestions(lines: string[], locatorPrefix: string) {
  const questions: ParsedQuestion[] = []
  let current: ParsedQuestion | null = null
  for (const raw of lines) {
    const fragments = raw.split(/(?=[A-D]\.\s)/).map(value => value.trim()).filter(Boolean)
    for (const line of fragments) {
      const question = line.match(/^Question\s+(\d+)\.\s*(.+)$/i)
      if (question) {
        if (current?.options.length === 4) questions.push(current)
        current = { prompt: question[2], options: [], correct: null, locator: `${locatorPrefix}, Question ${question[1]}` }
        continue
      }
      const option = line.match(/^([A-D])\.\s*(.+)$/)
      if (option && current) { current.options[option[1].charCodeAt(0) - 65] = option[2]; continue }
      const answer = line.match(/^Correct answer:\s*([A-D])/i)
      if (answer && current) { current.correct = answer[1].toUpperCase().charCodeAt(0) - 65 }
    }
  }
  if (current?.options.length === 4) questions.push(current)
  return questions
}

function parseModeParts(lines: string[], mode: 'B' | 'C') {
  const start = lines.findIndex(line => line.startsWith(`MODE ${mode}:`))
  const end = lines.findIndex((line, index) => index > start && (mode === 'B' ? line.startsWith('MODE C:') : line.startsWith('Activity/Step')))
  if (start < 0) return []
  const block = lines.slice(start + 1, end < 0 ? lines.length : end)
  const marker = mode === 'B' ? /^Audio Part (\d+):\s*(.+)$/ : /^Video Part (\d+):\s*(.+)$/
  const parts: { number: number; title: string; body: string }[] = []
  let current: { number: number; title: string; body: string[] } | null = null
  for (const line of block) {
    const match = line.match(marker)
    if (match) {
      if (current) parts.push({ ...current, body: current.body.join('\n\n') })
      current = { number: Number(match[1]), title: match[2], body: [] }
    } else if (current && !/^(Audio controls|Video features|Play and pause|Replay|Rewind|Playback speed|Audio progress|Continue after)/i.test(line)) current.body.push(line)
  }
  if (current) parts.push({ ...current, body: current.body.join('\n\n') })
  return parts
}

function parseVocabulary(lines: string[], session: number) {
  const terms: { term: string; meaning: string; example: string | null; bisaya: string | null; tagalog: string | null; locator: string }[] = []
  for (let index = 0; index < lines.length; index++) {
    let term: string | null = null
    const labeled = lines[index].match(/^(?:Tappable term|Tap the highlighted term):\s*(.+)$/i)
    if (labeled) term = labeled[1]
    else if (/^(?:Simple meaning|Meaning):/i.test(lines[index + 1] ?? '') && !lines[index].includes(':')) term = lines[index]
    if (!term) continue
    const result = { term, meaning: '', example: null as string | null, bisaya: null as string | null, tagalog: null as string | null, locator: `chunking.docx, Session ${session}, vocabulary: ${term}` }
    for (let cursor = index + 1; cursor < Math.min(index + 8, lines.length); cursor++) {
      const line = lines[cursor]
      if (/^(?:Tappable term|Tap the highlighted term):/i.test(line)) break
      const value = line.replace(/^[^:]+:\s*/, '')
      if (/^(?:Simple meaning|Meaning):/i.test(line)) result.meaning = value
      else if (/^Example:/i.test(line)) result.example = value
      else if (/^Bisaya:/i.test(line)) result.bisaya = value
      else if (/^Tagalog:/i.test(line)) result.tagalog = value
    }
    if (result.meaning && !terms.some(existing => existing.term.toLowerCase() === term!.toLowerCase())) terms.push(result)
  }
  return terms
}

async function main() {
  const story = readDocx('references/storyscript.docx')
  const chunking = readDocx('references/chunking.docx')
  const client = await db.connect()
  try {
    await client.query('begin')
    await client.query("update content_versions set checksum=$1 where source_file='references/storyscript.docx' and source_version='2026-10-25-import-1'", [story.checksum])
    await client.query("update content_versions set checksum=$1 where source_file='references/chunking.docx' and source_version='2026-10-25-import-1'", [chunking.checksum])
    const sessions = await client.query<{ id: string; session_number: number }>('select id, session_number from learning_sessions order by session_number')
    const ids = new Map(sessions.rows.map(row => [row.session_number, row.id]))

    for (const block of sessionBlocks(story.lines, true)) {
      const sessionId = ids.get(block.session)!
      const partStarts = block.lines.map((line, index) => ({ line, index })).filter(item => /^Part \d+:/.test(item.line))
      const checkStart = block.lines.findIndex(line => /^(?:Final )?Story Check Questions$/.test(line))
      for (let i = 0; i < partStarts.length; i++) {
        const start = partStarts[i]
        const match = start.line.match(/^Part (\d+):\s*(.+)$/)!
        const boundary = partStarts[i + 1]?.index ?? (checkStart > -1 ? checkStart : block.lines.length)
        const body = block.lines.slice(start.index + 1, boundary).join('\n\n')
        await client.query(`insert into lesson_parts(session_id,mode,part_number,title,body,source_locator) values($1,'A',$2,$3,$4,$5)
          on conflict(session_id,mode,part_number) do update set title=excluded.title,body=excluded.body,source_locator=excluded.source_locator`,
          [sessionId, Number(match[1]), match[2], body, `storyscript.docx, Session ${block.session}, Part ${match[1]}`])
      }
      if (checkStart > -1) {
        const checks = block.lines.slice(checkStart + 1).filter(line => line.endsWith('?'))
        for (let i = 0; i < checks.length; i++) await client.query(`insert into story_checks(session_id,position,prompt,source_locator) values($1,$2,$3,$4)
          on conflict(session_id,position) do update set prompt=excluded.prompt,source_locator=excluded.source_locator`,
          [sessionId, i + 1, checks[i], `storyscript.docx, Session ${block.session}, Story Check ${i + 1}`])
      }
    }

    const chunks = sessionBlocks(chunking.lines)
    for (const block of chunks) {
      const sessionId = ids.get(block.session)!
      for (const mode of ['B', 'C'] as const) {
        for (const part of parseModeParts(block.lines, mode)) await client.query(`insert into lesson_parts(session_id,mode,part_number,title,body,source_locator) values($1,$2,$3,$4,$5,$6)
          on conflict(session_id,mode,part_number) do update set title=excluded.title,body=excluded.body,source_locator=excluded.source_locator`,
          [sessionId, mode, part.number, part.title, part.body, `chunking.docx, Session ${block.session}, Mode ${mode}, Part ${part.number}`])
      }
      for (const term of parseVocabulary(block.lines, block.session)) await client.query(`insert into vocabulary_terms(session_id,term,simple_meaning,example,bisaya,tagalog,source_locator) values($1,$2,$3,$4,$5,$6,$7)
        on conflict(session_id,lower(term)) do update set simple_meaning=excluded.simple_meaning,example=excluded.example,bisaya=excluded.bisaya,tagalog=excluded.tagalog,source_locator=excluded.source_locator`,
        [sessionId, term.term, term.meaning, term.example, term.bisaya, term.tagalog, term.locator])

      const assessmentStart = block.lines.findIndex(line => /^Apply and Asses/.test(line))
      const assessmentEnd = block.lines.findIndex((line, index) => index > assessmentStart && /^(?:Session )?Assessment [Rr]ules$/.test(line))
      const questions = assessmentStart < 0 ? [] : parseQuestions(block.lines.slice(assessmentStart, assessmentEnd < 0 ? block.lines.length : assessmentEnd), `chunking.docx, Session ${block.session} Assessment`)
      const sourceVersion = await client.query<{ id: string }>("select id from content_versions where source_file='references/chunking.docx' and source_version='2026-10-25-import-1'")
      const versionId = sourceVersion.rows[0].id
      const assessment = await client.query<{ id: string }>(`insert into assessments(kind,session_id,title,status,content_version_id) values('session',$1,$2,'draft',$3)
        on conflict(kind,session_id,content_version_id) do update set title=excluded.title returning id`, [sessionId, `Session ${block.session} Assessment`, versionId])
      await client.query('delete from assessment_questions where assessment_id=$1', [assessment.rows[0].id])
      for (let i = 0; i < questions.length; i++) {
        const question = questions[i]
        await client.query(`insert into assessment_questions(assessment_id,position,prompt,options,correct_option,source_locator) values($1,$2,$3,$4,$5,$6)
          on conflict(assessment_id,position) do update set prompt=excluded.prompt,options=excluded.options,correct_option=excluded.correct_option,source_locator=excluded.source_locator`,
          [assessment.rows[0].id, i + 1, question.prompt, JSON.stringify(question.options), question.correct, question.locator])
      }
    }

    const version = await client.query<{ id: string }>("select id from content_versions where source_file='references/chunking.docx' and source_version='2026-10-25-import-1'")
    await client.query(`insert into assessments(kind,title,status,content_version_id)
      select 'pretest','Overall Pre-Test','draft',$1 where not exists
      (select 1 from assessments where kind='pretest' and session_id is null and content_version_id=$1)`, [version.rows[0].id])
    const postStart = chunking.lines.findIndex(line => line === 'Post-Test Questions')
    const postEnd = chunking.lines.findIndex((line, index) => index > postStart && line === 'Post-Test App Rules')
    const postQuestions = parseQuestions(chunking.lines.slice(postStart, postEnd), 'chunking.docx, Overall Post-Test')
    await client.query(`insert into assessments(kind,title,status,content_version_id)
      select 'posttest','Overall Post-Test','draft',$1 where not exists
      (select 1 from assessments where kind='posttest' and session_id is null and content_version_id=$1)`, [version.rows[0].id])
    const post = await client.query<{ id: string }>(`select id from assessments where kind='posttest' and session_id is null and content_version_id=$1 order by created_at limit 1`, [version.rows[0].id])
    await client.query('delete from assessment_questions where assessment_id=$1', [post.rows[0].id])
    for (let i = 0; i < postQuestions.length; i++) {
      const question = postQuestions[i]
      await client.query(`insert into assessment_questions(assessment_id,position,prompt,options,correct_option,source_locator) values($1,$2,$3,$4,$5,$6)
        on conflict(assessment_id,position) do update set prompt=excluded.prompt,options=excluded.options,correct_option=excluded.correct_option,source_locator=excluded.source_locator`,
        [post.rows[0].id, i + 1, question.prompt, JSON.stringify(question.options), question.correct, question.locator])
    }
    await client.query('commit')
    console.log(`Imported 8 sessions, ${postQuestions.length} post-test questions, sourced stories, checks, vocabulary, and media outlines.`)
  } catch (error) { await client.query('rollback'); throw error }
  finally { client.release(); await db.end() }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
