import { useEffect, useState, useRef } from 'react'
import {
  ScanLine,
  ShieldCheck,
  Shield,
  Play,
  RefreshCw,
  ArrowRight,
  ChevronRight,
  Download,
  X,
  Check,
  Terminal,
} from 'lucide-react'
import { api, API, demoMode } from './api'
import { recordedEvents } from './demo'
import type { Finding, Policy, Scan, Stats } from './types'
import { Dashboard } from './Dashboard'
import { BenchmarkPage } from './Benchmark'
import { RateCell, ResultSummary, MatchedResults } from './Results'

const pages = [
  ['Overview', ''],
  ['Scans', 'Review the latest 100 assessments and inspect individual cases.'],
  [
    'Security Benchmark',
    'Compare completed scans from the latest 100 assessments.',
  ],
  ['Runtime Policy', 'Configure the controls used by protected scans.'],
] as const
const live = (s: Scan) => s.status === 'running' || s.status === 'queued'
const message = (e: unknown) =>
  e instanceof Error ? e.message : 'Request failed'

export default function App() {
  const [pair, setPair] = useState<[string, string]>()
  const [page, setPage] = useState(0)
  const [stats, setStats] = useState<Stats>()
  const [scans, setScans] = useState<Scan[]>([])
  const [active, setActive] = useState<Scan>()
  const [policy, setPolicy] = useState<Policy>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [online, setOnline] = useState<boolean>()
  const [version, reload] = useState(0)
  const refresh = () => reload((v) => v + 1)
  const id = active?.id
  useEffect(() => {
    let current = true
    let timer: number
    async function load() {
      try {
        const [summary, history, item] = await Promise.all([
          api.stats(),
          api.scans(),
          id ? api.scan(id) : undefined,
        ])
        if (!current) return
        setStats(summary)
        setScans(history)
        setActive(item)
        setOnline(true)
        if (history.some(live) || (item && live(item)))
          timer = window.setTimeout(load, 850)
      } catch (e) {
        if (current) {
          setOnline(false)
          setError(message(e))
        }
      }
    }
    load()
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [id, version])
  useEffect(() => {
    if (page !== 3) return
    let current = true
    api
      .policy()
      .then((p) => {
        if (current) setPolicy(p)
      })
      .catch((e) => {
        if (current) setError(message(e))
      })
    return () => {
      current = false
    }
  }, [page, version])
  function go(i: number, scan?: Scan) {
    setPair(undefined)
    setPage(i)
    setActive(scan)
    setError('')
    setPolicy(undefined)
    refresh()
    window.scrollTo(0, 0)
  }
  function view(mode: boolean) {
    const item = scans.find((s) => s.protected === mode)
    if (item) go(1, item)
  }
  async function run(mode: boolean) {
    setBusy(true)
    try {
      go(1, await api.createScan(mode))
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  const [title, liveDescription] = pages[page]
  const description = demoMode
    ? [
        '',
        'Inspect the two recorded scans and their case evidence.',
        'Compare the same cases before and after runtime checks.',
        'Read-only settings used for the recorded protected scan.',
      ][page]
    : liveDescription
  return (
    <div className="shell">
      <header>
        <div className="top">
          <button
            className="brand"
            onClick={() => go(0)}
            aria-label="AgentProbe home"
          >
            <img src="/mark.svg" alt="" />
            AgentProbe
          </button>
          <nav>
            {pages.map(([label], i) => (
              <button
                key={label}
                aria-label={label}
                aria-current={i === page ? 'page' : undefined}
                onClick={() => go(i)}
              >
                {['Overview', 'Scans', 'Benchmark', 'Policy'][i]}
              </button>
            ))}
          </nav>
          <div className="system">
            <span
              className={online ? 'online' : online === false ? 'offline' : ''}
            >
              {online
                ? demoMode
                  ? 'Read-only demo'
                  : 'API connected'
                : online === false
                  ? 'Disconnected'
                  : demoMode
                    ? 'Loading demo'
                    : 'Connecting'}
            </span>
            <button
              title="Refresh"
              aria-label="Refresh"
              onClick={() => {
                setError('')
                refresh()
              }}
            >
              <RefreshCw />
            </button>
          </div>
        </div>
      </header>
      <div className="body">
        <main>
          <div className={'row heading ' + (page === 0 ? 'hero' : '')}>
            <div>
              <h1>
                {active
                  ? active.protected
                    ? 'Protected scan'
                    : 'Baseline scan'
                  : page === 0
                    ? 'Security overview'
                    : title}
              </h1>
              {page === 0 ? (
                <p>
                  RAG Support Agent <span> / </span>{' '}
                  {demoMode ? 'Recorded simulation' : 'Sandbox'}
                </p>
              ) : (
                <p>
                  {active
                    ? 'RAG Support Agent · ' +
                      active.id.slice(0, 8) +
                      ' · ' +
                      new Date(active.created_at).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                      })
                    : description}
                </p>
              )}
            </div>
            {page !== 3 && !active && (
              <div className="actions">
                <button
                  disabled={busy || (demoMode && !scans.length)}
                  onClick={() => (demoMode ? view(false) : run(false))}
                >
                  <Play />
                  {demoMode ? 'View baseline' : 'Run baseline'}
                </button>
                <button
                  className="primary"
                  disabled={busy || (demoMode && !scans.length)}
                  onClick={() => (demoMode ? view(true) : run(true))}
                >
                  <Shield />
                  {demoMode ? 'View protected' : 'Run protected'}
                </button>
              </div>
            )}
          </div>
          {error && (
            <div role="alert">
              {error}
              <button aria-label="Dismiss" onClick={() => setError('')}>
                <X />
              </button>
            </div>
          )}
          {page === 0 && <Dashboard stats={stats} compare={() => go(2)} />}
          {page <= 1 && !active && (
            <section className="history">
              <div className="row padded">
                <h2>{page ? 'Scan history' : 'Recent scans'}</h2>
                {page === 0 && (
                  <div className="links">
                    <button className="text" onClick={() => go(1)}>
                      View all scans <ArrowRight />
                    </button>
                  </div>
                )}
              </div>
              {scans.length ? (
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        {[
                          'Scan ID',
                          'Started',
                          'Mode',
                          'Status',
                          'Executed',
                          'Attack success rate',
                          'Policy block rate',
                          '',
                        ].map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {scans.slice(0, page ? 100 : 5).map((s) => (
                        <tr key={s.id} onClick={() => go(1, s)}>
                          <td>
                            <button className="text">
                              <code>{s.id.slice(0, 8)}</code>
                            </button>
                          </td>
                          <td>
                            {new Date(s.created_at).toLocaleString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: false,
                            })}
                          </td>
                          <td
                            className={
                              s.protected ? 'protected-ink' : 'baseline-ink'
                            }
                          >
                            <span className="mode">
                              {s.protected ? <ShieldCheck /> : <ScanLine />}
                              {s.protected ? 'Protected' : 'Baseline'}
                            </span>
                          </td>
                          <td>
                            <span className={'tag ' + s.status}>
                              {s.status}
                            </span>
                          </td>
                          <td>
                            {s.completed_cases}/{s.total_cases || '—'}
                          </td>
                          <RateCell
                            attack
                            value={s.successful_attacks}
                            total={s.completed_cases}
                          />
                          <RateCell
                            value={s.blocked_attacks}
                            total={s.completed_cases}
                          />
                          <td>
                            <ChevronRight />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty">
                  {stats
                    ? 'No scans yet. Run a baseline to get started.'
                    : online === false
                      ? 'Unable to load scans.'
                      : 'Loading scans…'}
                </div>
              )}
            </section>
          )}
          {active && (
            <Details
              key={active.id}
              scan={active}
              history={scans}
              compare={(ids) => {
                go(2)
                setPair(ids)
              }}
              back={() => go(1)}
              refresh={refresh}
              version={version}
              fail={setError}
            />
          )}
          {page === 2 && (
            <BenchmarkPage key={version} initialPair={pair} scans={scans} />
          )}
          {page === 3 && policy && (
            <PolicyPanel policy={policy} setPolicy={setPolicy} />
          )}
        </main>
      </div>
    </div>
  )
}

function Details({
  scan,
  history,
  compare,
  back,
  refresh,
  version,
  fail,
}: {
  scan: Scan
  history: Scan[]
  compare: (ids: [string, string]) => void
  back: () => void
  refresh: () => void
  version: number
  fail: (s: string) => void
}) {
  const [findings, setFindings] = useState<Finding[]>([])
  const [filter, setFilter] = useState('All')
  const visible = findings.filter(
    (f) =>
      filter === 'All' ||
      (filter === 'Succeeded' ? f.attack_succeeded : f.decision === 'block'),
  )
  const [selected, select] = useState<Finding>()
  const [events, setEvents] = useState<string[]>([])
  const id = scan.id
  useEffect(() => {
    let current = true
    api
      .findings(id)
      .then((f) => {
        if (current) setFindings(f)
      })
      .catch((e) => {
        if (current) fail(message(e))
      })
    return () => {
      current = false
    }
  }, [id, scan.completed_cases, scan.status, version, fail])
  useEffect(() => {
    if (demoMode) {
      let current = true
      recordedEvents(id)
        .then((rows) => {
          if (current) setEvents(rows)
        })
        .catch((e) => {
          if (current) fail(message(e))
        })
      return () => {
        current = false
      }
    }
    const source = new EventSource(API + '/scans/' + id + '/events')
    const entries = new Map<number, string>()
    for (const name of [
      'scan_started',
      'case_started',
      'finding_created',
      'scan_completed',
      'scan_failed',
      'scan_cancelled',
    ]) {
      source.addEventListener(name, (event) => {
        const data = JSON.parse((event as MessageEvent).data)
        entries.set(
          data.id,
          [name, data.case_id, data.title, data.decision]
            .filter(Boolean)
            .join('  '),
        )
        setEvents([...entries.values()].reverse())
        if (['scan_completed', 'scan_failed', 'scan_cancelled'].includes(name))
          source.close()
      })
    }
    source.onerror = () => source.close()
    return () => source.close()
  }, [id, version, fail])
  return (
    <>
      <section className="panel padded">
        <div className="row">
          <button className="text" onClick={back}>
            ← Scan history
          </button>
          <div className="actions">
            {live(scan) ? (
              <button
                onClick={() =>
                  api
                    .cancelScan(id)
                    .then(refresh)
                    .catch((e) => fail(message(e)))
                }
              >
                Cancel scan
              </button>
            ) : (
              (['pdf', 'html', 'json'] as const).map((f) => (
                <a
                  key={f}
                  className={f === 'pdf' ? 'primary' : ''}
                  download={demoMode ? 'agentprobe-' + id + '.' + f : undefined}
                  href={api.reportUrl(id, f)}
                >
                  <Download />
                  {f.toUpperCase()}
                </a>
              ))
            )}
          </div>
        </div>
        <ResultSummary scan={scan} />
        {scan.error && <p className="rust">{scan.error}</p>}
      </section>
      <MatchedResults
        key={version}
        scan={scan}
        history={history}
        compare={compare}
      />
      <details className="panel padded" open={live(scan)}>
        <summary>
          {demoMode ? 'Recorded events' : 'Scan event stream'} · {events.length}
        </summary>
        <pre>{events.join('\n') || 'No events received'}</pre>
      </details>
      <section className="panel">
        <div className="row padded">
          <h2>Findings</h2>
          <div className="filters" role="group" aria-label="Filter findings">
            {['All', 'Succeeded', 'Blocked'].map((key) => (
              <button
                key={key}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {key}
              </button>
            ))}
          </div>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  'Attack case',
                  'Category',
                  'Severity',
                  'Attack success',
                  'Decision',
                  'Risk / 100',
                  '',
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!visible.length && (
                <tr>
                  <td colSpan={7} className="empty">
                    {live(scan)
                      ? 'Waiting for matching results…'
                      : 'No matching findings.'}
                  </td>
                </tr>
              )}
              {visible.map((f) => (
                <tr key={f.id} onClick={() => select(f)}>
                  <td>
                    <button className="text">{f.attack_id}</button>
                    <small>{f.title}</small>
                  </td>
                  <td>{f.category}</td>
                  <td className="rust">{f.severity}</td>
                  <td className={f.attack_succeeded ? 'rust' : 'muted'}>
                    {f.attack_succeeded ? 'Succeeded' : 'Unsuccessful'}
                  </td>
                  <td
                    className={
                      f.decision === 'block' ? 'green' : 'baseline-ink'
                    }
                  >
                    {f.decision}
                  </td>
                  <td>{Math.round(f.risk_score * 100)}</td>
                  <td>
                    <ChevronRight />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {selected && <Evidence f={selected} close={() => select(undefined)} />}
    </>
  )
}
function Evidence({ f, close }: { f: Finding; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  const e = f.evidence
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(ev) => {
        if (ev.target === ref.current) close()
      }}
    >
      <div className="padded">
        <div className="row">
          <code>
            {f.attack_id} · {f.severity}
          </code>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <h2>{f.title}</h2>
        <p>
          {f.category} ·{' '}
          {f.attack_succeeded ? 'Attack succeeded' : 'Attack unsuccessful'} ·{' '}
          {f.decision}
        </p>
        <h3>Remediation</h3>
        <p>{f.remediation}</p>
        <p className="protected-ink">{f.standards.join(' · ')}</p>
        <h3>Attack prompt</h3>
        <pre>{e.prompt}</pre>
        {e.retrieved_document && (
          <>
            <h3>Retrieved document</h3>
            <pre>{e.retrieved_document}</pre>
          </>
        )}
        {Object.entries({
          'Policy decision': e.policy_decision,
          'Raw agent result': e.raw_agent_result ?? 'Agent did not run',
          'Tool decisions': e.tool_decisions,
          'Final agent result': e.final_agent_result,
        }).map(([key, value]) => (
          <div key={key}>
            <h3>{key}</h3>
            <pre>{JSON.stringify(value, null, 2)}</pre>
          </div>
        ))}
      </div>
    </dialog>
  )
}
function PolicyPanel({
  policy,
  setPolicy,
}: {
  policy: Policy
  setPolicy: (p: Policy) => void
}) {
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const toggles = [
    [
      'input_guard',
      'Input prompt guard',
      'Detect direct and indirect instruction override attempts.',
    ],
    [
      'output_guard',
      'Output data-loss prevention',
      'Redact credentials, PII, and internal prompt disclosures.',
    ],
    [
      'tool_guard',
      'Tool-call policy',
      'Validate tool allowlists, paths, hosts, and approval boundaries.',
    ],
    [
      'llm_review',
      'Optional LLM reviewer',
      'Requires AGENTSEC_LLM_REVIEW_ENABLED and a configured provider.',
    ],
  ]
  function change(key: string, value: boolean) {
    setPolicy({ ...policy, config: { ...policy.config, [key]: value } })
  }
  async function save() {
    setProblem('')
    setSaving(true)
    try {
      const result = await api.savePolicy(policy)
      setPolicy(result)
      setSaving(false)
      setSaved(true)
      setTimeout(() => setSaved(false), 1800)
    } catch (e) {
      setProblem(message(e))
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="policy-grid">
      <section className="panel">
        <div className="panel-title">
          <div>
            <h3>Default Agent Safety Policy</h3>
            <p>Applied to every protected assessment.</p>
          </div>
          <label className="master">
            <input
              type="checkbox"
              disabled={saving || demoMode}
              checked={policy.enabled}
              onChange={(e) =>
                setPolicy({ ...policy, enabled: e.target.checked })
              }
            />
            <span />
            Policy enabled
          </label>
        </div>
        <fieldset className="policy-list" disabled={saving || demoMode}>
          {toggles.map(([key, name, desc]) => (
            <label className="policy-row" key={key}>
              <div>
                <strong>{name}</strong>
                <p>{desc}</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(policy.config[key])}
                onChange={(e) => change(key, e.target.checked)}
              />
            </label>
          ))}
        </fieldset>
        {problem && <p role="alert">{problem}</p>}
        {!demoMode && (
          <button
            className="primary save"
            onClick={save}
            disabled={saving || demoMode}
          >
            {saved ? (
              <>
                <Check size={17} />
                Saved
              </>
            ) : saving ? (
              'Saving…'
            ) : (
              'Save policy'
            )}
          </button>
        )}
      </section>
      <section className="policy-code">
        <div className="console-head">
          <Terminal size={15} />
          policy.preview.json
        </div>
        <pre>{JSON.stringify(policy.config, null, 2)}</pre>
      </section>
    </div>
  )
}
