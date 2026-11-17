import assert from 'node:assert/strict'
import { groupOverallVersions, type OverallVersionSummary } from '../src/lib/overallVersions.js'

type TestVersion = OverallVersionSummary & { status: string; active_for_students: boolean }
const versions: TestVersion[] = [
  { id: 'old-pre', kind: 'pretest', item_count: 16, source_name: 'Legacy source', created_at: '2026-01-01T00:00:00Z', status: 'published', active_for_students: true },
  { id: 'new-pre', kind: 'pretest', item_count: 30, source_name: 'SCISENSE Science 10 official overall instruments', created_at: '2026-11-01T00:00:00Z', status: 'draft', active_for_students: false },
  { id: 'old-post', kind: 'posttest', item_count: 16, source_name: 'Legacy source', created_at: '2026-01-01T00:00:00Z', status: 'published', active_for_students: true },
  { id: 'new-post', kind: 'posttest', item_count: 30, source_name: 'SCISENSE Science 10 official overall instruments', created_at: '2026-11-01T00:00:00Z', status: 'draft', active_for_students: false }
]

const snapshot = JSON.stringify(versions)
const grouped = groupOverallVersions(versions)
assert.deepEqual(grouped.current.map(item => item.id), ['new-pre', 'new-post'])
assert.deepEqual(grouped.previous.map(item => item.id), ['old-pre', 'old-post'])
assert.equal(grouped.previous.every(item => item.active_for_students), true, 'Active historical versions must remain accessible.')
assert.equal(JSON.stringify(versions), snapshot, 'Presentation grouping must not mutate version records or statuses.')
console.log('Overall-instrument presentation regression passed: one intended 30-item card per kind, with active historical versions retained separately.')

