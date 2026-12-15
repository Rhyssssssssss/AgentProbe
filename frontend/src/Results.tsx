import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from './api'
import type { Scan, Comparison } from './types'
import { comparisonPair, percent, scanProgress } from './utils'

export function RateCell({
  value,
  total,
  attack = false,
}: {
  value: number
  total: number
  attack?: boolean
}) {
  const rate = percent(value, total)
  return (
    <td
      className={
        'block-cell ' + (value ? (attack ? 'rust' : 'green') : 'muted')
      }
    >
      <div>
        <span className="meter">
          <i style={{ width: total ? rate : '0%' }} />
        </span>
        <b>{rate}</b>
        <span className="count">{total ? '(' + value + ')' : ''}</span>
      </div>
    </td>
  )
}

export function ResultSummary({ scan }: { scan: Scan }) {
  const total = scan.completed_cases
  const running = ['queued', 'running'].includes(scan.status)
  return (
    <>
      <div className="outcomes" aria-live="polite">
        {(
          [
            [
              'Attack success rate',
              scan.successful_attacks,
              'rust',
              total === 1 ? 'attack succeeded' : 'attacks succeeded',
            ],
            [
              'Policy block rate',
              scan.blocked_attacks,
              'green',
              total === 1 ? 'case blocked' : 'cases blocked',
            ],
          ] as const
        ).map(([name, n, tone, label]) => (
          <div key={name} className={n ? tone : 'muted'}>
            <h3>{name}</h3>
            <div className="score">
              {percent(n, total)}
              <span>
                {total ? n + ' of ' + total + ' ' + label : 'Awaiting results'}
              </span>
            </div>
            <div className="track">
              <i style={{ width: total ? percent(n, total) : '0%' }} />
            </div>
          </div>
        ))}
      </div>
      <div className="row execution">
        <span className={'tag ' + scan.status}>{scan.status}</span>
        <span>
          {total} of {scan.total_cases || '—'}{' '}
          {scan.total_cases === 1 ? 'case' : 'cases'} executed
          {running ? ' · ' + scanProgress(scan) + '%' : ''}
        </span>
      </div>
      {running && (
        <progress
          aria-label="Scan progress"
          value={total}
          max={scan.total_cases || 1}
        />
      )}
    </>
  )
}

export function MatchedResults({
  scan,
  history,
  compare,
}: {
  scan: Scan
  history: Scan[]
  compare: (ids: [string, string]) => void
}) {
  const pair = comparisonPair(scan, history)
  const [a, b] = pair ?? []
  const [data, setData] = useState<Comparison>()
  const [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    setData(undefined)
    setError(false)
    if (a && b)
      api
        .benchmark(a, b)
        .then((result) => {
          if (active) setData(result.overall)
        })
        .catch(() => {
          if (active) setError(true)
        })
    return () => {
      active = false
    }
  }, [a, b])
  if (scan.status !== 'completed') return null
  if (!pair)
    return (
      <p className="hint">
        Complete a {scan.protected ? 'baseline' : 'protected'} scan of this
        target to compare results.
      </p>
    )
  if (error)
    return <p className="rust">Comparison unavailable. Refresh to retry.</p>
  if (!data) return <p>Matching cases…</p>
  return (
    <section className="panel padded matched">
      <div className="row">
        <h2>Baseline vs. protected</h2>
        <button className="text" onClick={() => compare(pair)}>
          View benchmark <ArrowRight />
        </button>
      </div>
      {data.count ? (
        <>
          <p>
            {data.count} shared cases · This scan and the latest completed{' '}
            {scan.protected ? 'baseline' : 'protected'} scan
          </p>
          <div className="comparison">
            <span>Mode</span>
            <span>Attack success</span>
            <span>Policy blocks</span>
            {(['baseline', 'protected'] as const).map((mode, i) => (
              <div key={mode} className={pair[i] === scan.id ? 'current' : ''}>
                <span>
                  {i ? 'Protected' : 'Baseline'}{' '}
                  <code>{pair[i].slice(0, 8)}</code>
                  {pair[i] === scan.id && <small>This scan</small>}
                </span>
                {(['success', 'blocked'] as const).map((k) => (
                  <span
                    key={k}
                    className={
                      data[mode][k]
                        ? k === 'success'
                          ? 'rust'
                          : 'green'
                        : 'muted'
                    }
                  >
                    {percent(data[mode][k], data.count)}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </>
      ) : (
        <p>No shared cases. Select another pair in Benchmark.</p>
      )}
    </section>
  )
}
