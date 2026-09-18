import type { Scan } from './types'

export function scanProgress(scan: Pick<Scan, 'completed_cases' | 'total_cases'>): number {
  if (scan.total_cases <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((scan.completed_cases / scan.total_cases) * 100)))
}
