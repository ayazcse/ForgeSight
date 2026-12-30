import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, Boxes, BrainCircuit,
  CheckCircle2, Clock3, Download, Factory, Gauge, Package, RefreshCw,
  ShieldCheck, Thermometer, TrendingUp, Wrench, Zap
} from 'lucide-react'
import './PlantAnalytics.css'

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
const number = value => Number(value || 0).toLocaleString()
const pct = value => value === null || value === undefined ? '—' : Number(value).toFixed(1) + '%'
const csvCell = value => '"' + String(value ?? '').replaceAll('"', '""') + '"'

function saveCsv(filename, rows) {
  const csv = rows.map(row => row.map(csvCell).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function Metric({ icon: Icon, label, value, note, tone = 'teal' }) {
  return <article className="pa-metric">
    <div className={'pa-metric-icon ' + tone}><Icon size={17}/></div>
    <div className="pa-metric-copy"><small>{label}</small><strong>{value}</strong><span>{note}</span></div>
  </article>
}

function ProductionChart({ daily = [] }) {
  const max = Math.max(1, ...daily.map(item => item.total_units || 0))
  const totalPoints = daily.map((item, index) => {
    const x = daily.length < 2 ? 340 : 28 + index * 624 / (daily.length - 1)
    const y = 174 - (item.total_units || 0) / max * 132
    return x + ',' + y
  }).join(' ')
  const goodPoints = daily.map((item, index) => {
    const x = daily.length < 2 ? 340 : 28 + index * 624 / (daily.length - 1)
    const y = 174 - (item.good_units || 0) / max * 132
    return x + ',' + y
  }).join(' ')
  if (!daily.length || daily.every(item => !item.total_units)) {
    return <div className="pa-empty-chart"><Activity size={22}/><b>No recorded production in this period</b><span>Record output against a shift to populate this trend.</span></div>
  }
  return <div className="pa-chart-wrap">
    <svg viewBox="0 0 680 205" role="img" aria-label="Recorded daily good and rejected production units">
      {[42,86,130,174].map(y => <line key={y} x1="20" x2="660" y1={y} y2={y} stroke="#213d51" strokeDasharray="4 6"/>)}
      <polyline points={totalPoints} fill="none" stroke="#7c98b2" strokeWidth="2" strokeDasharray="5 5" strokeLinecap="round"/>
      <polyline points={goodPoints} fill="none" stroke="#35d6ac" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
      {daily.map((item, index) => {
        const x = daily.length < 2 ? 340 : 28 + index * 624 / (daily.length - 1)
        const y = 174 - (item.good_units || 0) / max * 132
        return <circle key={item.date} cx={x} cy={y} r="3.5" fill="#35d6ac"/>
      })}
      <text x="22" y="198" fill="#7790a6" fontSize="9">{daily[0]?.date || ''}</text>
      <text x="658" y="198" textAnchor="end" fill="#7790a6" fontSize="9">{daily[daily.length - 1]?.date || ''}</text>
    </svg>
    <div className="pa-chart-legend"><span><i className="good"/> Good units recorded</span><span><i className="total"/> Total units recorded</span></div>
  </div>
}


function SensorTrendChart({ trends = [] }) {
  const groups = [...new Set(trends.map(item => item.machine_id + '|' + item.metric_name))]
  const [selection, setSelection] = useState('')
  const active = groups.includes(selection) ? selection : (groups[0] || '')
  const rows = trends.filter(item => item.machine_id + '|' + item.metric_name === active)
  const values = rows.map(item => Number(item.average || 0))
  const low = values.length ? Math.min(...values) : 0
  const high = values.length ? Math.max(...values) : 1
  const range = Math.max(1, high - low)
  const points = rows.map((item, index) => {
    const x = rows.length < 2 ? 340 : 28 + index * 624 / (rows.length - 1)
    const y = 158 - ((Number(item.average || 0) - low) / range) * 116
    return x + ',' + y
  }).join(' ')
  return <div className="pa-sensor-trend">
    <div className="pa-sensor-trend-head">
      <div><small>GATEWAY TIME SERIES</small><b>Daily sensor average</b></div>
      <select value={active} onChange={event => setSelection(event.target.value)} disabled={!groups.length}>
        {groups.map(group => { const [machine, metric] = group.split('|'); return <option key={group} value={group}>{machine} · {metric.replaceAll('_', ' ')}</option> })}
      </select>
    </div>
    {rows.length ? <>
      <svg viewBox="0 0 680 190" role="img" aria-label="Daily averages from recorded gateway sensor telemetry">
        {[42,80,118,158].map(y => <line key={y} x1="20" x2="660" y1={y} y2={y} stroke="#213d51" strokeDasharray="4 6"/>)}
        <polyline points={points} fill="none" stroke="#55d9c4" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
        {rows.map((item,index) => { const x=rows.length<2?340:28+index*624/(rows.length-1);const y=158-((Number(item.average||0)-low)/range)*116;return <circle key={item.date} cx={x} cy={y} r="4" fill="#0a1c2b" stroke="#55d9c4" strokeWidth="2"/> })}
        <text x="22" y="181" fill="#7790a6" fontSize="9">{rows[0]?.date || ''}</text>
        <text x="658" y="181" textAnchor="end" fill="#7790a6" fontSize="9">{rows[rows.length-1]?.date || ''}</text>
      </svg>
      <div className="pa-chart-legend"><span><i className="good"/> Daily average · {rows[0]?.metric_name.replaceAll('_',' ')}</span><span>{number(rows.reduce((sum,item)=>sum+item.samples,0))} readings in trend</span></div>
    </> : <div className="pa-inline-empty">No gateway time-series data for the selected period.</div>}
  </div>
}

function RankedBars({ items = [], labelKey, valueKey = 'minutes', suffix = 'min' }) {
  if (!items.length) return <div className="pa-inline-empty">No recorded events in this period.</div>
  const max = Math.max(1, ...items.map(item => Number(item[valueKey] || 0)))
  return <div className="pa-ranked-bars">{items.slice(0, 6).map((item, index) => <div className="pa-ranked-row" key={item[labelKey] || index}>
    <div><span>{item[labelKey]}</span><b>{Number(item[valueKey] || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })} {suffix}</b></div>
    <i><em style={{ width: Math.max(2, Number(item[valueKey] || 0) / max * 100) + '%' }}/></i>
  </div>)}</div>
}

function InsightCard({ icon: Icon, title, detail, tone = 'teal' }) {
  return <article className="pa-insight-card">
    <span className={'pa-insight-icon ' + tone}><Icon size={15}/></span>
    <div><b>{title}</b><p>{detail}</p></div>
  </article>
}

const vehiclePlans = [
  { sku: 'FS-AV-101', name: 'Astra City Hatchback', parts: [
    ['body', 'Welded body-in-white shell'], ['drive', '1.2L petrol powertrain'], ['finish', 'Paint & exterior finish kit'],
    ['glass', 'Glazing and cabin kit'], ['wheel', 'Wheel and brake assembly'], ['safety', 'Restraint and safety kit']
  ]},
  { sku: 'FS-AV-220', name: 'Eon Electric Sedan', parts: [
    ['body', 'BIW underbody and closures'], ['drive', '60 kWh battery pack'], ['finish', 'Paint and exterior finish kit'],
    ['glass', 'Glazing and cabin kit'], ['wheel', 'Wheel and brake assembly'], ['safety', 'Thermal and HV safety kit']
  ]},
  { sku: 'FS-AV-330', name: 'Terra Urban SUV', parts: [
    ['body', 'Reinforced body-in-white shell'], ['drive', 'Turbo petrol powertrain'], ['finish', 'Paint and exterior finish kit'],
    ['glass', 'Panoramic glass and cabin kit'], ['wheel', 'Wheel and brake assembly'], ['safety', 'ADAS and restraint kit']
  ]},
  { sku: 'FS-AV-440', name: 'Volt X Electric Crossover', parts: [
    ['body', 'EV skateboard chassis'], ['drive', '78 kWh battery and dual e-drive set'], ['finish', 'Paint and exterior finish kit'],
    ['glass', 'Glazing and cabin kit'], ['wheel', 'Wheel and brake assembly'], ['safety', 'Thermal and HV safety kit']
  ]}
]

function MaterialsPlanner() {
  const [sku, setSku] = useState(vehiclePlans[0].sku)
  const [demand, setDemand] = useState(120)
  const [buffer, setBuffer] = useState(5)
  const [stock, setStock] = useState({})
  const vehicle = vehiclePlans.find(item => item.sku === sku) || vehiclePlans[0]
  const rows = vehicle.parts.map(([id, name]) => {
    const required = Math.ceil(Math.max(0, Number(demand) || 0) * (1 + Math.max(0, Number(buffer) || 0) / 100))
    const available = Math.max(0, Number(stock[id]) || 0)
    return { id, name, required, available, shortage: Math.max(0, required - available), surplus: Math.max(0, available - required) }
  })
  const shortages = rows.filter(item => item.shortage > 0).length
  const exportPlan = () => saveCsv('forgesight-material-plan.csv', [
    ['SKU', vehicle.sku], ['Vehicle', vehicle.name], ['Planned vehicles', demand], ['Buffer %', buffer], [],
    ['Component', 'Required kits', 'On hand (entered)', 'Shortage', 'Surplus'],
    ...rows.map(item => [item.name, item.required, item.available, item.shortage, item.surplus])
  ])
  return <div className="pa-materials">
    <div className="pa-material-controls">
      <label>Vehicle model<select value={sku} onChange={event => setSku(event.target.value)}>{vehiclePlans.map(item => <option key={item.sku} value={item.sku}>{item.sku} · {item.name}</option>)}</select></label>
      <label>Planned vehicles<input type="number" min="1" max="100000" value={demand} onChange={event => setDemand(event.target.value)}/></label>
      <label>Safety buffer %<input type="number" min="0" max="100" value={buffer} onChange={event => setBuffer(event.target.value)}/></label>
    </div>
    <div className="pa-material-summary"><div><small>PLANNED BUILD</small><b>{number(demand)} vehicles</b></div><div><small>SHORTAGE LINES</small><b className={shortages ? 'warning-text' : ''}>{shortages} / {rows.length}</b></div><button onClick={exportPlan}><Download size={14}/> EXPORT MATERIAL PLAN</button></div>
    <div className="pa-table-wrap"><table className="pa-table">
      <thead><tr><th>Component / kit</th><th>Required incl. buffer</th><th>On-hand stock</th><th>Shortage</th><th>Coverage</th></tr></thead>
      <tbody>{rows.map(item => <tr key={item.id}>
        <td><b>{item.name}</b><small>Illustrative one-kit-per-vehicle assumption</small></td>
        <td>{number(item.required)}</td>
        <td><input aria-label={'On-hand stock for ' + item.name} type="number" min="0" value={stock[item.id] ?? ''} placeholder="Enter stock" onChange={event => setStock(previous => ({ ...previous, [item.id]: event.target.value }))}/></td>
        <td className={item.shortage ? 'warning-text' : 'good-text'}>{number(item.shortage)}</td>
        <td><span className={'pa-coverage '+(item.shortage ? 'short' : 'covered')}>{item.shortage ? 'SHORT' : 'COVERED'}</span></td>
      </tr>)}</tbody>
    </table></div>
    <p className="pa-note">Planning sandbox only. BOM quantities are illustrative kits per vehicle; stock values are manually entered in this browser and are not connected to a warehouse, ERP or supplier feed.</p>
  </div>
}

function buildAnswer(question, data) {
  if (!data) return 'Sign in and load organization records before asking about plant performance.'
  const q = question.toLowerCase()
  const p = data.production
  const quality = data.quality
  const reliability = data.reliability
  const topMachine = reliability.by_machine?.[0]
  const topReason = reliability.by_reason?.[0]
  const flagged = reliability.sensors?.filter(sensor => sensor.status !== 'normal') || []
  const hasData = data.sources.production_events + data.sources.downtime_events + data.sources.inspection_records + data.sources.telemetry_samples > 0
  if (!hasData) return 'There are no production, inspection, downtime or gateway sensor records in this time window. Start a shift and record output, add inspection reviews, or connect a gateway. I will not infer plant performance from the 3D simulation.'
  if (q.includes('oee') || q.includes('overall equipment')) {
    return data.oee?.available
      ? 'Indicative OEE is ' + pct(data.oee.oee_pct) + ' (availability ' + pct(data.oee.availability_pct) + ', performance ' + pct(data.oee.performance_pct) + ', quality ' + pct(data.oee.quality_pct) + '). It uses ' + data.oee.ideal_cycle_seconds + ' ideal seconds per vehicle and ' + number(data.oee.shift_count) + ' shift record(s). Validate planned breaks, downtime capture and unit definitions before treating it as an operational KPI.'
      : (data.oee?.missing_reason || 'Enter ideal cycle time and record shift output and downtime before calculating indicative OEE.')
  }
  if (q.includes('pareto') || q.includes('rejection reason') || q.includes('reject reason')) {
    const top = quality.reject_reason_pareto?.[0]
    return top ? 'Most frequent human rejection note is "' + top.reason + '" with ' + top.count + ' reviewed rejection(s). The grouped notes are free text, not standardized defect codes.' : 'No human-reviewed rejection notes are available in this period.'
  }
  if (q.includes('downtime') || q.includes('stop') || q.includes('breakdown') || q.includes('machine')) {
    return topMachine
      ? 'Highest recorded downtime is on ' + topMachine.machine_id + ': ' + topMachine.minutes.toFixed(1) + ' minutes across ' + topMachine.event_count + ' event(s). The most common recorded reason is ' + (topReason?.reason || 'not available') + '. Check the event log and resolution notes before assigning a root cause.'
      : 'No downtime events were recorded in this period. This does not prove zero machine stoppage unless all stops are consistently logged.'
  }
  if (q.includes('quality') || q.includes('defect') || q.includes('reject') || q.includes('yield') || q.includes('inspection')) {
    return 'There are ' + quality.inspection_count + ' inspection records. Human reviewers completed ' + quality.human_reviewed_count + ' decisions (' + quality.human_pass_count + ' PASS, ' + quality.human_reject_count + ' REJECT); ' + quality.pending_human_review_count + ' records remain pending. Human-reviewed pass rate: ' + (quality.human_review_pass_rate_pct === null ? 'not calculable yet' : quality.human_review_pass_rate_pct.toFixed(1) + '%') + '. Automated PASS/REJECT candidates are kept separate from human decisions.'
  }
  if (q.includes('sensor') || q.includes('temperature') || q.includes('vibration') || q.includes('load') || q.includes('health')) {
    return flagged.length
      ? flagged.length + ' latest sensor group(s) cross the configured rule thresholds: ' + flagged.map(item => item.machine_id + ' ' + item.metric_name.replaceAll('_', ' ') + ' ' + item.last_value + ' ' + item.unit + ' (' + item.status + ')').join('; ') + '. These are screening indicators, not certified alarms or failure predictions.'
      : 'No latest sensor group crossed the configured screening thresholds. Telemetry samples received in this period: ' + number(data.sources.telemetry_samples) + '. This is not a guarantee of asset health.'
  }
  if (q.includes('material') || q.includes('inventory') || q.includes('stock') || q.includes('bom') || q.includes('supply')) {
    return 'Use the Materials Planner tab to select a vehicle, enter planned volume and current stock, then export a shortage plan. Its BOM is illustrative and is not sourced from OEM engineering or a live ERP inventory balance.'
  }
  return 'In the selected window, ' + number(p.total_recorded_units) + ' units were recorded (' + number(p.good_units) + ' good and ' + number(p.rejected_units) + ' rejected). Shift target attainment is ' + pct(p.target_attainment_pct) + '. There are ' + number(quality.inspection_count) + ' inspection records and ' + number(reliability.downtime_minutes) + ' recorded downtime minutes. Ask about production, quality, downtime, sensors or materials for a focused breakdown.'
}

export default function PlantAnalytics({ accessToken = '' }) {
  const [days, setDays] = useState(30)
  const [idealCycleDraft, setIdealCycleDraft] = useState('')
  const [idealCycleSeconds, setIdealCycleSeconds] = useState(null)
  const [data, setData] = useState(null)
  const [state, setState] = useState('idle')
  const [error, setError] = useState('')
  const [tab, setTab] = useState('overview')
  const [question, setQuestion] = useState('Which station has the most downtime?')
  const [askedQuestion, setAskedQuestion] = useState('Which station has the most downtime?')
  const refresh = useCallback(async () => {
    if (!accessToken) { setData(null); setState('locked'); return }
    setState('loading')
    try {
      const params = new URLSearchParams({ days: String(days) })
      if (Number(idealCycleSeconds) > 0) params.set('ideal_cycle_seconds', String(idealCycleSeconds))
      const response = await fetch(API + '/api/v1/analytics/overview?' + params.toString(), {
        headers: { Authorization: 'Bearer ' + accessToken }
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.detail || 'Analytics data could not be loaded.')
      setData(payload); setError(''); setState('ready')
    } catch (exception) {
      setError(exception.message || 'Analytics data could not be loaded.')
      setState('error')
    }
  }, [accessToken, days, idealCycleSeconds])
  useEffect(() => {
    refresh()
    if (!accessToken) return undefined
    const timer = window.setInterval(refresh, 60000)
    return () => window.clearInterval(timer)
  }, [refresh, accessToken])

  const insights = useMemo(() => {
    if (!data) return []
    const items = []
    const topMachine = data.reliability.by_machine?.[0]
    const quality = data.quality
    const flagged = data.reliability.sensors?.filter(sensor => sensor.status !== 'normal') || []
    if (topMachine) items.push({ icon: Wrench, title: 'Downtime concentration', detail: topMachine.machine_id + ' has ' + topMachine.minutes.toFixed(1) + ' recorded downtime minutes. Review its event reasons and maintenance history.', tone: 'amber' })
    if (quality.pending_human_review_count) items.push({ icon: ShieldCheck, title: 'Inspection review queue', detail: number(quality.pending_human_review_count) + ' inspection records are awaiting a human PASS / REJECT decision.', tone: 'blue' })
    if (flagged.length) items.push({ icon: AlertTriangle, title: 'Sensor thresholds crossed', detail: flagged.length + ' latest sensor group(s) are above the configured screening threshold. Validate readings at source.', tone: 'red' })
    if (data.production.target_attainment_pct !== null && data.production.target_attainment_pct < 90) items.push({ icon: TrendingUp, title: 'Target attainment below 90%', detail: 'Recorded good units are at ' + pct(data.production.target_attainment_pct) + ' of the aggregate shift target.', tone: 'amber' })
    if (!items.length) items.push({ icon: CheckCircle2, title: 'No rule-based exceptions found', detail: 'No configured threshold or review-queue condition was triggered by the available records.', tone: 'teal' })
    return items
  }, [data])

  const exportData = () => {
    if (!data) return
    const rows = [
      ['date', 'good_units', 'rejected_units', 'total_units'],
      ...data.production.daily.map(item => [item.date, item.good_units, item.rejected_units, item.total_units]),
      [],
      ['quality_station', 'inspections', 'human_pass', 'human_reject', 'pass_candidates', 'reject_candidates', 'pending_review'],
      ...data.quality.by_station.map(item => [item.station_id, item.inspection_count, item.human_pass, item.human_reject, item.pass_candidates, item.reject_candidates, item.pending_review]),
      [],
      ['human_rejection_note', 'count', 'cumulative_pct'],
      ...(data.quality.reject_reason_pareto || []).map(item => [item.reason, item.count, item.cumulative_pct]),
      [],
      ['oee_method', data.oee?.method || ''],
      ['ideal_cycle_seconds', data.oee?.ideal_cycle_seconds ?? ''],
      ['availability_pct', data.oee?.availability_pct ?? ''],
      ['performance_pct', data.oee?.performance_pct ?? ''],
      ['quality_pct', data.oee?.quality_pct ?? ''],
      ['oee_pct', data.oee?.oee_pct ?? ''],
      [],
      ['machine', 'metric', 'samples', 'minimum', 'average', 'maximum', 'latest', 'unit', 'status'],
      ...data.reliability.sensors.map(item => [item.machine_id, item.metric_name, item.samples, item.minimum, item.average, item.maximum, item.last_value, item.unit, item.status]),
      [],
      ['sensor_date', 'machine', 'metric', 'samples', 'daily_average', 'daily_minimum', 'daily_maximum'],
      ...(data.reliability.daily_sensor_trends || []).map(item => [item.date, item.machine_id, item.metric_name, item.samples, item.average, item.minimum, item.maximum]),
      [],
      ['machine', 'downtime_events', 'downtime_minutes'],
      ...data.reliability.by_machine.map(item => [item.machine_id, item.event_count, item.minutes])
    ]
    saveCsv('forgesight-plant-analytics-' + days + 'd.csv', rows)
  }

  const answer = useMemo(() => buildAnswer(askedQuestion, data), [askedQuestion, data])
  const sources = data?.sources
  const hasRecordedData = sources && (sources.production_events + sources.downtime_events + sources.inspection_records + sources.telemetry_samples) > 0

  return <section className="plant-analytics" id="analytics">
    <header className="pa-header">
      <div><span className="pa-kicker"><Activity size={13}/> INDUSTRIAL DATA INTELLIGENCE</span><h2>Plant Analytics & Decision Workspace</h2><p>Recorded production, quality reviews, downtime and gateway telemetry—kept separate from simulated factory KPIs.</p></div>
      <div className="pa-header-actions">
        <select aria-label="Analytics date range" value={days} onChange={event => setDays(Number(event.target.value))}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select>
        <button onClick={refresh} disabled={state === 'loading'}><RefreshCw size={14}/> REFRESH</button>
        <button className="primary" onClick={exportData} disabled={!data}><Download size={14}/> EXPORT CSV</button>
      </div>
    </header>

    {!accessToken ? <div className="pa-auth-gate"><ShieldCheck size={24}/><b>Sign in to view organization analytics</b><span>Analytics are scoped to the authenticated organization's saved shift, inspection, downtime and gateway records.</span></div> :
      <>
        <div className="pa-status-row"><span className={'pa-status '+(state === 'ready' ? 'ready' : state === 'error' ? 'error' : '')}><i/>{state === 'loading' ? 'LOADING RECORDS' : state === 'error' ? 'SOURCE ERROR' : 'ORGANIZATION DATA'}</span><span>{sources ? number(sources.production_events) + ' production events · ' + number(sources.inspection_records) + ' inspections · ' + number(sources.telemetry_samples) + ' sensor samples' : 'Awaiting data summary'}</span><span>{data?.generated_at ? 'Updated ' + new Date(data.generated_at).toLocaleTimeString() : ''}</span></div>
        {error && <div className="pa-error"><AlertTriangle size={14}/>{error}</div>}
        {data && !hasRecordedData && <div className="pa-empty-source"><Activity size={20}/><div><b>No recorded plant data in the selected window</b><span>Start a shift and record production, complete inspection reviews, log downtime or connect a gateway. The digital-twin simulation is intentionally excluded from these figures.</span></div></div>}

        <nav className="pa-tabs" aria-label="Analytics sections">
          {[['overview','Overview'],['quality','Quality'],['reliability','Reliability'],['materials','Materials planner'],['copilot','Insight assistant']].map(([id, label]) => <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{id === 'overview' ? <Gauge size={14}/> : id === 'quality' ? <ShieldCheck size={14}/> : id === 'reliability' ? <Wrench size={14}/> : id === 'materials' ? <Boxes size={14}/> : <BrainCircuit size={14}/>} {label}</button>)}
        </nav>

        {data && tab === 'overview' && <div className="pa-content">
          <div className="pa-metric-grid">
            <Metric icon={Factory} label="RECORDED OUTPUT" value={number(data.production.total_recorded_units)} note={number(data.production.good_units) + ' good units'} tone="teal"/>
            <Metric icon={ArrowDownRight} label="RECORDED REJECTS" value={number(data.production.rejected_units)} note="Operator-entered production events" tone="amber"/>
            <Metric icon={TrendingUp} label="SHIFT TARGET ATTAINMENT" value={pct(data.production.target_attainment_pct)} note={number(data.production.target_units) + ' aggregate target units'} tone="blue"/>
            <Metric icon={Clock3} label="LOGGED DOWNTIME" value={number(data.reliability.downtime_minutes.toFixed(1)) + ' min'} note={number(data.reliability.downtime_event_count) + ' downtime events'} tone="red"/>
          </div>

          <article className="pa-panel pa-oee-panel">
            <div className="pa-panel-head"><div><small>OVERALL EQUIPMENT EFFECTIVENESS</small><h3>Indicative OEE calculator</h3></div><span>RECORDED SHIFT DATA</span></div>
            <div className="pa-oee-config">
              <label>Ideal cycle time · seconds per vehicle<input type="number" min="0.01" max="86400" step="0.1" value={idealCycleDraft} onChange={event => setIdealCycleDraft(event.target.value)} placeholder="Enter validated ideal cycle time"/></label>
              <button onClick={() => setIdealCycleSeconds(Number(idealCycleDraft) > 0 ? Number(idealCycleDraft) : null)}>CALCULATE OEE</button>
            </div>
            {data.oee?.available ? <div className="pa-oee-results">
              <div className="pa-oee-total"><small>INDICATIVE OEE</small><strong>{pct(data.oee.oee_pct)}</strong><span>{number(data.oee.shift_count)} shifts · {number(data.oee.good_units + data.oee.rejected_units)} recorded units</span></div>
              <div><small>AVAILABILITY</small><b>{pct(data.oee.availability_pct)}</b></div>
              <div><small>PERFORMANCE</small><b>{pct(data.oee.performance_pct)}</b></div>
              <div><small>QUALITY</small><b>{pct(data.oee.quality_pct)}</b></div>
            </div> : <div className="pa-oee-missing">{data.oee?.missing_reason || 'Enter ideal cycle time and record shifts, output and downtime to calculate indicative OEE.'}</div>}
            {data.oee?.performance_over_100_warning && <div className="pa-oee-warning"><AlertTriangle size={13}/> Performance exceeds 100%; validate the supplied ideal cycle time, unit definitions and completeness of recorded counts.</div>}
            <p className="pa-panel-note">Method: shift elapsed time minus recorded planned breaks and the union of logged downtime intervals; performance uses your supplied ideal cycle; quality uses operator-entered good/reject counts. Indicative only—overlapping breaks, missing stop records and incomplete production logs can distort OEE.</p>
          </article>
          <div className="pa-main-grid">
            <article className="pa-panel pa-wide"><div className="pa-panel-head"><div><small>PRODUCTION TREND</small><h3>Daily recorded output</h3></div><span>GOOD + REJECTED UNITS</span></div><ProductionChart daily={data.production.daily}/></article>
            <article className="pa-panel"><div className="pa-panel-head"><div><small>OPERATIONAL EXCEPTIONS</small><h3>Generated insights</h3></div><span>RULE-BASED</span></div><div className="pa-insight-list">{insights.map((item,index) => <InsightCard key={index} {...item}/>)}</div></article>
          </div>
          <div className="pa-lower-grid">
            <article className="pa-panel"><div className="pa-panel-head"><div><small>SHIFT EXECUTION</small><h3>Production record quality</h3></div><span>{number(data.production.shift_count)} SHIFTS</span></div><div className="pa-mini-stats"><div><small>GOOD UNITS</small><b>{number(data.production.good_units)}</b></div><div><small>REJECTED UNITS</small><b>{number(data.production.rejected_units)}</b></div><div><small>ACTIVE SHIFTS</small><b>{number(data.production.active_shift_count)}</b></div></div><p className="pa-panel-note">Target attainment compares recorded good units with the sum of shift targets in this date window. It is not an OEE calculation.</p></article>
            <article className="pa-panel"><div className="pa-panel-head"><div><small>RELIABILITY</small><h3>Downtime by station</h3></div><span>RECORDED EVENTS</span></div><RankedBars items={data.reliability.by_machine} labelKey="machine_id"/></article>
          </div>
        </div>}

        {data && tab === 'quality' && <div className="pa-content">
          <div className="pa-metric-grid">
            <Metric icon={ShieldCheck} label="INSPECTION RECORDS" value={number(data.quality.inspection_count)} note="Saved inspection records" tone="blue"/>
            <Metric icon={CheckCircle2} label="HUMAN PASS" value={number(data.quality.human_pass_count)} note="Reviewed by an operator" tone="teal"/>
            <Metric icon={AlertTriangle} label="HUMAN REJECT" value={number(data.quality.human_reject_count)} note="Reviewed by an operator" tone="red"/>
            <Metric icon={Clock3} label="PENDING REVIEW" value={number(data.quality.pending_human_review_count)} note="Candidate decisions are not final" tone="amber"/>
          </div>
          <div className="pa-main-grid">
            <article className="pa-panel"><div className="pa-panel-head"><div><small>HUMAN REVIEW</small><h3>Reviewed pass rate</h3></div><span>ONLY HUMAN DECISIONS</span></div><div className="pa-quality-rate"><strong>{pct(data.quality.human_review_pass_rate_pct)}</strong><span>{number(data.quality.human_reviewed_count)} reviewed records</span></div><div className="pa-quality-split"><i style={{width: data.quality.human_reviewed_count ? data.quality.human_pass_count / data.quality.human_reviewed_count * 100 + '%' : '0%'}}/><i style={{width: data.quality.human_reviewed_count ? data.quality.human_reject_count / data.quality.human_reviewed_count * 100 + '%' : '0%'}}/></div><div className="pa-chart-legend"><span><i className="good"/> Human PASS</span><span><i className="reject"/> Human REJECT</span></div><p className="pa-panel-note">Automated model candidates are intentionally excluded from this reviewed pass rate.</p></article>
            <article className="pa-panel"><div className="pa-panel-head"><div><small>MODEL / RULE OUTPUT</small><h3>Unreviewed candidates</h3></div><span>NOT FINAL QUALITY DECISIONS</span></div><div className="pa-mini-stats"><div><small>PASS CANDIDATES</small><b>{number(data.quality.pass_candidate_count)}</b></div><div><small>REJECT CANDIDATES</small><b>{number(data.quality.reject_candidate_count)}</b></div><div><small>REVIEW FLAGS</small><b>{number(data.quality.review_candidate_count)}</b></div></div><p className="pa-panel-note">An automated candidate must not be treated as an accepted or rejected vehicle until an authorized human review is recorded.</p></article>
          </div>
          <div className="pa-main-grid"><article className="pa-panel"><div className="pa-panel-head"><div><small>STATION ANALYSIS</small><h3>Inspection distribution by station</h3></div><span>{number(data.quality.inspection_count)} RECORDS</span></div>{data.quality.by_station.length ? <div className="pa-station-table">{data.quality.by_station.map(item => <div key={item.station_id}><b>{item.station_id}</b><span>{number(item.inspection_count)} total</span><span className="good-text">{number(item.human_pass)} PASS</span><span className="warning-text">{number(item.human_reject)} REJECT</span><span>{number(item.pending_review)} pending</span></div>)}</div> : <div className="pa-inline-empty">No inspection records in this period.</div>}</article>
          <article className="pa-panel"><div className="pa-panel-head"><div><small>QUALITY PARETO</small><h3>Human rejection reasons</h3></div><span>REVIEW NOTES · FREQUENCY</span></div>
            <RankedBars items={data.quality.reject_reason_pareto} labelKey="reason" valueKey="count" suffix="records"/>
            <p className="pa-panel-note">Grouped from operator free-text rejection notes, not a standardized OEM defect-code taxonomy. Standard defect codes will improve comparability.</p>
            {data.quality.reject_reason_pareto?.length > 0 && <div className="pa-pareto-cumulative">Cumulative share of reviewed rejects: {pct(data.quality.reject_reason_pareto[data.quality.reject_reason_pareto.length - 1].cumulative_pct)}</div>}
          </article>
</div>
        </div>}

        {data && tab === 'reliability' && <div className="pa-content">
          <div className="pa-metric-grid">
            <Metric icon={Clock3} label="DOWNTIME MINUTES" value={number(data.reliability.downtime_minutes.toFixed(1))} note="Clipped to selected window" tone="amber"/>
            <Metric icon={Wrench} label="DOWNTIME EVENTS" value={number(data.reliability.downtime_event_count)} note={number(data.reliability.active_downtime_count) + ' still open'} tone="red"/>
            <Metric icon={Activity} label="GATEWAY SAMPLES" value={number(data.sources.telemetry_samples)} note="Authenticated gateway records" tone="teal"/>
            <Metric icon={AlertTriangle} label="THRESHOLD FLAGS" value={number(data.reliability.sensors.filter(item => item.status !== 'normal').length)} note="Latest reading per sensor group" tone="blue"/>
          </div>
          <div className="pa-main-grid">
            <article className="pa-panel"><div className="pa-panel-head"><div><small>ASSET RELIABILITY</small><h3>Downtime by machine</h3></div><span>MINUTES</span></div><RankedBars items={data.reliability.by_machine} labelKey="machine_id"/></article>
            <article className="pa-panel"><div className="pa-panel-head"><div><small>FAILURE REASONS</small><h3>Recorded reasons</h3></div><span>OPERATOR NOTES</span></div><RankedBars items={data.reliability.by_reason} labelKey="reason"/></article>
          </div>
          <article className="pa-panel"><div className="pa-panel-head"><div><small>MAINTENANCE TRENDS</small><h3>Sensor behaviour over time</h3></div><span>GATEWAY RECORDS ONLY</span></div><SensorTrendChart trends={data.reliability.daily_sensor_trends || []}/></article>
          <article className="pa-panel"><div className="pa-panel-head"><div><small>SENSOR INTELLIGENCE</small><h3>Latest gateway readings</h3></div><span>MIN / AVG / MAX IN WINDOW</span></div>
            {data.reliability.sensors.length ? <div className="pa-sensor-grid">{data.reliability.sensors.map(item => <article className="pa-sensor-card" key={item.machine_id + item.metric_name}><div><b>{item.machine_id}</b><span className={'pa-coverage '+(item.status === 'normal' ? 'covered' : 'short')}>{item.status.toUpperCase()}</span></div><small>{item.metric_name.replaceAll('_',' ').toUpperCase()}</small><strong>{item.last_value} <em>{item.unit}</em></strong><div className="pa-sensor-range"><span>MIN {item.minimum}</span><span>AVG {item.average}</span><span>MAX {item.maximum}</span></div><small>{number(item.samples)} samples · {item.occurred_at ? new Date(item.occurred_at).toLocaleString() : ''}</small></article>)}</div> : <div className="pa-inline-empty">No authenticated gateway telemetry in this period. Demo values are not substituted.</div>}
          </article>
          <p className="pa-note">Sensor status uses configurable screening thresholds and is not a certified safety alarm, trained predictive-maintenance model or maintenance instruction.</p>
        </div>}

        {data && tab === 'materials' && <div className="pa-content"><MaterialsPlanner/></div>}
        {data && tab === 'copilot' && <div className="pa-content">
          <article className="pa-copilot">
            <div className="pa-copilot-title"><span><BrainCircuit size={20}/></span><div><small>PLANT DECISION SUPPORT</small><h3>Ask your operations data</h3><p>Answers are generated from the selected period's recorded metrics using transparent rules.</p></div></div>
            <div className="pa-question-chips">{['Which station has the most downtime?','How is quality performing?','Are any sensors above threshold?','Summarize production output','How do I plan material shortages?'].map(item => <button key={item} onClick={() => { setQuestion(item); setAskedQuestion(item) }}>{item}</button>)}</div>
            <form onSubmit={event => { event.preventDefault(); setAskedQuestion(question.trim() || 'Summarize production output') }}><input value={question} onChange={event => setQuestion(event.target.value)} aria-label="Ask a plant analytics question" placeholder="Ask about production, quality, downtime or sensors..."/><button type="submit"><Zap size={14}/> ANALYZE</button></form>
            <div className="pa-answer"><span>FORGESIGHT INSIGHT</span><p>{answer}</p><small>Rule-based analytics · Not an LLM-generated or causal root-cause conclusion.</small></div>
          </article>
        </div>}
        {state === 'loading' && !data && <div className="pa-loading"><RefreshCw size={17}/> Loading organization analytics…</div>}
        {state === 'error' && !data && <div className="pa-inline-empty">Analytics could not load. Check the API deployment and your sign-in session.</div>}
      </>
    }
    <footer className="pa-footer"><span>DATA BOUNDARY: DATABASE RECORDS ≠ 3D SIMULATION METRICS</span><span>Window: {days} days · Auto-refresh: 60 sec</span></footer>
  </section>
}
