import 'dotenv/config'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import { z } from 'zod'

const EXPECTED_SOURCE_SHA256 = '32ddfa928dff8030c6096aff8771c0ccfd7861875f185f665b47181da30aa01c'
const DEFAULT_FILES = [
  'server/import-data/scisense_pretest_posttest_60_questions.json',
  'server/import-data/SCISENSE_30_Pretest_30_Posttest_Import_Package/scisense_pretest_posttest_60_questions.json'
]
const dryRun = process.argv.includes('--dry-run')
const auditOnly = process.argv.includes('--audit')
if (dryRun && auditOnly) throw new Error('Choose either --dry-run or --audit, not both.')
const fileArgument = process.argv.find(value => value.startsWith('--file='))?.slice('--file='.length)
const sourcePath = path.resolve(fileArgument || DEFAULT_FILES.find(existsSync) || DEFAULT_FILES[0])

const questionSchema = z.object({
  source_question_number: z.number().int().min(1).max(60),
  prompt: z.string().min(1),
  options: z.array(z.string().min(1)).length(4),
  position: z.number().int().min(1).max(30),
  correct_letter: z.enum(['A', 'B', 'C', 'D']),
  correct_option: z.number().int().min(0).max(3),
  source_locator: z.string().min(1)
}).strict()

const packageSchema = z.object({
  metadata: z.object({
    format_version: z.string().min(1),
    source_document: z.string().min(1),
    source_sha256: z.string().regex(/^[a-f0-9]{64}$/),
    subject: z.string().min(1),
    source_exam: z.string().min(1),
    source_answer_key: z.string().min(1),
    source_question_numbers: z.string().min(1),
    mapping_note: z.string().min(1),
    research_caution: z.string().min(1)
  }).passthrough(),
  assessments: z.array(z.object({
    kind: z.enum(['pretest', 'posttest']),
    title: z.string().min(1),
    expected_items: z.literal(30),
    intended_initial_status: z.literal('draft'),
    questions: z.array(questionSchema)
  }).strict()).length(2)
}).strict()

type InstrumentPackage = z.infer<typeof packageSchema>
type Instrument = InstrumentPackage['assessments'][number]

function validatePackage(bytes: Buffer) {
  const data = packageSchema.parse(JSON.parse(bytes.toString('utf8')))
  if (data.metadata.source_sha256 !== EXPECTED_SOURCE_SHA256) {
    throw new Error(`Unexpected official source hash ${data.metadata.source_sha256}. Expected ${EXPECTED_SOURCE_SHA256}.`)
  }
  const kinds = data.assessments.map(item => item.kind)
  if (new Set(kinds).size !== 2 || !kinds.includes('pretest') || !kinds.includes('posttest')) {
    throw new Error('The package must contain exactly one pretest and one posttest instrument.')
  }

  const allSourceNumbers: number[] = []
  for (const instrument of data.assessments) {
    if (instrument.questions.length !== 30) throw new Error(`${instrument.kind} must contain exactly 30 questions.`)
    const expectedStart = instrument.kind === 'pretest' ? 1 : 31
    const positions = new Set<number>()
    const sourceNumbers = new Set<number>()
    for (const question of instrument.questions) {
      if (positions.has(question.position)) throw new Error(`${instrument.kind} contains duplicate app position ${question.position}.`)
      if (sourceNumbers.has(question.source_question_number)) throw new Error(`${instrument.kind} contains duplicate source question ${question.source_question_number}.`)
      positions.add(question.position)
      sourceNumbers.add(question.source_question_number)
      allSourceNumbers.push(question.source_question_number)
      if (question.correct_letter.charCodeAt(0) - 65 !== question.correct_option) {
        throw new Error(`Source question ${question.source_question_number} has inconsistent correct_letter and correct_option values.`)
      }
    }
    for (let position = 1; position <= 30; position++) {
      if (!positions.has(position)) throw new Error(`${instrument.kind} is missing app position ${position}.`)
      const sourceNumber = expectedStart + position - 1
      if (!sourceNumbers.has(sourceNumber)) throw new Error(`${instrument.kind} is missing source question ${sourceNumber}.`)
    }
  }
  if (new Set(allSourceNumbers).size !== 60 || allSourceNumbers.some((value, index, values) => values.indexOf(value) !== index)) {
    throw new Error('Source question numbers must be unique across the complete 60-question package.')
  }
  return data
}

