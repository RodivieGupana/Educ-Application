import 'dotenv/config'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import pg from 'pg'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing.')
const sourceUrl = new URL(process.env.DATABASE_URL)
if (!['localhost', '127.0.0.1'].includes(sourceUrl.hostname)) throw new Error('The fresh-import test is restricted to local PostgreSQL and will never create or drop a hosted database.')

const testDatabase = `scisense_import_test_${process.pid}_${Date.now()}`
if (!/^scisense_import_test_\d+_\d+$/.test(testDatabase)) throw new Error('Unsafe test database name.')
const adminUrl = new URL(sourceUrl)
adminUrl.pathname = '/postgres'
const testUrl = new URL(sourceUrl)
testUrl.pathname = `/${testDatabase}`
const admin = new pg.Pool({ connectionString: adminUrl.toString() })

function runTsx(script: string) {
  const result = spawnSync(process.execPath, [path.resolve('node_modules/tsx/dist/cli.mjs'), script], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: testUrl.toString(), DATABASE_SSL: 'false' },
    stdio: 'inherit'
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${script} failed with exit code ${result.status ?? 'unknown'}.`)
}

try {
  await admin.query(`create database "${testDatabase}"`)
  const testDb = new pg.Pool({ connectionString: testUrl.toString() })
  try {
    for (const file of ['database/001_initial.sql', 'database/002_scisense.sql', 'database/003_assessment_versions.sql']) await testDb.query(await readFile(file, 'utf8'))
  } finally {
    await testDb.end()
  }

  runTsx('scripts/import-content.ts')
  runTsx('scripts/audit-content.ts')

  const verificationDb = new pg.Pool({ connectionString: testUrl.toString() })
  try {
    const sessions = await verificationDb.query(`select s.session_number,s.status,
      count(distinct lp.id) filter(where lp.mode='A')::int read_parts,
      count(distinct q.id)::int questions,max(a.status::text) assessment_status
      from learning_sessions s left join lesson_parts lp on lp.session_id=s.id
      left join assessments a on a.session_id=s.id and a.kind='session'
      left join assessment_questions q on q.assessment_id=a.id
      group by s.id order by s.session_number`)
    assert.equal(sessions.rows.length, 8)
    assert.ok(sessions.rows.every(row => row.read_parts > 0 && row.questions === 5))
    assert.ok(sessions.rows.every(row => row.status === 'draft' && row.assessment_status === 'draft'))
    const accounts = await verificationDb.query('select count(*)::int count from users')
    assert.equal(accounts.rows[0].count, 0)
  } finally {
    await verificationDb.end()
  }
  console.log('Fresh content import passed from migrations-only state: eight Draft sessions, Read & Explore content, and five Draft assessment questions per session.')
} finally {
  await admin.query('select pg_terminate_backend(pid) from pg_stat_activity where datname=$1 and pid<>pg_backend_pid()', [testDatabase]).catch(() => undefined)
  await admin.query(`drop database if exists "${testDatabase}"`)
  await admin.end()
}
