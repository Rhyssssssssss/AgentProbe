import type { Scan } from './types'

export function scanProgress(
  scan: Pick<Scan, 'completed_cases' | 'total_cases'>,
): number {
  if (scan.total_cases <= 0) return 0
  return Math.min(
    100,
    Math.max(0, Math.round((scan.completed_cases / scan.total_cases) * 100)),
  )
}

export function percent(value: number, total: number) {
  return total > 0 ? Number(((value * 100) / total).toFixed(1)) + '%' : '—'
}

export function comparisonPair(
  scan: Scan,
  history: Scan[],
): [string, string] | undefined {
  if (scan.status !== 'completed') return
  const other = history.find(
    (s) =>
      s.status === 'completed' &&
      s.target_id === scan.target_id &&
      s.protected !== scan.protected,
  )
  if (!other) return
  return scan.protected ? [other.id, scan.id] : [scan.id, other.id]
}