function questionMatches(row: Record<string, unknown>, source: Instrument['questions'][number]) {
  const options = typeof row.options === 'string' ? JSON.parse(row.options) : row.options
  return Number(row.position) === source.position
    && Number(row.source_question_number) === source.source_question_number
    && row.prompt === source.prompt
    && JSON.stringify(options) === JSON.stringify(source.options)
    && Number(row.correct_option) === source.correct_option
    && row.source_locator === source.source_locator
}

const bytes = readFileSync(sourcePath)
const data = validatePackage(bytes)
const jsonChecksum = createHash('sha256').update(bytes).digest('hex')
const sourceVersion = `science10-term1-60q-${data.metadata.source_sha256.slice(0, 16)}-format-${data.metadata.format_version}`
const sourceName = 'SCISENSE Science 10 official overall instruments'
const summary = {
  file: path.relative(process.cwd(), sourcePath).replace(/\\/g, '/'),
  jsonSha256: jsonChecksum,
  officialSourceSha256: data.metadata.source_sha256,
  contentVersion: sourceVersion,
  pretest: { sourceQuestions: '1-30', appQuestions: '1-30', items: 30 },
  posttest: { sourceQuestions: '31-60', appQuestions: '1-30', items: 30 },
  choicesPerQuestion: 4,
  keyedQuestions: 60,
  status: 'draft'
}

if (!process.env.DATABASE_URL) {
  if (!dryRun) throw new Error('DATABASE_URL is required for an assessment import. Use --dry-run to validate the JSON without a database.')
  console.log('Official assessment package validation passed. No database connection was used and no records were changed.', summary)
  process.exit(0)
}

const useSsl = process.env.DATABASE_SSL === 'true'
const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined
})

async function auditImportedVersion() {
  const version = await db.query('select id,status,checksum from content_versions where source_name=$1 and source_version=$2', [sourceName, sourceVersion])
  if (!version.rows[0]) throw new Error(`Content version ${sourceVersion} has not been imported.`)
  if (version.rows[0].checksum !== jsonChecksum) throw new Error('The imported content-version checksum does not match the official JSON.')
  const assessments: Array<Record<string, unknown>> = []
  for (const instrument of data.assessments) {
    const assessment = await db.query(`select id,status,active_for_students from assessments
      where kind=$1 and session_id is null and content_version_id=$2`, [instrument.kind, version.rows[0].id])
    if (!assessment.rows[0]) throw new Error(`The imported ${instrument.kind} assessment is missing.`)
    const questions = await db.query(`select position,source_question_number,prompt,options,correct_option,source_locator
      from assessment_questions where assessment_id=$1 order by position`, [assessment.rows[0].id])
    if (questions.rows.length !== 30 || questions.rows.some((row, index) => !questionMatches(row, instrument.questions[index]))) {
      throw new Error(`${instrument.kind} database content does not exactly match all 30 official source questions and keys.`)
    }
    const attempts = await db.query('select count(*)::int count from assessment_attempts where assessment_id=$1 and official', [assessment.rows[0].id])
    assessments.push({ kind: instrument.kind, assessmentId: assessment.rows[0].id, items: questions.rows.length, status: assessment.rows[0].status, activeForStudents: assessment.rows[0].active_for_students, officialAttempts: attempts.rows[0].count })
  }
  return assessments
}

async function databasePreview() {
  const version = await db.query('select id,status,checksum from content_versions where source_name=$1 and source_version=$2', [sourceName, sourceVersion])
  const existing = version.rows[0]
    ? await db.query(`select a.id,a.kind,a.status,a.active_for_students,count(q.id)::int item_count,
        (select count(*)::int from assessment_attempts aa where aa.assessment_id=a.id and aa.official) official_attempts
        from assessments a left join assessment_questions q on q.assessment_id=a.id
        where a.content_version_id=$1 and a.kind in('pretest','posttest')
        group by a.id order by a.kind`, [version.rows[0].id])
    : { rows: [] }
  const historical = await db.query(`select a.kind,count(distinct a.id)::int versions,count(aa.id)::int official_attempts
    from assessments a left join assessment_attempts aa on aa.assessment_id=a.id and aa.official
    where a.kind in('pretest','posttest') group by a.kind order by a.kind`)
  return { contentVersionExists: Boolean(version.rows[0]), importedVersions: existing.rows, historicalRecords: historical.rows }
}

if (dryRun) {
  try {
    console.log('Official assessment package validation and database dry-run passed. No records were changed.', { ...summary, preview: await databasePreview() })
  } finally { await db.end() }
  process.exit(0)
}

if (auditOnly) {
  try {
    console.log('Official overall-instrument database audit passed. All wording, four-choice arrays, source mappings, and answer keys match the JSON.', { ...summary, assessments: await auditImportedVersion() })
  } finally { await db.end() }
  process.exit(0)
}

