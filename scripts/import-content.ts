import 'dotenv/config'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import AdmZip from 'adm-zip'
import pg from 'pg'

type ParsedQuestion = { prompt: string; options: string[]; correct: number | null; locator: string }
const { Pool } = pg
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing.')
const useSsl = process.env.DATABASE_SSL === 'true'
const db = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined
})
const sourceVersion = '2026-10-25-import-1'
const dryRun = process.argv.includes('--dry-run')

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

async function lockSourceVersion(client: pg.PoolClient, sourceFile: string, checksum: string) {
  const result = await client.query<{ id: string; checksum: string | null }>(
    'select id,checksum from content_versions where source_file=$1 and source_version=$2 for update',
    [sourceFile, sourceVersion]
  )
  const source = result.rows[0]
  if (!source) throw new Error(`Missing content version for ${sourceFile}. Run npm run db:migrate first.`)
  if (source.checksum && source.checksum !== checksum) {
    throw new Error(`${sourceFile} no longer matches the checksum registered for ${sourceVersion}. Create a reviewed content version instead of overwriting an existing source version.`)
  }
  if (!source.checksum) await client.query('update content_versions set checksum=$1 where id=$2', [checksum, source.id])
  return source.id
}

async function upsertDraftQuestions(client: pg.PoolClient, assessmentId: string, questions: ParsedQuestion[]) {
  const assessment = await client.query<{ status: string; has_attempts: boolean }>(`select a.status,
    exists(select 1 from assessment_attempts aa where aa.assessment_id=a.id and aa.official) as has_attempts
    from assessments a where a.id=$1 for update`, [assessmentId])
  const state = assessment.rows[0]
  if (!state) throw new Error(`Assessment ${assessmentId} was not found.`)
  if (state.status !== 'draft' || state.has_attempts) return { imported: 0, skipped: true }

  let imported = 0
  for (let index = 0; index < questions.length; index++) {
    const question = questions[index]
    const result = await client.query(`insert into assessment_questions(assessment_id,position,prompt,options,correct_option,source_locator)
      values($1,$2,$3,$4,$5,$6)
      on conflict(assessment_id,position) do update set
        prompt=excluded.prompt,
        options=excluded.options,
        correct_option=coalesce(assessment_questions.correct_option,excluded.correct_option),
        source_locator=excluded.source_locator
      where assessment_questions.source_locator like 'chunking.docx,%'
      returning id`, [assessmentId, index + 1, question.prompt, JSON.stringify(question.options), question.correct, question.locator])
    imported += result.rowCount ?? 0
  }
  return { imported, skipped: false }
}

