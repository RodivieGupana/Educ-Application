import 'dotenv/config'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import pg from 'pg'
import { assertRequiredSchema } from '../server/schema.js'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing.')
const sourceUrl = new URL(process.env.DATABASE_URL)
if (!['localhost', '127.0.0.1'].includes(sourceUrl.hostname)) throw new Error('The schema-migration test is restricted to local PostgreSQL.')

const testDatabase = `scisense_schema_test_${process.pid}_${Date.now()}`
if (!/^scisense_schema_test_\d+_\d+$/.test(testDatabase)) throw new Error('Unsafe test database name.')
const adminUrl = new URL(sourceUrl)
adminUrl.pathname = '/postgres'
const testUrl = new URL(sourceUrl)
testUrl.pathname = `/${testDatabase}`
const admin = new pg.Pool({ connectionString: adminUrl.toString() })

try {
  await admin.query(`create database "${testDatabase}"`)
  const testDb = new pg.Pool({ connectionString: testUrl.toString() })
  try {
    await testDb.query(await readFile('database/001_initial.sql', 'utf8'))
    await testDb.query(await readFile('database/002_scisense.sql', 'utf8'))
    const student = await testDb.query(`insert into users(email,password_hash,full_name,role,grade_level,section)
      values('schema-test@example.invalid','test-only-hash','Schema Test Student','student','Grade 10','Test') returning id,email,full_name`)
    const assessment = await testDb.query(`insert into assessments(kind,title,status) values('posttest','Historical Post-Test','draft') returning id,title,status`)
    const before = { student: student.rows[0], assessment: assessment.rows[0] }

    await assert.rejects(() => assertRequiredSchema(testDb), /assessments\.active_for_students is missing/)
    await testDb.query(await readFile('database/003_assessment_versions.sql', 'utf8'))
    const check = await assertRequiredSchema(testDb)
    assert.equal(check.indexPresent, true)

    const afterStudent = (await testDb.query('select id,email,full_name from users where id=$1', [before.student.id])).rows[0]
    const afterAssessment = (await testDb.query('select id,title,status from assessments where id=$1', [before.assessment.id])).rows[0]
    assert.deepEqual(afterStudent, before.student)
    assert.deepEqual(afterAssessment, before.assessment)
    const defaultValue = (await testDb.query('select active_for_students from assessments where id=$1', [before.assessment.id])).rows[0]
    assert.deepEqual(defaultValue, { active_for_students: false })
  } finally { await testDb.end() }
  console.log('Schema migration regression passed: the missing column is detected before migration 003, and the migration preserves existing users and assessments.')
} finally {
  await admin.query('select pg_terminate_backend(pid) from pg_stat_activity where datname=$1 and pid<>pg_backend_pid()', [testDatabase]).catch(() => undefined)
  await admin.query(`drop database if exists "${testDatabase}"`)
  await admin.end()
}

