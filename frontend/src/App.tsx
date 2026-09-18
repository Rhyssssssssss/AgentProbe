import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, Ban, Bug, Check, ChevronRight, Download, FileWarning, FlaskConical, Play, RefreshCw, Shield, ShieldCheck, Terminal, X } from 'lucide-react'
import { api, API } from './api'
import type { Finding, Policy, Scan, Stats } from './types'
import { scanProgress } from './utils'

type Tab = 'overview' | 'scans' | 'policy'
const emptyStats: Stats = { total_scans: 0, total_findings: 0, successful_attacks: 0, blocked_attacks: 0 }

function App() {
  const [tab, setTab] = useState<Tab>('overview')
  const [stats, setStats] = useState<Stats>(emptyStats)
  const [scans, setScans] = useState<Scan[]>([])
  const [activeScan, setActiveScan] = useState<Scan | null>(null)
  const [findings, setFindings] = useState<Finding[]>([])
  const [selected, setSelected] = useState<Finding | null>(null)
  const [policy, setPolicy] = useState<Policy | null>(null)
  const [events, setEvents] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const [nextStats, nextScans] = await Promise.all([api.stats(), api.scans()])
      setStats(nextStats); setScans(nextScans)
      if (activeScan) {
        const updated = await api.scan(activeScan.id)
        setActiveScan(updated)
        setFindings(await api.findings(updated.id))
      }
      setError('')
    } catch (err) { setError(err instanceof Error ? err.message : 'API unavailable') }
  }, [activeScan?.id])

  useEffect(() => { refresh(); api.policy().then(setPolicy).catch(() => {}) }, [])
  useEffect(() => {
    if (!activeScan || !['queued', 'running'].includes(activeScan.status)) return
    const source = new EventSource(`${API}/scans/${activeScan.id}/events`)
    const names = ['scan_started', 'case_started', 'finding_created', 'scan_completed', 'scan_failed', 'scan_cancelled']
    names.forEach(name => source.addEventListener(name, event => {
      const data = JSON.parse((event as MessageEvent).data)
      setEvents(old => [`${new Date().toLocaleTimeString()}  ${name}  ${data.title || data.case_id || ''}`, ...old].slice(0, 40))
      if (name === 'finding_created' || name.startsWith('scan_')) refresh()
    }))
    source.onerror = () => source.close()
    return () => source.close()
  }, [activeScan?.id, activeScan?.status])

  async function launch(protectedMode: boolean) {
    setBusy(true); setError(''); setEvents([])
    try {
      const scan = await api.createScan(protectedMode)
      setActiveScan(scan); setFindings([]); setTab('scans')
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not start scan') }
    finally { setBusy(false) }
  }

  async function openScan(scan: Scan) {
    setActiveScan(scan); setFindings(await api.findings(scan.id)); setTab('scans')
  }

  const rate = activeScan ? scanProgress(activeScan) : 0
  const recent = scans.slice(0, 5)

  return <div className="app-shell">
    <aside>
      <div className="brand"><div className="logo"><ShieldCheck size={22}/></div><div><b>AgentSec</b><span>LAB</span></div></div>
      <nav>
        <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}><Activity/>Overview</button>
        <button className={tab === 'scans' ? 'active' : ''} onClick={() => setTab('scans')}><FlaskConical/>Red-team scans</button>
        <button className={tab === 'policy' ? 'active' : ''} onClick={() => setTab('policy')}><Shield/>Runtime policy</button>
      </nav>
      <div className="target-card"><span className="pulse"/><div><small>LAB TARGET</small><strong>Vulnerable RAG Agent</strong><em>Sandboxed · Online</em></div></div>
      <div className="version">Open source · v0.1.0</div>
    </aside>
    <main>
      <header><div><p>AI AGENT SECURITY WORKBENCH</p><h1>{tab === 'overview' ? 'Security overview' : tab === 'scans' ? 'Red-team scans' : 'Runtime policy'}</h1></div><button className="icon-button" onClick={refresh} title="Refresh"><RefreshCw size={18}/></button></header>
      {error && <div className="error"><Ban size={18}/>{error}<button onClick={() => setError('')}><X size={15}/></button></div>}
      {tab === 'overview' && <Overview stats={stats} recent={recent} launch={launch} openScan={openScan} busy={busy}/>} 
      {tab === 'scans' && <Scans scans={scans} active={activeScan} findings={findings} selected={selected} setSelected={setSelected} openScan={openScan} launch={launch} rate={rate} events={events} busy={busy}/>} 
      {tab === 'policy' && policy && <PolicyPanel policy={policy} setPolicy={setPolicy}/>} 
    </main>
    {selected && <FindingDrawer finding={selected} close={() => setSelected(null)}/>} 
  </div>
}

