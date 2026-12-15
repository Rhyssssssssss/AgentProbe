import { describe, expect, it } from 'vitest'
import { comparisonPair, percent, scanProgress } from './utils'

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

it('distinguishes absent data from zero and rounds rates', () => {
  expect(percent(0, 0)).toBe('—')
  expect(percent(0, 4)).toBe('0%')
  expect(percent(2, 3)).toBe('66.7%')
  expect(percent(4, 4)).toBe('100%')
})

describe('comparisonPair', () => {
  const base = {
    id: 'base',
    protected: false,
    target_id: 'agent',
    status: 'completed',
    total_cases: 1,
    completed_cases: 1,
    successful_attacks: 1,
    blocked_attacks: 0,
    created_at: '',
  } as const
  const protectedScan = { ...base, id: 'protected', protected: true }
  it('keeps the viewed scan and picks the newest eligible opposite mode', () => {
    const history = [
      { ...protectedScan, id: 'partial', status: 'cancelled' as const },
      { ...protectedScan, id: 'different', target_id: 'other' },
      protectedScan,
      { ...protectedScan, id: 'older' },
    ]
    expect(comparisonPair(base, history)).toEqual(['base', 'protected'])
    expect(comparisonPair(protectedScan, [base])).toEqual(['base', 'protected'])
  })
  it('does not compare incomplete or missing pairs', () => {
    expect(
      comparisonPair({ ...base, status: 'running' }, [protectedScan]),
    ).toBeUndefined()
    expect(comparisonPair(base, [base])).toBeUndefined()
  })
})
