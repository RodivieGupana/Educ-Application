import 'dotenv/config'
import pg from 'pg'

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL })
const result = await db.query(`select
  (select count(*)::int from learning_sessions) as sessions,
  (select count(*)::int from lesson_parts where mode='A') as story_parts,
  (select count(*)::int from lesson_parts where mode='B') as audio_outlines,
  (select count(*)::int from lesson_parts where mode='C') as video_outlines,
  (select count(*)::int from story_checks) as story_checks,
  (select count(*)::int from vocabulary_terms) as vocabulary_terms,
  (select count(*)::int from assessment_questions) as assessment_questions,
  (select count(*)::int from assessment_questions where correct_option is null) as missing_answer_keys`)
console.log(result.rows[0])
const breakdown = await db.query(`select a.kind, coalesce(s.session_number, 0) as session_number, count(q.id)::int as questions
  from assessments a left join learning_sessions s on s.id=a.session_id left join assessment_questions q on q.assessment_id=a.id
  group by a.kind,s.session_number order by a.kind,s.session_number`)
console.table(breakdown.rows)
const accounts = await db.query(`select role,count(*)::int as count from users group by role order by role`)
console.table(accounts.rows)
await db.end()
