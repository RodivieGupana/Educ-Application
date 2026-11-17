import 'dotenv/config'
import { db } from '../server/db.js'
import { assertRequiredSchema } from '../server/schema.js'

try {
  const result = await assertRequiredSchema(db)
  console.table(result.columns)
  console.log('SCISENSE database schema check passed.', { activeOverallIndex: result.indexPresent })
} finally {
  await db.end()
}

