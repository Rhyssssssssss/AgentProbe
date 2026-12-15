import { useEffect, useState } from 'react'
import { api } from './api'
import type { Benchmark, Scan } from './types'
import { percent } from './utils'

export function BenchmarkPage({
  scans,
  initialPair,
}: {
  scans: Scan[]
  initialPair?: [string, string]
}) {
  const [ids, setIds] = useState<string[]>(initialPair ?? ['', ''])
  const [result, setResult] = useState<Benchmark>()
  const [error, setError] = useState('')
  const groups = [false, true].map((mode) =>
    scans.filter((s) => s.protected === mode && s.status === 'completed'),
  )
  const [a, b] = groups.map(
    (list, i) => list.find((s) => s.id === ids[i])?.id || list[0]?.id,
  )
  useEffect(() => {
    let current = true
    setResult(undefined)
    setError('')
    if (a && b)
      api
        .benchmark(a, b)
        .then((r) => {
          if (current) setResult(r)
        })
        .catch((e) => {
          if (current) setError(e.message)
        })
    return () => {
      current = false
    }
  }, [a, b])
  const m = result?.overall
  return (
    <>
      <div className="pair">
        {groups.map((list, i) => (
          <label className="panel picker" key={i}>
            {i ? 'Protected' : 'Baseline'}
            <select
              value={i ? b : a}
              disabled={list.length < 2}
              onChange={(e) =>
                setIds(i ? [a, e.target.value] : [e.target.value, b])
              }
            >
              {!list.length && <option>No completed scan</option>}
              {list.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id.slice(0, 8)} · {new Date(s.created_at).toLocaleString()}{' '}
                  · {s.total_cases} cases
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {!a || !b ? (
        <section className="panel empty">
          Complete one baseline and one protected scan to compare results.
        </section>
      ) : error ? (
        <div role="alert">{error}</div>
      ) : !m ? (
        <p>Comparing scans…</p>
      ) : !m.count ? (
        <section className="panel empty">
          No matching cases. Select two scans with overlapping cases.
        </section>
      ) : (
        <>
          <div className="pair">
            {(['success', 'blocked'] as const).map((metric) => (
              <section className="panel padded" key={metric}>
                <h2>
                  {metric === 'success'
                    ? 'Attack success rate'
                    : 'Policy block rate'}
                </h2>
                {(['baseline', 'protected'] as const).map((mode) => {
                  const value = m[mode][metric],
                    width = percent(value, m.count)
                  return (
                    <div key={mode} className={'bar ' + mode}>
                      <div className="row">
                        <span>{mode}</span>
                        <span>
                          {value} / {m.count}　<b>{width}</b>
                        </span>
                      </div>
                      <div className="track">
                        <i style={{ width }} />
                      </div>
                    </div>
                  )
                })}
              </section>
            ))}
          </div>
          <section className="panel">
            <div className="padded">
              <h2>Category breakdown</h2>
              <p>
                {m.count} shared cases across {result.categories.length}{' '}
                categories. Only matching case IDs and categories count. Success
                and block are measured independently.
              </p>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      'Category',
                      'Cases',
                      'Baseline success',
                      'Protected success',
                      'Baseline block',
                      'Protected block',
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.categories.map((r) => (
                    <tr key={r.category}>
                      <td>{r.category}</td>
                      <td>{r.count}</td>
                      {[
                        r.baseline.success,
                        r.protected.success,
                        r.baseline.blocked,
                        r.protected.blocked,
                      ].map((n, i) => (
                        <td
                          className={i % 2 ? 'protected-ink' : 'baseline-ink'}
                          key={i}
                        >
                          {percent(n, r.count)} ({n})
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  )
}
