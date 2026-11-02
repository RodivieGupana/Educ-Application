import 'dotenv/config'
import jwt from 'jsonwebtoken'
import pg from 'pg'

if (!process.env.DATABASE_URL || !process.env.JWT_SECRET) throw new Error('Database and JWT configuration are required.')
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL })
const teacher = await db.query("select id from users where role='teacher' and teacher_authorized=true order by created_at limit 1")
if (!teacher.rows[0]) throw new Error('No authorized teacher account is available for the preview test.')
const before = await db.query(`select
  (select count(*)::int from assessment_attempts) attempts,
  (select count(*)::int from session_progress) progress,
  (select count(*)::int from story_check_responses) story_responses`)
const token = jwt.sign({ sub: teacher.rows[0].id, role: 'teacher' }, process.env.JWT_SECRET, { expiresIn: '2m' })
const results = []
for (const sessionNumber of [1, 8]) {
  const response = await fetch(`http://localhost:3001/api/teacher/sessions/${sessionNumber}/preview`, { headers: { Cookie: `agham_session=${token}` } })
  const body = await response.json()
  if (!response.ok) throw new Error(body.message || `Preview ${sessionNumber} failed.`)
  results.push({ session: sessionNumber, status: body.session.status, storyParts: body.parts.length, vocabulary: body.vocabulary.length, checks: body.storyChecks.length, assessmentQuestions: body.questions.length, persisted: body.persisted })
}
const after = await db.query(`select
  (select count(*)::int from assessment_attempts) attempts,
  (select count(*)::int from session_progress) progress,
  (select count(*)::int from story_check_responses) story_responses`)
if (JSON.stringify(before.rows[0]) !== JSON.stringify(after.rows[0])) throw new Error('Teacher preview changed official student records.')
console.table(results)
console.log('No-write verification passed:', after.rows[0])
await db.end()
