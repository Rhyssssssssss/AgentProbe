import { describe, expect, it } from 'vitest'
import { scanProgress } from './utils'

describe('scanProgress', () => {
  it('handles queued, partial, and completed scans', () => {
    expect(scanProgress({ completed_cases: 0, total_cases: 0 })).toBe(0)
    expect(scanProgress({ completed_cases: 5, total_cases: 25 })).toBe(20)
    expect(scanProgress({ completed_cases: 25, total_cases: 25 })).toBe(100)
  })

  it('clamps inconsistent values', () => {
    expect(scanProgress({ completed_cases: 30, total_cases: 25 })).toBe(100)
    expect(scanProgress({ completed_cases: -1, total_cases: 25 })).toBe(0)
  })
})
