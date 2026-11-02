import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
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
  const inserted = await db.query(
    `insert into users(email,password_hash,full_name,role,grade_level,section)
     values($1,$2,'Production Smoke Test','student','Grade 10','Test') returning id`,
    [email, await bcrypt.hash(password, 4)]
  )
  studentId = inserted.rows[0].id

  const health = await fetch(`${baseUrl}/api/health`)
  assert.equal(health.status, 200)
  assert.match(health.headers.get('cache-control') || '', /no-store/)
  assert.equal((await health.json()).ok, true)

  const route = await fetch(`${baseUrl}/teacher/preview/1`, { headers: { Accept: 'text/html' } })
  assert.equal(route.status, 200)
  assert.match(await route.text(), /<div id="root"><\/div>/)

  const manifest = await fetch(`${baseUrl}/manifest.webmanifest`)
  assert.equal(manifest.status, 200)
  const manifestBody = await manifest.json()
  assert.equal(manifestBody.name, 'SCISENSE')
  assert.equal(manifestBody.display, 'standalone')

  const serviceWorker = await fetch(`${baseUrl}/sw.js`)
  assert.equal(serviceWorker.status, 200)
  assert.match(serviceWorker.headers.get('cache-control') || '', /no-cache/)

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

  console.log('Production smoke test passed: health, database, SPA routing, PWA assets, login, and secure cookie.')
} finally {
  if (studentId) await db.query('delete from users where id=$1', [studentId])
  await db.end()
}
