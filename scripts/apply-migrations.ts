import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import pg from 'pg'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing.')
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL })
for (const file of ['database/001_initial.sql', 'database/002_scisense.sql']) {
  await db.query(await readFile(file, 'utf8'))
  console.log(`Applied ${file}`)
}
await db.end()
