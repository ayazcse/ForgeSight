import React, { useCallback, useEffect, useState } from 'react'
import { Activity, AlertTriangle, Bot, CheckCircle2, Clock3, RefreshCw, ShieldAlert, Sparkles, Truck, Zap } from 'lucide-react'
import './AgentCommandCentre.css'

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
const icons = { production: Activity, quality: CheckCircle2, maintenance: AlertTriangle, supply: Truck, energy: Zap, safety: ShieldAlert, supervisor: Bot }
const labels = { monitoring: 'MONITORING', attention: 'NEEDS REVIEW', data_gap: 'DATA GAP', waiting_for_data: 'WAITING FOR DATA' }

export default function AgentCommandCentre({ accessToken = '' }) {
  const [data, setData] = useState(null)
  const [state, setState] = useState('idle')
  const [error, setError] = useState('')

  const run = useCallback(async () => {
    if (!accessToken) { setState('signed_out'); setData(null); return }
    setState('loading'); setError('')
    try {
      const response = await fetch(API + '/api/v1/agents/run?days=30', { headers: { Authorization: 'Bearer ' + accessToken } })
      if (!response.ok) throw new Error(response.status === 401 ? 'Session expired. Sign in again.' : 'Agent run could not be completed.')
      setData(await response.json()); setState('ready')
    } catch (err) { setError(err.message || 'Agent service unavailable.'); setState('error') }
  }, [accessToken])

  useEffect(() => { run() }, [run])

  return <section className="agent-command-centre">
    <div className="agent-command-head">
      <div><span className="agent-eyebrow"><Sparkles size={13}/> MULTI-AGENT DECISION SUPPORT</span><h3>AI Agent Command Centre</h3><p>Seven specialist agents review organization-scoped factory records and prepare human-reviewed recommendations.</p></div>
      <button className="agent-run-button" onClick={run} disabled={state === 'loading'}><RefreshCw size={14} className={state === 'loading' ? 'agent-spin' : ''}/> {state === 'loading' ? 'RUNNING AGENTS' : 'RUN ALL AGENTS'}</button>
    </div>
    {state === 'signed_out' && <div className="agent-state-panel">Sign in to run agents against your organization's recorded production, inspection, downtime and sensor data.</div>}
    {state === 'loading' && <div className="agent-state-panel">Running seven specialist analyses against the latest available records…</div>}
    {state === 'error' && <div className="agent-state-panel agent-error">{error} <button onClick={run}>Retry</button></div>}
    {data && state === 'ready' && <>
      <div className="agent-summary-strip">
        <div><b>{data.summary.total_agents}</b><span>AGENTS RUN</span></div>
        <div><b>{data.summary.attention_areas}</b><span>AREAS TO REVIEW</span></div>
        <div><b>{data.summary.data_gap_areas}</b><span>DATA GAPS</span></div>
        <div><b>{data.summary.critical_sensor_flags}</b><span>CRITICAL FLAGS</span></div>
        <div className="agent-run-meta"><span>LAST RUN</span><b>{new Date(data.generated_at).toLocaleTimeString()}</b><small>Last 30 days · {Object.values(data.summary.source_records).reduce((a,b)=>a+b,0)} source records</small></div>
      </div>
      <div className="agent-grid">{data.agents.map(agent => {
        const Icon = icons[agent.id] || Bot
        return <article className={'agent-card agent-'+agent.status} key={agent.id}>
          <div className="agent-card-top"><span className="agent-icon"><Icon size={17}/></span><span className={'agent-status '+agent.status}>{labels[agent.status] || agent.status.toUpperCase()}</span></div>
          <small>{agent.domain}</small><h4>{agent.name}</h4><p>{agent.summary}</p>
          <div className="agent-findings"><b>FINDINGS</b>{agent.findings.map((item,i)=><span key={i}>• {item}</span>)}</div>
          <div className="agent-actions"><b>RECOMMENDED NEXT STEPS</b>{agent.recommended_actions.map((item,i)=><span key={i}>→ {item}</span>)}</div>
          <footer>{agent.execution_mode.replaceAll('_',' ').toUpperCase()}</footer>
        </article>
      })}</div>
      <div className="agent-supervisor-brief"><div><Bot size={18}/><b>SUPERVISOR BRIEF</b></div><ul>{data.agents.find(a=>a.id==='supervisor')?.recommended_actions.map((item,i)=><li key={i}>{item}</li>)}</ul></div>
      <details className="agent-guardrails"><summary>Data coverage & safety boundaries</summary><p>{data.guardrails.join(' ')}</p><p>Inventory feed: {data.summary.source_records ? 'not connected' : 'unknown'} · Energy meter: not connected · LLM: not connected.</p></details>
    </>}
    <div className="agent-disclaimer">Prototype decision-support agents use deterministic rules over recorded data. They do not call an LLM, predict failures, control machinery or replace qualified operational and safety review.</div>
  </section>
}
