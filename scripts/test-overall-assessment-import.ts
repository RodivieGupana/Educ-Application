import 'dotenv/config'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import pg from 'pg'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing.')
const sourceUrl = new URL(process.env.DATABASE_URL)
if (!['localhost', '127.0.0.1'].includes(sourceUrl.hostname)) throw new Error('The overall-import regression test is restricted to local PostgreSQL.')

const testDatabase = `scisense_overall_test_${process.pid}_${Date.now()}`
if (!/^scisense_overall_test_\d+_\d+$/.test(testDatabase)) throw new Error('Unsafe test database name.')
const adminUrl = new URL(sourceUrl)
adminUrl.pathname = '/postgres'
const testUrl = new URL(sourceUrl)
testUrl.pathname = `/${testDatabase}`
const admin = new pg.Pool({ connectionString: adminUrl.toString() })

function runImporter(argument?: '--audit') {
  const args = [path.resolve('node_modules/tsx/dist/cli.mjs'), 'scripts/import-overall-assessments.ts']
  if (argument) args.push(argument)
  const result = spawnSync(process.execPath, args, {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: testUrl.toString(), DATABASE_SSL: 'false' },
    stdio: 'inherit'
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`Overall assessment importer failed with exit code ${result.status ?? 'unknown'}.`)
}

try {
  await admin.query(`create database "${testDatabase}"`)
  const testDb = new pg.Pool({ connectionString: testUrl.toString() })
  try {
    for (const file of ['database/001_initial.sql', 'database/002_scisense.sql', 'database/003_assessment_versions.sql']) {
      await testDb.query(await readFile(file, 'utf8'))
    }
    const legacyVersion = await testDb.query(`insert into content_versions(source_name,source_file,source_version,status)
      values('Legacy test fixture','legacy.json','legacy-1','published') returning id`)
    const legacy = await testDb.query(`insert into assessments(kind,title,status,content_version_id,active_for_students)
      values('posttest','Legacy Post-Test','published',$1,true) returning id`, [legacyVersion.rows[0].id])
    const question = await testDb.query(`insert into assessment_questions(assessment_id,position,prompt,options,correct_option,source_locator)
      values($1,1,'Historical fixture question','["A","B","C","D"]',0,'test fixture') returning id`, [legacy.rows[0].id])
    const student = await testDb.query(`insert into users(email,password_hash,full_name,role,grade_level,section)
      values('overall-import-test@example.invalid','not-a-real-login-hash','Import Test Student','student','Grade 10','Test') returning id`)
    const attempt = await testDb.query(`insert into assessment_attempts(student_id,assessment_id,official,submitted_at,score,total_items,percentage,content_version_id)
      values($1,$2,true,now(),1,1,100,$3) returning id`, [student.rows[0].id, legacy.rows[0].id, legacyVersion.rows[0].id])
    await testDb.query(`insert into assessment_answers(attempt_id,question_id,selected_option,is_correct) values($1,$2,0,true)`, [attempt.rows[0].id, question.rows[0].id])

    const before = (await testDb.query(`select
      (select md5(string_agg(to_jsonb(item)::text,'' order by item.id)) from assessment_attempts item) attempts,
      (select md5(string_agg(to_jsonb(item)::text,'' order by item.id)) from assessment_answers item) answers`)).rows[0]

    runImporter()
    runImporter()
    runImporter('--audit')

    const imported = await testDb.query(`select a.kind,a.status,a.active_for_students,count(q.id)::int items,
      count(q.id) filter(where q.correct_option is not null)::int keyed
      from assessments a join content_versions cv on cv.id=a.content_version_id
      left join assessment_questions q on q.assessment_id=a.id
      where cv.source_name='SCISENSE Science 10 official overall instruments'
      group by a.id order by a.kind`)
    assert.deepEqual(imported.rows, [
      { kind: 'pretest', status: 'draft', active_for_students: false, items: 30, keyed: 30 },
      { kind: 'posttest', status: 'draft', active_for_students: false, items: 30, keyed: 30 }
    ])
    const after = (await testDb.query(`select
      (select md5(string_agg(to_jsonb(item)::text,'' order by item.id)) from assessment_attempts item) attempts,
      (select md5(string_agg(to_jsonb(item)::text,'' order by item.id)) from assessment_answers item) answers`)).rows[0]
    assert.deepEqual(after, before)
    const versions = await testDb.query(`select count(*)::int count from content_versions where source_name='SCISENSE Science 10 official overall instruments'`)
    assert.equal(versions.rows[0].count, 1)
    const legacyStillActive = await testDb.query('select active_for_students,status from assessments where id=$1', [legacy.rows[0].id])
    assert.deepEqual(legacyStillActive.rows[0], { active_for_students: true, status: 'published' })
  } finally { await testDb.end() }
  console.log('Overall assessment import regression passed: 30+30 exact Draft items, idempotent re-import, historical attempt preservation, and no automatic activation.')
} finally {
  await admin.query('select pg_terminate_backend(pid) from pg_stat_activity where datname=$1 and pid<>pg_backend_pid()', [testDatabase]).catch(() => undefined)
  await admin.query(`drop database if exists "${testDatabase}"`)
  await admin.end()
}

