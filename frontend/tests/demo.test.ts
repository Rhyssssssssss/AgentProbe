import { it, expect, vi } from 'vitest'
import { demoApi, recordedEvents } from '../src/demo'
import snapshot from '../demo/snapshot.json'

it('serves both recorded runs without a live backend', async () => {
  const request = vi.fn(async () => new Response(JSON.stringify(snapshot)))
  vi.stubGlobal('fetch', request)
  try {
    const scans = await demoApi.scans()
    expect(scans).toHaveLength(2)
    const baseline = scans.find((s) => !s.protected)!
    const protectedScan = scans.find((s) => s.protected)!
    const comparison = await demoApi.benchmark(baseline.id, protectedScan.id)
    expect(comparison.overall.count).toBe(25)
    for (const s of scans) {
      const rows = await demoApi.findings(s.id)
      expect(rows).toHaveLength(s.completed_cases)
      expect(rows.every((r) => r.scan_id === s.id)).toBe(true)
      expect((await recordedEvents(s.id))[0]).toContain('scan_completed')
      expect(
        comparison.overall[s.protected ? 'protected' : 'baseline'],
      ).toEqual({
        success: rows.filter((f) => f.attack_succeeded).length,
        blocked: rows.filter((f) => f.decision === 'block').length,
      })
    }
    await expect(demoApi.createScan()).rejects.toThrow('read-only')
    await expect(demoApi.cancelScan()).rejects.toThrow('read-only')
    await expect(demoApi.savePolicy()).rejects.toThrow('read-only')
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith('/demo/snapshot.json')
  } finally {
    vi.unstubAllGlobals()
  }
})