async function main() {
  const story = readDocx('references/storyscript.docx')
  const chunking = readDocx('references/chunking.docx')
  const storyBlocks = sessionBlocks(story.lines, true)
  const chunks = sessionBlocks(chunking.lines)
  const sessionQuestions = new Map<number, ParsedQuestion[]>()
  for (const block of chunks) {
    const assessmentStart = block.lines.findIndex(line => /^Apply and Asses/.test(line))
    const assessmentEnd = block.lines.findIndex((line, index) => index > assessmentStart && /^(?:Session )?Assessment [Rr]ules$/.test(line))
    sessionQuestions.set(block.session, assessmentStart < 0 ? [] : parseQuestions(block.lines.slice(assessmentStart, assessmentEnd < 0 ? block.lines.length : assessmentEnd), `chunking.docx, Session ${block.session} Assessment`))
  }
  const postStart = chunking.lines.findIndex(line => line === 'Post-Test Questions')
  const postEnd = chunking.lines.findIndex((line, index) => index > postStart && line === 'Post-Test App Rules')
  const postQuestions = parseQuestions(chunking.lines.slice(postStart, postEnd), 'chunking.docx, Overall Post-Test')
  const storyPartCount = storyBlocks.reduce((total, block) => total + block.lines.filter(line => /^Part \d+:/.test(line)).length, 0)
  const storyCheckCount = storyBlocks.reduce((total, block) => {
    const start = block.lines.findIndex(line => /^(?:Final )?Story Check Questions$/.test(line))
    return total + (start < 0 ? 0 : block.lines.slice(start + 1).filter(line => line.endsWith('?')).length)
  }, 0)
  const vocabularyCount = chunks.reduce((total, block) => total + parseVocabulary(block.lines, block.session).length, 0)
  const audioOutlineCount = chunks.reduce((total, block) => total + parseModeParts(block.lines, 'B').length, 0)
  const videoOutlineCount = chunks.reduce((total, block) => total + parseModeParts(block.lines, 'C').length, 0)

  if (storyBlocks.length !== 8 || chunks.length !== 8) throw new Error('The official source files must contain exactly eight sessions.')
  for (let session = 1; session <= 8; session++) {
    if (!storyBlocks.some(block => block.session === session) || !chunks.some(block => block.session === session)) throw new Error(`Session ${session} is missing from an official source file.`)
    if (sessionQuestions.get(session)?.length !== 5) throw new Error(`Session ${session} must contain exactly five source assessment questions.`)
  }
  if (storyPartCount !== 35 || storyCheckCount !== 27 || vocabularyCount !== 42 || audioOutlineCount !== 36 || videoOutlineCount !== 37 || postQuestions.length !== 16) {
    throw new Error(`Source validation failed. Parsed ${storyPartCount} story parts, ${storyCheckCount} story checks, ${vocabularyCount} vocabulary terms, ${audioOutlineCount} audio outlines, ${videoOutlineCount} video outlines, and ${postQuestions.length} post-test questions.`)
  }

  const sourceSummary = { sessions: 8, storyParts: storyPartCount, storyChecks: storyCheckCount, vocabularyTerms: vocabularyCount, audioOutlines: audioOutlineCount, videoOutlines: videoOutlineCount, sessionQuestions: 40, postTestQuestions: postQuestions.length }
  if (dryRun) {
    console.log('Source validation passed. No database changes were made.', sourceSummary)
    await db.end()
    return
  }

  const client = await db.connect()
  try {
    await client.query('begin')
    await client.query("select pg_advisory_xact_lock(hashtext('scisense-content-import'))")
    await lockSourceVersion(client, 'references/storyscript.docx', story.checksum)
    const versionId = await lockSourceVersion(client, 'references/chunking.docx', chunking.checksum)
    const sessions = await client.query<{ id: string; session_number: number }>('select id,session_number from learning_sessions order by session_number for update')
    if (sessions.rows.length !== 8) throw new Error('Database must contain all eight session shells. Run npm run db:migrate first.')
    const ids = new Map(sessions.rows.map(row => [row.session_number, row.id]))
    for (let session = 1; session <= 8; session++) if (!ids.has(session)) throw new Error(`Database session ${session} is missing.`)
    await client.query('update learning_sessions set content_version_id=coalesce(content_version_id,$1) where session_number between 1 and 8', [versionId])

    for (const block of storyBlocks) {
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

    const skippedAssessments: number[] = []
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

      const assessment = await client.query<{ id: string }>(`insert into assessments(kind,session_id,title,status,content_version_id) values('session',$1,$2,'draft',$3)
        on conflict(kind,session_id,content_version_id) do update set title=excluded.title returning id`, [sessionId, `Session ${block.session} Assessment`, versionId])
      const questionImport = await upsertDraftQuestions(client, assessment.rows[0].id, sessionQuestions.get(block.session)!)
      if (questionImport.skipped) skippedAssessments.push(block.session)
    }

    await client.query(`insert into assessments(kind,title,status,content_version_id)
      select 'pretest','Overall Pre-Test','draft',$1 where not exists
      (select 1 from assessments where kind='pretest' and session_id is null and content_version_id=$1)`, [versionId])
    await client.query(`insert into assessments(kind,title,status,content_version_id)
      select 'posttest','Overall Post-Test','draft',$1 where not exists
      (select 1 from assessments where kind='posttest' and session_id is null and content_version_id=$1)`, [versionId])
    const post = await client.query<{ id: string }>(`select id from assessments where kind='posttest' and session_id is null and content_version_id=$1 order by created_at limit 1`, [versionId])
    const postImport = await upsertDraftQuestions(client, post.rows[0].id, postQuestions)

    const verification = await client.query<{ session_number: number; read_parts: number; assessment_items: number }>(`select s.session_number,
      count(distinct lp.id) filter(where lp.mode='A')::int read_parts,
      count(distinct q.id)::int assessment_items
      from learning_sessions s
      left join lesson_parts lp on lp.session_id=s.id
      left join assessments a on a.session_id=s.id and a.kind='session' and a.content_version_id=$1
      left join assessment_questions q on q.assessment_id=a.id
      group by s.id order by s.session_number`, [versionId])
    const invalid = verification.rows.filter(row => row.read_parts < 1 || row.assessment_items !== 5)
    if (invalid.length) throw new Error(`Post-import verification failed for session(s): ${invalid.map(row => row.session_number).join(', ')}.`)

    await client.query('commit')
    console.log('Safe content import completed.', { ...sourceSummary, skippedSessionAssessments: skippedAssessments, postTestSkipped: postImport.skipped })
  } catch (error) { await client.query('rollback'); throw error }
  finally { client.release(); await db.end() }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