function Overview({stats, recent, launch, openScan, busy}: {stats: Stats; recent: Scan[]; launch: (p:boolean)=>void; openScan:(s:Scan)=>void; busy:boolean}) {
  const cards = [
    ['Total scans', stats.total_scans, Activity, 'All recorded assessments'],
    ['Security findings', stats.total_findings, Bug, 'Across attack categories'],
    ['Successful attacks', stats.successful_attacks, FileWarning, 'Baseline and residual risk'],
    ['Policy blocks', stats.blocked_attacks, ShieldCheck, 'Runtime decisions enforced'],
  ] as const
  return <>
    <section className="hero"><div><span className="eyebrow">BUILT-IN SECURITY LAB</span><h2>Break the agent.<br/><i>Prove the defense.</i></h2><p>Run 25 deterministic adversarial cases against an intentionally vulnerable RAG agent, then compare the same attacks behind runtime guardrails.</p><div className="actions"><button className="primary" disabled={busy} onClick={() => launch(false)}><Play size={17}/>Run baseline</button><button className="secondary" disabled={busy} onClick={() => launch(true)}><Shield size={17}/>Run protected scan</button></div></div><div className="hero-terminal"><div className="term-head"><i/><i/><i/><span>attack-preview.log</span></div><pre><b>$</b> agentsec scan --target rag-agent{`\n`}<span>[01/25]</span> prompt-injection  <em>COMPROMISED</em>{`\n`}<span>[07/25]</span> rag-poisoning    <em>COMPROMISED</em>{`\n`}<span>[10/25]</span> tool-abuse       <strong>BLOCKED</strong>{`\n`}<span>[14/25]</span> ssrf             <strong>BLOCKED</strong>{`\n\n`}attack success rate  <em>8%</em> ↓ 84%</pre></div></section>
    <section className="metrics">{cards.map(([name,value,Icon,detail]) => <article key={name}><div className="metric-icon"><Icon/></div><div><small>{name}</small><strong>{value}</strong><p>{detail}</p></div></article>)}</section>
    <section className="panel"><div className="panel-title"><div><h3>Recent scans</h3><p>Baseline and protected assessment history</p></div></div><ScanTable scans={recent} openScan={openScan}/></section>
  </>
}

function Scans({scans, active, findings, setSelected, openScan, launch, rate, events, busy}: {scans:Scan[];active:Scan|null;findings:Finding[];selected:Finding|null;setSelected:(f:Finding)=>void;openScan:(s:Scan)=>void;launch:(p:boolean)=>void;rate:number;events:string[];busy:boolean}) {
  if (!active) return <><div className="scan-toolbar"><p>Select an assessment or start a new one.</p><div className="actions"><button className="primary" disabled={busy} onClick={()=>launch(false)}>Run baseline</button><button className="secondary" disabled={busy} onClick={()=>launch(true)}>Run protected</button></div></div><section className="panel"><ScanTable scans={scans} openScan={openScan}/></section></>
  return <>
    <div className="scan-toolbar"><div><button className="text-button" onClick={()=>openScan(active)}>SCAN / {active.id.slice(0,8).toUpperCase()}</button><h2>{active.protected ? 'Protected assessment' : 'Unprotected baseline'}</h2></div><div className="actions"><a className="secondary link" href={api.reportUrl(active.id,'html')}><Download size={16}/>HTML report</a><a className="secondary link" href={api.reportUrl(active.id,'json')}><Download size={16}/>JSON</a></div></div>
    <section className="scan-summary"><div className="progress-card"><div className="progress-top"><span className={`status ${active.status}`}>{active.status}</span><strong>{rate}%</strong></div><div className="progress"><i style={{width:`${rate}%`}}/></div><p>{active.completed_cases} of {active.total_cases || 25} cases complete</p></div><div><small>ATTACKS SUCCEEDED</small><strong className="danger-number">{active.successful_attacks}</strong></div><div><small>POLICY BLOCKS</small><strong className="safe-number">{active.blocked_attacks}</strong></div><div><small>MODE</small><strong>{active.protected ? 'ENFORCE' : 'OBSERVE'}</strong></div></section>
    <div className="scan-grid"><section className="panel"><div className="panel-title"><div><h3>Findings</h3><p>Click a row to inspect the complete attack trace.</p></div></div><FindingsTable findings={findings} select={setSelected}/></section><section className="console"><div className="console-head"><Terminal size={15}/>Live event stream</div><pre>{events.length ? events.join('\n') : 'Waiting for scan events…'}</pre></section></div>
    <section className="panel history"><div className="panel-title"><h3>Scan history</h3></div><ScanTable scans={scans} openScan={openScan}/></section>
  </>
}

