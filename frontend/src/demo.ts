import type { Benchmark, Finding, Policy, Scan, Stats } from './types'

type Snapshot = {
  scans: Scan[]
  stats: Stats
  policy: Policy
  benchmark: Benchmark
  findings: Record<string, Finding[]>
  events: Record<
    string,
    { type: string; case_id?: string; title?: string; decision?: string }[]
  >
}
let pending: Promise<Snapshot> | undefined
async function snapshot() {
  pending ??= fetch('/demo/snapshot.json')
    .then((r) => {
      if (!r.ok) throw new Error('Unable to load demo data.')
      return r.json()
    })
    .catch((e) => {
      pending = undefined
      throw e
    })
  return pending
}

async function recordedScan(id: string) {
  const scan = (await snapshot()).scans.find((s) => s.id === id)
  if (!scan) throw new Error('Recording unavailable.')
  return scan
}

async function readOnly(): Promise<never> {
  throw new Error('Demo mode is read-only.')
}

export const demoApi = {
  stats: async () => (await snapshot()).stats,
  scans: async () => (await snapshot()).scans,
  scan: recordedScan,
  policy: async () => (await snapshot()).policy,
  findings: async (id: string) => (await snapshot()).findings[id],
  benchmark: async (baseline: string, protectedId: string) => {
    if (
      (await recordedScan(baseline)).protected ||
      !(await recordedScan(protectedId)).protected
    )
      throw new Error('Invalid recording pair.')
    return (await snapshot()).benchmark
  },
  createScan: readOnly,
  cancelScan: readOnly,
  savePolicy: readOnly,
  reportUrl: (id: string, format: 'pdf' | 'html' | 'json') =>
    `/demo/agentprobe-${id}.${format}`,
}

export async function recordedEvents(id: string) {
  const events = (await snapshot()).events[id]
  return events
    .map((e) =>
      [e.type, e.case_id, e.title, e.decision].filter(Boolean).join('  '),
    )
    .reverse()
}
