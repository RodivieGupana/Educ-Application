export interface OverallVersionSummary {
  id: string
  kind: 'pretest' | 'posttest'
  item_count: number
  source_name: string | null
  created_at: string
}

const officialSourceName = 'SCISENSE Science 10 official overall instruments'

function intendedRank(item: OverallVersionSummary) {
  if (item.item_count === 30 && item.source_name === officialSourceName) return 2
  if (item.item_count === 30) return 1
  return 0
}

function newestIntendedFirst(left: OverallVersionSummary, right: OverallVersionSummary) {
  const rankDifference = intendedRank(right) - intendedRank(left)
  if (rankDifference) return rankDifference
  const dateDifference = Date.parse(right.created_at) - Date.parse(left.created_at)
  if (Number.isFinite(dateDifference) && dateDifference) return dateDifference
  return right.id.localeCompare(left.id)
}

export function groupOverallVersions<T extends OverallVersionSummary>(versions: T[]) {
  const current: T[] = []
  const previous: T[] = []
  for (const kind of ['pretest', 'posttest'] as const) {
    const candidates = versions.filter(item => item.kind === kind).sort(newestIntendedFirst)
    if (candidates[0]) current.push(candidates[0])
    previous.push(...candidates.slice(1))
  }
  return { current, previous }
}

