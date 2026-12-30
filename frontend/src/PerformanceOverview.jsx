import React, { useMemo } from 'react'
import { Activity, Gauge, PackageCheck, TrendingUp } from 'lucide-react'
import './PerformanceOverview.css'

const profile = [18, 24, 22, 31, 28, 36, 34, 42, 39, 46, 43, 51]

export default function PerformanceOverview({ running, speed, fault, defective }) {
  const throughput = running ? Math.round(42 * speed) : 0
  const yieldRate = defective ? 97.8 : 99.1
  const availability = running ? (fault ? 84.6 : 96.8) : 0
  const output = useMemo(() => profile.map((value, index) => Math.max(0, Math.round(value * speed * (running ? 1 : 0)))), [speed, running])
  const points = output.map((value, index) => `${18 + index * 28},${104 - value * 1.55}`).join(' ')
  const area = `18,108 ${points} 326,108`
  const bars = [
    { id: 'RB-02', label: 'ROBOTIC CELL', value: 58, tone: 'teal' },
    { id: 'CV-03', label: 'VISION QC', value: 91, tone: fault ? 'red' : 'amber' },
    { id: 'ST-01', label: 'STAMPING', value: 72, tone: 'blue' },
    { id: 'QG-04', label: 'PACK-OUT', value: 12, tone: 'muted' },
  ]
  return <section className="performance-overview" aria-label="Operations analytics overview">
    <div className="performance-heading">
      <div><span>OPERATIONS ANALYTICS</span><h3>Production performance</h3><p>Live indicators from the interactive factory simulation.</p></div>
      <div className="performance-source"><i/> SIMULATION DATA</div>
    </div>
    <div className="performance-metrics">
      <article><div className="performance-metric-icon teal"><Activity size={16}/></div><div><small>THROUGHPUT</small><strong>{throughput}<em>pcs/min</em></strong><span>{running ? 'Line running' : 'Line paused'}</span></div><b className="metric-trend"><TrendingUp size={13}/> {speed.toFixed(1)}×</b></article>
      <article><div className="performance-metric-icon green"><PackageCheck size={16}/></div><div><small>FIRST-PASS YIELD</small><strong>{yieldRate.toFixed(1)}<em>%</em></strong><span>{defective ? 'Defect scenario enabled' : 'Nominal scenario'}</span></div><b className="metric-trend">{defective ? 'REVIEW' : 'NOMINAL'}</b></article>
      <article><div className="performance-metric-icon blue"><Gauge size={16}/></div><div><small>AVAILABILITY</small><strong>{availability.toFixed(1)}<em>%</em></strong><span>{fault ? 'Simulated fault active' : 'No active simulated fault'}</span></div><b className={'metric-trend '+(fault?'trend-warning':'')}>{fault ? 'ATTENTION' : 'STABLE'}</b></article>
    </div>
    <div className="performance-charts">
      <article className="performance-chart output-chart">
        <div className="performance-chart-head"><div><small>OUTPUT PROFILE</small><h4>Production rate</h4></div><span>12-POINT SIMULATION</span></div>
        <div className="output-chart-value"><strong>{throughput}</strong><span>parts / min</span></div>
        <svg viewBox="0 0 344 118" role="img" aria-label="Illustrative production output profile">
          <defs><linearGradient id="forgeOutputFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#39d7c6" stopOpacity=".28"/><stop offset="100%" stopColor="#39d7c6" stopOpacity="0"/></linearGradient></defs>
          {[25,55,85].map(y=><line key={y} x1="18" x2="326" y1={y} y2={y} stroke="#233d50" strokeDasharray="3 5"/>)}
          <polygon points={area} fill="url(#forgeOutputFill)"/>
          <polyline points={points} fill="none" stroke="#54dcca" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/>
          <circle cx="326" cy={104-output[11]*1.55} r="4" fill="#081725" stroke="#75f0dc" strokeWidth="2"/>
        </svg>
        <div className="chart-axis"><span>START</span><span>SIMULATED CYCLE</span><span>NOW</span></div>
      </article>
      <article className="performance-chart quality-chart">
        <div className="performance-chart-head"><div><small>QUALITY DISTRIBUTION</small><h4>Pass vs. reject</h4></div><span>SCENARIO</span></div>
        <div className="quality-visual">
          <svg viewBox="0 0 120 120" role="img" aria-label={`${yieldRate}% pass scenario, remaining reject scenario`}>
            <circle cx="60" cy="60" r="43" fill="none" stroke="#243c50" strokeWidth="12"/>
            <circle cx="60" cy="60" r="43" fill="none" stroke="#42d6a5" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${2*Math.PI*43*yieldRate/100} ${2*Math.PI*43}`} transform="rotate(-90 60 60)"/>
            <text x="60" y="57" textAnchor="middle" fill="#f0f7fb" fontSize="19" fontWeight="700">{yieldRate.toFixed(1)}%</text><text x="60" y="73" textAnchor="middle" fill="#829db1" fontSize="8">PASS</text>
          </svg>
          <div className="quality-legend"><span><i className="legend-pass"/>Accepted <b>{yieldRate.toFixed(1)}%</b></span><span><i className="legend-reject"/>Reject estimate <b>{(100-yieldRate).toFixed(1)}%</b></span></div>
        </div>
        <p className="chart-footnote">Scenario estimate only; not measured inspection results.</p>
      </article>
      <article className="performance-chart station-chart">
        <div className="performance-chart-head"><div><small>ASSET LOAD</small><h4>Station utilization</h4></div><span>DEMO BASELINE</span></div>
        <div className="station-bars">{bars.map(item=><div className="station-bar" key={item.id}><div><b>{item.id}</b><span>{item.label}</span><strong>{item.value}%</strong></div><i><em className={item.tone} style={{width:item.value+'%'}}/></i></div>)}</div>
        <p className="chart-footnote">Illustrative equipment load values; connect gateway sensors for measured data.</p>
      </article>
    </div>
    <div className="performance-foot"><span><i/> SIMULATION</span> Charts are derived from demo operating values and scenario controls. They are not historical production records or certified OEE measurements.</div>
  </section>
}
