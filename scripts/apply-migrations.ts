import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import pg from 'pg'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing.')
const useSsl = process.env.DATABASE_SSL === 'true'
const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined
})
const client = await db.connect()
try {
  await client.query("select pg_advisory_lock(hashtext('scisense-schema-migrations'))")
  for (const file of ['database/001_initial.sql', 'database/002_scisense.sql', 'database/003_assessment_versions.sql']) {
    await client.query(await readFile(file, 'utf8'))
    console.log(`Applied ${file}`)
  }
} finally {
  await client.query("select pg_advisory_unlock(hashtext('scisense-schema-migrations'))").catch(() => undefined)
  client.release()
  await db.end()
}
