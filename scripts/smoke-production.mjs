import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import pg from 'pg'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required for the production smoke test.')

const baseUrl = (process.env.SMOKE_BASE_URL || 'http://localhost:3100').replace(/\/$/, '')
const useSsl = process.env.DATABASE_SSL === 'true'
const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined
})
const marker = randomUUID()
const email = `production-smoke-${marker}@example.invalid`
const password = `Smoke-${randomUUID()}`
let studentId

try {
  const health = await fetch(`${baseUrl}/api/health`)
  assert.equal(health.status, 200)
  assert.match(health.headers.get('cache-control') || '', /no-store/)
  assert.equal((await health.json()).ok, true)

  for (const path of ['/student', '/progress', '/session/1', '/teacher', '/teacher/preview/1']) {
    const route = await fetch(`${baseUrl}${path}`, { headers: { Accept: 'text/html' } })
    assert.equal(route.status, 200, `${path} must serve the React application`)
    assert.match(await route.text(), /<div id="root"><\/div>/)
  }

  const manifest = await fetch(`${baseUrl}/manifest.webmanifest`)
  assert.equal(manifest.status, 200)
  const manifestBody = await manifest.json()
  assert.equal(manifestBody.name, 'SCISENSE')
  assert.equal(manifestBody.display, 'standalone')

  const serviceWorker = await fetch(`${baseUrl}/sw.js`)
  assert.equal(serviceWorker.status, 200)
  assert.match(serviceWorker.headers.get('cache-control') || '', /no-cache/)

  const registration = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName: 'Production Smoke Test', gradeLevel: 'Grade 10', section: 'Test', email, password })
  })
  assert.equal(registration.status, 201)
  const registrationBody = await registration.json()
  studentId = registrationBody.profile.id
  assert.equal(registrationBody.profile.role, 'student')
  assert.match(registration.headers.get('set-cookie') || '', /HttpOnly/i)

  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  })
  assert.equal(login.status, 200)
  const setCookie = login.headers.get('set-cookie') || ''
  assert.match(setCookie, /agham_session=/)
  assert.match(setCookie, /HttpOnly/i)
  assert.match(setCookie, /Secure/i)
  assert.match(setCookie, /SameSite=Lax/i)
  const cookie = setCookie.split(';', 1)[0]

  const profile = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } })
  assert.equal(profile.status, 200)
  assert.equal((await profile.json()).profile.id, studentId)

  const dashboard = await fetch(`${baseUrl}/api/student/dashboard`, { headers: { Cookie: cookie } })
  assert.equal(dashboard.status, 200)
  const dashboardBody = await dashboard.json()
  assert.equal(dashboardBody.sessions.length, 8)
  assert.equal(dashboardBody.completedSessions, 0)
  assert.equal(dashboardBody.completionPercentage, 0)
  assert.equal(dashboardBody.sessions.some(session => session.unlocked), false, 'Sessions must remain locked until the Pre-Test is complete')

  console.log('Production smoke test passed: health, database, SPA routing, PWA assets, registration, login, secure cookie, and student progression lock.')
} finally {
  if (studentId) await db.query('delete from users where id=$1', [studentId])
  await db.end()
}
