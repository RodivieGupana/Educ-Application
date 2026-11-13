import 'dotenv/config'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import pg from 'pg'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing.')
const useSsl = process.env.DATABASE_SSL === 'true'
const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined
})

async function snapshot() {
  return (await db.query(`select
    (select md5(coalesce(string_agg(to_jsonb(item)::text,'' order by item.id),'')) from users item) users,
    (select md5(coalesce(string_agg(to_jsonb(item)::text,'' order by item.id),'')) from assessment_attempts item) attempts,
    (select md5(coalesce(string_agg(to_jsonb(item)::text,'' order by item.id),'')) from assessment_answers item) answers,
    (select md5(coalesce(string_agg(to_jsonb(item)::text,'' order by item.student_id,item.session_id),'')) from session_progress item) progress,
    (select md5(coalesce(string_agg(to_jsonb(item)::text,'' order by item.id),'')) from mode_assignment_audit item) mode_audit,
    (select md5(coalesce(string_agg(concat_ws('|',item.id,item.status,item.approved_by,item.approved_at)::text,'' order by item.id),'')) from assessments item) assessment_approval,
    (select md5(coalesce(string_agg(concat_ws('|',item.id,item.correct_option,item.explanation)::text,'' order by item.id),'')) from assessment_questions item) question_identity_and_keys,
    (select md5(coalesce(string_agg(concat_ws('|',item.id,item.status)::text,'' order by item.id),'')) from learning_sessions item) session_identity_and_status,
    (select count(*)::int from lesson_parts where mode='A') story_parts,
    (select count(*)::int from story_checks) story_checks,
    (select count(*)::int from vocabulary_terms) vocabulary_terms,
    (select count(*)::int from assessments where kind='session') session_assessments,
    (select count(*)::int from assessment_questions q join assessments a on a.id=q.assessment_id where a.kind='session') session_questions`)).rows[0]
}

function importContent() {
  const tsxCli = path.resolve('node_modules/tsx/dist/cli.mjs')
  const result = spawnSync(process.execPath, [tsxCli, 'scripts/import-content.ts'], { cwd: process.cwd(), env: process.env, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`Content import failed with exit code ${result.status ?? 'unknown'}.`)
}

try {
  const before = await snapshot()
  importContent()
  const afterFirst = await snapshot()
  importContent()
  const afterSecond = await snapshot()

  for (const field of ['users','attempts','answers','progress','mode_audit','assessment_approval','question_identity_and_keys','session_identity_and_status']) {
    assert.equal(afterFirst[field], before[field], `${field} changed during content import`)
    assert.equal(afterSecond[field], afterFirst[field], `${field} changed during repeated content import`)
  }
  assert.equal(afterFirst.story_parts, 35)
  assert.equal(afterFirst.story_checks, 27)
  assert.equal(afterFirst.vocabulary_terms, 42)
  assert.equal(afterFirst.session_assessments, 8)
  assert.equal(afterFirst.session_questions, 40)
  assert.deepEqual(afterSecond, afterFirst, 'A repeated import must not create duplicates or change protected records.')
  console.log('Content import regression passed: two imports were idempotent and protected accounts, approvals, answer keys, attempts, answers, progress, and UUIDs.')
} finally {
  await db.end()
}