const client = await db.connect()
try {
  await client.query('begin')
  await client.query("select pg_advisory_xact_lock(hashtext('scisense-official-overall-instrument-import'))")

  const beforeAttempts = await client.query(`select count(*)::int count,
    md5(coalesce(string_agg(to_jsonb(attempt)::text,'' order by attempt.id),'')) fingerprint
    from assessment_attempts attempt`)

  await client.query(`insert into content_versions(source_name,source_file,source_version,checksum,status)
    values($1,$2,$3,$4,'draft') on conflict(source_name,source_version) do nothing`,
    [sourceName, summary.file, sourceVersion, jsonChecksum])
  const version = await client.query(`select id,source_file,checksum,status from content_versions
    where source_name=$1 and source_version=$2 for update`, [sourceName, sourceVersion])
  const versionRow = version.rows[0]
  if (!versionRow) throw new Error('The assessment content version could not be created.')
  if (versionRow.checksum !== jsonChecksum) throw new Error('The existing content version has a different JSON checksum. Create a new reviewed source version instead of overwriting it.')

  const results: Array<Record<string, unknown>> = []
  for (const instrument of data.assessments) {
    let assessment = await client.query(`select id,status,active_for_students from assessments
      where kind=$1 and session_id is null and content_version_id=$2 for update`, [instrument.kind, versionRow.id])
    let created = false
    if (!assessment.rows[0]) {
      assessment = await client.query(`insert into assessments(kind,title,status,content_version_id,active_for_students)
        values($1,$2,'draft',$3,false) returning id,status,active_for_students`, [instrument.kind, instrument.title, versionRow.id])
      created = true
    }
    const assessmentRow = assessment.rows[0]
    const attempts = await client.query('select count(*)::int count from assessment_attempts where assessment_id=$1 and official', [assessmentRow.id])
    const questions = await client.query(`select position,source_question_number,prompt,options,correct_option,source_locator
      from assessment_questions where assessment_id=$1 order by position`, [assessmentRow.id])

    if (questions.rows.length === 0) {
      if (Number(attempts.rows[0].count) > 0 || assessmentRow.status !== 'draft' || assessmentRow.active_for_students) {
        throw new Error(`Refusing to populate protected ${instrument.kind} assessment ${assessmentRow.id}.`)
      }
      for (const question of instrument.questions) {
        await client.query(`insert into assessment_questions(
          assessment_id,position,source_question_number,prompt,options,correct_option,source_locator
        ) values($1,$2,$3,$4,$5,$6,$7)`, [
          assessmentRow.id, question.position, question.source_question_number, question.prompt,
          JSON.stringify(question.options), question.correct_option, question.source_locator
        ])
      }
    } else {
      if (questions.rows.length !== 30 || questions.rows.some((row, index) => !questionMatches(row, instrument.questions[index]))) {
        throw new Error(`Existing ${instrument.kind} version ${assessmentRow.id} does not exactly match the official JSON. No records were changed.`)
      }
    }
    results.push({ kind: instrument.kind, assessmentId: assessmentRow.id, created, status: assessmentRow.status, activeForStudents: assessmentRow.active_for_students, officialAttempts: attempts.rows[0].count })
  }

  for (const instrument of data.assessments) {
    const audit = await client.query(`select q.position,q.source_question_number,q.prompt,q.options,q.correct_option,q.source_locator
      from assessments a join assessment_questions q on q.assessment_id=a.id
      where a.kind=$1 and a.session_id is null and a.content_version_id=$2 order by q.position`, [instrument.kind, versionRow.id])
    if (audit.rows.length !== 30 || audit.rows.some((row, index) => !questionMatches(row, instrument.questions[index]))) {
      throw new Error(`Post-import database audit failed for ${instrument.kind}.`)
    }
  }

  const afterAttempts = await client.query(`select count(*)::int count,
    md5(coalesce(string_agg(to_jsonb(attempt)::text,'' order by attempt.id),'')) fingerprint
    from assessment_attempts attempt`)
  if (JSON.stringify(afterAttempts.rows[0]) !== JSON.stringify(beforeAttempts.rows[0])) {
    throw new Error('Attempt-history audit failed. The import transaction was rolled back.')
  }

  await client.query('commit')
  console.log('Official overall instruments imported safely as Draft versions.', { ...summary, assessments: results, attemptHistoryUnchanged: true })
} catch (error) {
  await client.query('rollback')
  throw error
} finally {
  client.release()
  await db.end()
}

