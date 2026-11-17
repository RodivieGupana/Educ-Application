import 'dotenv/config'
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import path from 'node:path'
import jwt from 'jsonwebtoken'
import pg from 'pg'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing.')
const sourceUrl = new URL(process.env.DATABASE_URL)
if (!['localhost', '127.0.0.1'].includes(sourceUrl.hostname)) throw new Error('The assessment-submission test is restricted to local PostgreSQL.')

const testDatabase = `scisense_submit_test_${process.pid}_${Date.now()}`
if (!/^scisense_submit_test_\d+_\d+$/.test(testDatabase)) throw new Error('Unsafe test database name.')
const adminUrl = new URL(sourceUrl)
adminUrl.pathname = '/postgres'
const testUrl = new URL(sourceUrl)
testUrl.pathname = `/${testDatabase}`
const admin = new pg.Pool({ connectionString: adminUrl.toString() })
let server: ChildProcess | undefined

async function availablePort() {
  const probe = createServer()
  await new Promise<void>((resolve, reject) => probe.once('error', reject).listen(0, '127.0.0.1', resolve))
  const address = probe.address()
  if (!address || typeof address === 'string') throw new Error('Could not allocate a local test port.')
  await new Promise<void>(resolve => probe.close(() => resolve()))
  return address.port
}

async function waitForServer(baseUrl: string, logs: () => string) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server?.exitCode !== null) throw new Error(`Test server exited before startup.\n${logs()}`)
    try {
      const response = await fetch(`${baseUrl}/api/health`)
      if (response.ok) return
    } catch { /* server is still starting */ }
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  throw new Error(`Timed out waiting for the test server.\n${logs()}`)
}

