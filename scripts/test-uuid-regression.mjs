import 'dotenv/config'
import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import pg from 'pg'

if (!process.env.DATABASE_URL || !process.env.JWT_SECRET) throw new Error('DATABASE_URL and JWT_SECRET are required.')

const baseUrl = (process.env.SMOKE_BASE_URL || 'http://localhost:3100').replace(/\/$/, '')
const useSsl = process.env.DATABASE_SSL === 'true'
const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined
})

const snapshot = async () => (await db.query(`select
  (select count(*)::int from users) users,
  (select count(*)::int from assessments) assessments,
  (select count(*)::int from assessment_questions) questions,
  (select count(*)::int from assessment_attempts) attempts,
  (select count(*)::int from session_progress) progress`)).rows[0]

try {
  const teacher = await db.query("select id from users where role='teacher' and teacher_authorized=true order by created_at limit 1")
  if (!teacher.rows[0]) throw new Error('An authorized teacher account is required for the UUID regression test.')
  const teacherCookie = `agham_session=${jwt.sign({ sub: teacher.rows[0].id, role: 'teacher' }, process.env.JWT_SECRET, { expiresIn: '2m' })}`
  const before = await snapshot()

  const invalidRequests = [
    { path: '/api/teacher/assessments/null', method: 'GET' },
    { path: '/api/teacher/assessments/undefined', method: 'GET' },
    { path: '/api/teacher/assessments/not-a-uuid/questions', method: 'PUT', body: { questions: [] } },
    { path: '/api/teacher/assessments/null/publish', method: 'POST' },
    { path: '/api/teacher/questions/null/key', method: 'PATCH', body: { correctOption: 0 } },
    { path: '/api/teacher/students/null/mode', method: 'PATCH', body: { mode: 'A' } },
    { path: '/api/teacher/media/null/publish', method: 'POST' }
  ]

  for (const testCase of invalidRequests) {
    const response = await fetch(`${baseUrl}${testCase.path}`, {
      method: testCase.method,
      headers: { Cookie: teacherCookie, ...(testCase.body ? { 'Content-Type': 'application/json' } : {}) },
      body: testCase.body ? JSON.stringify(testCase.body) : undefined
    })
    assert.equal(response.status, 400, `${testCase.method} ${testCase.path} should return 400`)
    assert.match((await response.json()).message, /invalid/i)
  }

  const invalidSessionCookie = `agham_session=${jwt.sign({ sub: 'null', role: 'teacher' }, process.env.JWT_SECRET, { expiresIn: '2m' })}`
  const invalidSession = await fetch(`${baseUrl}/api/teacher/students`, { headers: { Cookie: invalidSessionCookie } })
  assert.equal(invalidSession.status, 401)

  const dashboardPage = await fetch(`${baseUrl}/teacher`, { headers: { Accept: 'text/html' } })
  assert.equal(dashboardPage.status, 200)
  assert.match(await dashboardPage.text(), /<div id="root"><\/div>/)

  const students = await fetch(`${baseUrl}/api/teacher/students`, { headers: { Cookie: teacherCookie } })
  assert.equal(students.status, 200)
  assert.ok(Array.isArray((await students.json()).students))

  const readiness = await fetch(`${baseUrl}/api/teacher/content-readiness`, { headers: { Cookie: teacherCookie } })
  assert.equal(readiness.status, 200)
  const readinessBody = await readiness.json()
  for (const session of readinessBody.sessions) {
    assert.ok(session.assessment_id === null || /^[0-9a-f-]{36}$/i.test(session.assessment_id))
  }

  assert.deepEqual(await snapshot(), before, 'Invalid UUID requests must not modify database records.')
  console.log('UUID regression test passed: invalid path IDs return 400, invalid auth IDs return 401, nullable assessment IDs remain SQL NULL, and records are unchanged.')
} finally {
  await db.end()
}
