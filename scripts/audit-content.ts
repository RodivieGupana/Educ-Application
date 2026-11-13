import 'dotenv/config'
import pg from 'pg'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing.')
const useSsl = process.env.DATABASE_SSL === 'true'
const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined
})

try {
  const totals = (await db.query("select (select count(*)::int from learning_sessions) sessions, (select count(*)::int from lesson_parts where mode='A' and source_locator like 'storyscript.docx,%') story_parts, (select count(*)::int from lesson_parts where mode='B' and source_locator like 'chunking.docx,%') audio_outlines, (select count(*)::int from lesson_parts where mode='C' and source_locator like 'chunking.docx,%') video_outlines, (select count(*)::int from story_checks where source_locator like 'storyscript.docx,%') story_checks, (select count(*)::int from vocabulary_terms where source_locator like 'chunking.docx,%') vocabulary_terms, (select count(*)::int from assessment_questions) assessment_questions, (select count(*)::int from assessment_questions where correct_option is null) missing_answer_keys")).rows[0]

  const sessions = await db.query("select s.session_number,s.status, count(distinct lp.id) filter(where lp.mode='A')::int read_parts, count(distinct v.id)::int vocabulary_terms, count(distinct sc.id)::int story_checks, a.id assessment_id,a.status assessment_status, count(distinct q.id)::int assessment_items, count(distinct q.id) filter(where q.correct_option is null)::int missing_keys from learning_sessions s left join lesson_parts lp on lp.session_id=s.id left join vocabulary_terms v on v.session_id=s.id left join story_checks sc on sc.session_id=s.id left join lateral (select candidate.id,candidate.status from assessments candidate where candidate.session_id=s.id and candidate.kind='session' order by candidate.created_at desc limit 1) a on true left join assessment_questions q on q.assessment_id=a.id group by s.id,a.id,a.status order by s.session_number")

  const overall = await db.query("select a.kind,a.status,count(q.id)::int questions, count(q.id) filter(where q.correct_option is null)::int missing_keys from assessments a left join assessment_questions q on q.assessment_id=a.id where a.kind in('pretest','posttest') group by a.id order by a.kind")
  const accounts = await db.query('select role,count(*)::int count from users group by role order by role')
  const sourceVersions = await db.query('select source_file,source_version,status,checksum is not null checksum_registered from content_versions order by source_file')

  console.log('Content totals:', totals)
  console.table(sessions.rows)
  console.table(overall.rows)
  console.table(sourceVersions.rows)
  console.table(accounts.rows)

  const problems: string[] = []
  const expectedTotals: Record<string, number> = {
    sessions: 8,
    story_parts: 35,
    audio_outlines: 36,
    video_outlines: 37,
    story_checks: 27,
    vocabulary_terms: 42
  }
  for (const [field, expected] of Object.entries(expectedTotals)) {
    if (Number(totals[field]) !== expected) problems.push(field + ': expected ' + expected + ', found ' + totals[field])
  }
  if (sessions.rows.length !== 8) problems.push('session breakdown: expected 8 rows, found ' + sessions.rows.length)
  for (let sessionNumber = 1; sessionNumber <= 8; sessionNumber++) {
    const session = sessions.rows.find(row => row.session_number === sessionNumber)
    if (!session) {
      problems.push('Session ' + sessionNumber + ': missing')
      continue
    }
    if (session.read_parts < 1) problems.push('Session ' + sessionNumber + ': no Read & Explore parts')
    if (!session.assessment_id) problems.push('Session ' + sessionNumber + ': assessment missing')
    if (session.assessment_items !== 5) problems.push('Session ' + sessionNumber + ': expected 5 assessment items, found ' + session.assessment_items)
  }
  const posttest = overall.rows.find(row => row.kind === 'posttest')
  if (!posttest || posttest.questions !== 16) problems.push('Overall Post-Test: expected 16 items, found ' + (posttest?.questions ?? 0))
  if (sourceVersions.rows.some(row => !row.checksum_registered)) problems.push('One or more official source checksums are not registered.')

  if (problems.length) {
    console.error('Content audit failed:')
    for (const problem of problems) console.error('- ' + problem)
    process.exitCode = 1
  } else {
    console.log('Content audit passed: all eight sessions have Read & Explore content and exactly five session assessment questions.')
  }
} finally {
  await db.end()
}