try {
  await admin.query(`create database "${testDatabase}"`)
  const testDb = new pg.Pool({ connectionString: testUrl.toString() })
  try {
    for (const file of ['database/001_initial.sql', 'database/002_scisense.sql', 'database/003_assessment_versions.sql']) {
      await testDb.query(await readFile(file, 'utf8'))
    }
    const version = await testDb.query(`insert into content_versions(source_name,source_file,source_version,status)
      values('Submission regression fixture','fixture.json','submission-test-1','published') returning id`)
    const assessment = await testDb.query(`insert into assessments(kind,title,status,content_version_id,active_for_students,approved_at)
      values('pretest','30-item Submission Test','published',$1,true,now()) returning id`, [version.rows[0].id])
    const assessmentId = assessment.rows[0].id as string
    const questions: Array<{ id: string; correct_option: number }> = []
    for (let position = 1; position <= 30; position++) {
      const correctOption = (position - 1) % 4
      const inserted = await testDb.query(`insert into assessment_questions(
        assessment_id,position,source_question_number,prompt,options,correct_option,source_locator
      ) values($1,$2,$2,$3,'["A","B","C","D"]',$4,$5) returning id,correct_option`,
      [assessmentId, position, `Question ${position}`, correctOption, `submission-test#${position}`])
      questions.push(inserted.rows[0])
    }
    const student = await testDb.query(`insert into users(email,password_hash,full_name,role,grade_level,section,learning_mode)
      values('submission-test@example.invalid','test-only-hash','Submission Test Student','student','Grade 10','Test','A') returning id`)
    const studentId = student.rows[0].id as string
    await testDb.query("update learning_sessions set status='published' where session_number=1")
    const firstSession = await testDb.query('select id from learning_sessions where session_number=1')
    await testDb.query(`insert into lesson_parts(session_id,mode,part_number,title,body,source_locator)
      values($1,'A',1,'Test Part','Test content','submission regression fixture')`, [firstSession.rows[0].id])

    const beforeAttempts = await testDb.query('select count(*)::int count from assessment_attempts where student_id=$1', [studentId])
    assert.equal(beforeAttempts.rows[0].count, 0, 'The regression student must begin without an attempt.')

    const lockClient = await testDb.connect()
    try {
      await lockClient.query('begin')
      await assert.rejects(
        () => lockClient.query(`select a.*,s.session_number from assessments a
          left join learning_sessions s on s.id=a.session_id
          where a.id=$1 and a.status='published' for update`, [assessmentId]),
        (error: unknown) => Boolean(error && typeof error === 'object' && 'code' in error && error.code === '0A000'),
        'The former unqualified FOR UPDATE query must reproduce PostgreSQL 0A000.'
      )
      await lockClient.query('rollback')
      await lockClient.query('begin')
      const corrected = await lockClient.query(`select a.id,s.session_number from assessments a
        left join learning_sessions s on s.id=a.session_id
        where a.id=$1 and a.status='published' for share of a`, [assessmentId])
      assert.equal(corrected.rows[0].id, assessmentId)
      assert.equal(corrected.rows[0].session_number, null)
      await lockClient.query('rollback')
    } finally { lockClient.release() }

    const port = await availablePort()
    const baseUrl = `http://127.0.0.1:${port}`
    const secret = 'submission-regression-secret-that-is-longer-than-32-characters'
    let serverLogs = ''
    server = spawn(process.execPath, [path.resolve('node_modules/tsx/dist/cli.mjs'), 'server/index.ts'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DATABASE_URL: testUrl.toString(),
        DATABASE_SSL: 'false',
        JWT_SECRET: secret,
        NODE_ENV: 'development',
        PORT: String(port),
        API_PORT: String(port)
      },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    server.stdout?.on('data', chunk => { serverLogs += chunk.toString() })
    server.stderr?.on('data', chunk => { serverLogs += chunk.toString() })
    await waitForServer(baseUrl, () => serverLogs)

    const cookie = `agham_session=${jwt.sign({ sub: studentId, role: 'student' }, secret, { expiresIn: '5m' })}`
    const answers = questions.map((question, index) => ({
      questionId: question.id,
      selectedOption: index < 25 ? question.correct_option : (question.correct_option + 1) % 4
    }))
    const submit = () => fetch(`${baseUrl}/api/student/assessments/${assessmentId}/submit`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers })
    })
    const responses = await Promise.all([submit(), submit()])
    assert.deepEqual(responses.map(response => response.status).sort((a, b) => a - b), [200, 409])
    const successful = responses.find(response => response.status === 200)
    assert.ok(successful)
    const result = await successful.json() as { score: number; total: number; percentage: number }
    assert.equal(result.score, 25)
    assert.equal(result.total, 30)
    assert.ok(Math.abs(result.percentage - 25 / 30 * 100) < 0.0001)

    const saved = await testDb.query(`select aa.id,aa.score,aa.total_items,aa.percentage,count(answer.id)::int answers
      from assessment_attempts aa left join assessment_answers answer on answer.attempt_id=aa.id
      where aa.student_id=$1 and aa.assessment_id=$2 and aa.official
      group by aa.id`, [studentId, assessmentId])
    assert.equal(saved.rows.length, 1)
    assert.equal(saved.rows[0].score, 25)
    assert.equal(saved.rows[0].total_items, 30)
    assert.equal(saved.rows[0].answers, 30)

    const session = await fetch(`${baseUrl}/api/student/sessions/1`, { headers: { Cookie: cookie } })
    assert.equal(session.status, 200, 'A submitted Pre-Test must unlock Session 1.')
    const retry = await submit()
    assert.equal(retry.status, 409)
    const finalCounts = await testDb.query(`select
      (select count(*)::int from assessment_attempts where student_id=$1 and assessment_id=$2 and official) attempts,
      (select count(*)::int from assessment_answers answer join assessment_attempts attempt on attempt.id=answer.attempt_id where attempt.student_id=$1 and attempt.assessment_id=$2) answers`, [studentId, assessmentId])
    assert.deepEqual(finalCounts.rows[0], { attempts: 1, answers: 30 })
  } finally {
    if (server && server.exitCode === null) server.kill()
    await testDb.end()
  }
  console.log('Assessment submission regression passed: reproduced 0A000, saved one 30-item attempt, rejected concurrent/retry duplicates, and unlocked Session 1.')
} finally {
  if (server && server.exitCode === null) server.kill()
  await admin.query('select pg_terminate_backend(pid) from pg_stat_activity where datname=$1 and pid<>pg_backend_pid()', [testDatabase]).catch(() => undefined)
  await admin.query(`drop database if exists "${testDatabase}"`)
  await admin.end()
}