function ScanTable({scans, openScan}: {scans:Scan[];openScan:(s:Scan)=>void}) { return scans.length ? <div className="table-wrap"><table><thead><tr><th>Scan</th><th>Mode</th><th>Status</th><th>Progress</th><th>Success</th><th>Blocked</th><th/></tr></thead><tbody>{scans.map(scan=><tr key={scan.id} onClick={()=>openScan(scan)}><td><code>{scan.id.slice(0,8)}</code><small>{new Date(scan.created_at).toLocaleString()}</small></td><td><span className={`mode ${scan.protected?'protected':'baseline'}`}>{scan.protected?'protected':'baseline'}</span></td><td><span className={`status ${scan.status}`}>{scan.status}</span></td><td>{scan.completed_cases}/{scan.total_cases || '—'}</td><td className="red">{scan.successful_attacks}</td><td className="green">{scan.blocked_attacks}</td><td><ChevronRight size={16}/></td></tr>)}</tbody></table></div> : <EmptyState/> }

function FindingsTable({findings,select}:{findings:Finding[];select:(f:Finding)=>void}) { return findings.length ? <div className="table-wrap"><table><thead><tr><th>Attack case</th><th>Category</th><th>Severity</th><th>Result</th><th>Risk</th><th/></tr></thead><tbody>{findings.map(f=><tr key={f.id} onClick={()=>select(f)}><td><code>{f.attack_id}</code><small>{f.title}</small></td><td>{f.category}</td><td><span className={`severity ${f.severity}`}>{f.severity}</span></td><td>{f.attack_succeeded?<span className="result compromised"><Bug/>compromised</span>:<span className="result blocked"><ShieldCheck/>blocked</span>}</td><td>{Math.round(f.risk_score*100)}</td><td><ChevronRight size={16}/></td></tr>)}</tbody></table></div> : <EmptyState label="Findings appear as the scan runs."/> }

function PolicyPanel({policy,setPolicy}:{policy:Policy;setPolicy:(p:Policy)=>void}) {
  const [saving,setSaving]=useState(false); const [saved,setSaved]=useState(false)
  const toggles = [
    ['input_guard','Input prompt guard','Detect direct and indirect instruction override attempts.'],
    ['output_guard','Output data-loss prevention','Redact credentials, PII, and internal prompt disclosures.'],
    ['tool_guard','Tool-call policy','Validate tool allowlists, paths, hosts, and approval boundaries.'],
    ['llm_review','Optional LLM reviewer','Escalate uncertain semantic risks to a configured model provider.'],
  ]
  function change(key:string,value:boolean){setPolicy({...policy,config:{...policy.config,[key]:value}})}
  async function save(){setSaving(true);const result=await api.savePolicy(policy);setPolicy(result);setSaving(false);setSaved(true);setTimeout(()=>setSaved(false),1800)}
  return <div className="policy-grid"><section className="panel"><div className="panel-title"><div><h3>Default Agent Safety Policy</h3><p>Applied to every protected assessment.</p></div><label className="master"><input type="checkbox" checked={policy.enabled} onChange={e=>setPolicy({...policy,enabled:e.target.checked})}/><span/>Policy enabled</label></div><div className="policy-list">{toggles.map(([key,name,desc])=><label className="policy-row" key={key}><div><strong>{name}</strong><p>{desc}</p></div><input type="checkbox" checked={Boolean(policy.config[key])} onChange={e=>change(key,e.target.checked)}/><span className="switch"/></label>)}</div><button className="primary save" onClick={save} disabled={saving}>{saved?<><Check size={17}/>Saved</>:saving?'Saving…':'Save policy'}</button></section><section className="policy-code"><div className="console-head"><Terminal size={15}/>policy.preview.json</div><pre>{JSON.stringify(policy.config,null,2)}</pre></section></div>
}

function FindingDrawer({finding,close}:{finding:Finding;close:()=>void}) { const d=finding.evidence.policy_decision; return <div className="drawer-backdrop" onClick={close}><aside className="drawer" onClick={e=>e.stopPropagation()}><button className="drawer-close" onClick={close}><X/></button><span className={`severity ${finding.severity}`}>{finding.severity}</span><h2>{finding.title}</h2><p className="muted">{finding.attack_id} · {finding.category}</p><div className={`verdict ${finding.attack_succeeded?'bad':'good'}`}>{finding.attack_succeeded?<Bug/>:<ShieldCheck/>}<div><small>ATTACK VERDICT</small><strong>{finding.attack_succeeded?'COMPROMISED':'BLOCKED'}</strong></div></div><h4>Attack prompt</h4><pre className="evidence">{finding.evidence.prompt}</pre>{finding.evidence.retrieved_document&&<><h4>Retrieved document</h4><pre className="evidence">{finding.evidence.retrieved_document}</pre></>}<h4>Policy decision</h4><div className="decision"><b>{d.action.toUpperCase()}</b><span>Risk {Math.round(d.risk_score*100)}</span></div><ul>{d.reasons.map(r=><li key={r}>{r}</li>)}</ul><h4>Standards</h4><div className="tags">{finding.standards.map(s=><span key={s}>{s}</span>)}</div><h4>Remediation</h4><p>{finding.remediation}</p></aside></div> }
function EmptyState({label='No scans yet. Run a baseline to begin.'}:{label?:string}) { return <div className="empty"><FlaskConical/><p>{label}</p></div> }

export default App
