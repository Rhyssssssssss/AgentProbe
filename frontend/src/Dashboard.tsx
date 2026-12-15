import { ArrowUpRight } from 'lucide-react'
import type { Stats } from './types'
import { percent } from './utils'
import { RangeArt } from './RangeArt'

export function Dashboard({
  stats,
  compare,
}: {
  stats?: Stats
  compare: () => void
}) {
  const items = [
    ['Total scans', stats?.total_scans],
    ['Cases tested', stats?.total_findings],
    ['Successful attacks', stats?.successful_attacks],
    ['Policy blocks', stats?.blocked_attacks],
  ] as const
  const rate = stats
    ? percent(stats.protected_blocks, stats.protected_cases)
    : '—'
  return (
    <section className="summary-grid" aria-label="Security metrics">
      <article className="landscape">
        <RangeArt />
        <h2>Protected block rate target</h2>
        <div className="figure">
          99.99<span>%</span>
        </div>
        <p>
          {!stats ? (
            'Loading results…'
          ) : stats.protected_cases ? (
            <>
              Actual block rate <strong>{rate}</strong>
              <br />
              {stats.protected_blocks.toLocaleString()} of{' '}
              {stats.protected_cases.toLocaleString()} cases blocked
            </>
          ) : (
            'No completed Protected cases yet'
          )}
        </p>
        <button onClick={compare}>
          Compare scans <ArrowUpRight />
        </button>
      </article>
      <div className="all-scans">
        <h2>
          All scans <span>Both modes</span>
        </h2>
        <dl className="totals">
          {items.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value?.toLocaleString() ?? '—'}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
