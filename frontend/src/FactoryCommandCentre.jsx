import React, { useMemo, useState } from 'react'
import { Activity, AlertTriangle, CalendarClock, CheckCircle2, Factory, Gauge, Target, TrendingUp } from 'lucide-react'
import './FactoryCommandCentre.css'

const ASSETS=[
 {id:'RB-02',name:'Robotic pick & place',base:'RUNNING',capacity:48},
 {id:'CV-03',name:'AI vision & reject',base:'RUNNING',capacity:48},
 {id:'ST-01',name:'Servo stamping press',base:'RUNNING',capacity:48},
 {id:'QG-04',name:'Final verification & pack-out',base:'STANDBY',capacity:48}
]
const SHIFT_LENGTH=8*60
export default function FactoryCommandCentre({running,speed,fault,defective,telemetry=[]}) {
 const [shift,setShift]=useState('A')
 const [target,setTarget]=useState(18000)
 const [plannedStops,setPlannedStops]=useState(30)
 const [startedAt]=useState(Date.now())
 const [elapsed,setElapsed]=useState(0)
 React.useEffect(()=>{const timer=window.setInterval(()=>setElapsed(Math.floor((Date.now()-startedAt)/1000)),1000);return()=>window.clearInterval(timer)},[startedAt])
 const latest=useMemo(()=>{const map=new Map();telemetry.forEach(t=>{const key=t.machine_id+'|'+t.metric_name;const prev=map.get(key);if(!prev||new Date(t.occurred_at)>new Date(prev.occurred_at))map.set(key,t)});return map},[telemetry])
 const assetRows=ASSETS.map(asset=>{
  const temp=latest.get(asset.id+'|temperature_c')
  const vib=latest.get(asset.id+'|vibration_mm_s')
  const load=latest.get(asset.id+'|motor_load_pct')
  const simulatedFault=fault&&asset.id==='CV-03'
  const state=simulatedFault?'FAULT':!running?'PAUSED':asset.base
  const condition=simulatedFault?'CRITICAL':(temp&&Number(temp.value)>=70)||(vib&&Number(vib.value)>=4.5)||(load&&Number(load.value)>=90)?'ATTENTION':'NORMAL'
  return {...asset,state,condition,temp:temp?Number(temp.value).toFixed(1)+' '+temp.unit:'—',vib:vib?Number(vib.value).toFixed(1)+' '+vib.unit:'—',load:load?Number(load.value).toFixed(0)+'%':'—'}
 })
 const available=assetRows.filter(a=>a.state==='RUNNING').length
 const throughput=Math.round(42*speed)
 const produced=Math.min(target,Math.floor(elapsed*throughput/60))
 const plannedMinutes=Math.max(1,SHIFT_LENGTH-plannedStops)
 const shiftProgress=Math.min(100,elapsed/(plannedMinutes*60)*100)
 const quality=defective?97.8:99.1
 const oee=running?(fault?71.4:96.2):0
 const attention=assetRows.filter(a=>a.condition!=='NORMAL').length
 return <section className="factory-command">
  <div className="factory-command-head"><div><span>PLANT-WIDE OPERATIONS · COMMAND & COORDINATION</span><h3>Factory Command Centre</h3><p>Shift execution, asset availability, production plan and quality overview.</p></div><div className="command-mode"><i/> DIGITAL TWIN · SIMULATION</div></div>
  <div className="command-controls"><label>ACTIVE SHIFT<select value={shift} onChange={e=>setShift(e.target.value)}><option value="A">SHIFT A · 06:00–14:00</option><option value="B">SHIFT B · 14:00–22:00</option><option value="C">SHIFT C · 22:00–06:00</option></select></label><label>SHIFT PRODUCTION TARGET<input type="number" min="100" max="100000" step="100" value={target} onChange={e=>setTarget(Math.max(100,Math.min(100000,Number(e.target.value)||100)))}/></label><label>PLANNED BREAK / CHANGEOVER (MIN)<input type="number" min="0" max="180" step="5" value={plannedStops} onChange={e=>setPlannedStops(Math.max(0,Math.min(180,Number(e.target.value)||0)))}/></label><div className="command-shift-status"><CalendarClock size={15}/><span>SHIFT {shift} · {Math.floor(elapsed/60)} MIN ELAPSED</span></div></div>
  <div className="command-kpis">
   <article><small><Factory size={12}/> ASSET AVAILABILITY</small><b>{available}<em>/ 4</em></b><span>{Math.round(available/4*100)}% currently running</span></article>
   <article><small><Gauge size={12}/> LINE OEE</small><b>{oee.toFixed(1)}<em>%</em></b><span>Simulated line indicator</span></article>
   <article><small><TrendingUp size={12}/> THROUGHPUT</small><b>{throughput}<em>pcs/min</em></b><span>Configured simulation rate</span></article>
   <article><small><CheckCircle2 size={12}/> FIRST PASS YIELD</small><b>{quality.toFixed(1)}<em>%</em></b><span>{defective?'Defect mode ON':'Defect mode OFF'}</span></article>
  </div>
  <div className="command-main-grid">
   <article className="command-panel">
    <div className="command-panel-head"><div><span>SHIFT EXECUTION</span><h4>Production plan vs output</h4></div><b>{shiftProgress.toFixed(0)}% TIME</b></div>
    <div className="command-output"><div><small>SIMULATED OUTPUT</small><strong>{produced.toLocaleString()}</strong><span>of {target.toLocaleString()} planned units</span></div><div className="command-output-target"><small>SHIFT ATTAINMENT</small><b>{Math.min(100,produced/target*100).toFixed(1)}%</b><span>{Math.max(0,target-produced).toLocaleString()} units remaining</span></div></div>
    <div className="command-progress"><i style={{width:Math.min(100,produced/target*100)+'%'}}/></div>
    <div className="command-plan-foot"><span><Target size={12}/> Target: {target.toLocaleString()} units</span><span>Planned available time: {plannedMinutes} min</span></div>
    <div className="command-shift-timeline"><div><i className="timeline-done"/><span>SHIFT START</span><b>{shift==='A'?'06:00':shift==='B'?'14:00':'22:00'}</b></div><div><i className="timeline-break"/><span>PLANNED BREAKS</span><b>{plannedStops} min</b></div><div><i className="timeline-current"/><span>ELAPSED SIMULATION</span><b>{Math.floor(elapsed/60)} min</b></div><div><i className="timeline-end"/><span>SHIFT END</span><b>{shift==='A'?'14:00':shift==='B'?'22:00':'06:00'}</b></div></div>
   </article>
   <article className="command-panel">
    <div className="command-panel-head"><div><span>ASSET SUPERVISION</span><h4>Machine availability & condition</h4></div><b>{attention} NEED ATTENTION</b></div>
    <div className="command-assets">{assetRows.map(a=><div className="command-asset" key={a.id}><div className="command-asset-id"><i className={a.state==='FAULT'?'asset-fault':a.state==='RUNNING'?'asset-run':'asset-pause'}/><b>{a.id}</b><span>{a.state}</span></div><div className="command-asset-name">{a.name}</div><div className="command-asset-metrics"><span>TEMP <b>{a.temp}</b></span><span>VIB <b>{a.vib}</b></span><span>LOAD <b>{a.load}</b></span></div><small className={'command-condition '+a.condition.toLowerCase()}>{a.condition}</small></div>)}</div>
   </article>
  </div>
  <div className="command-bottom-grid">
   <article className="command-panel command-quality"><div className="command-panel-head"><div><span>QUALITY CONTROL</span><h4>Inspection performance</h4></div><b>CV-03 · VISION</b></div><div className="quality-meter-row"><span>Estimated pass yield</span><b>{quality.toFixed(1)}%</b></div><div className="quality-meter"><i style={{width:quality+'%'}}/></div><div className="quality-notes"><span>Defect simulation <b>{defective?'ENABLED':'DISABLED'}</b></span><span>Inspection route <b>PASS / REJECT</b></span><span>Quality basis <b>SIMULATION ESTIMATE</b></span></div></article>
   <article className="command-panel command-attention"><div className="command-panel-head"><div><span>OPERATIONS WATCH</span><h4>Shift exceptions</h4></div><b>{attention+(fault?1:0)} ACTIVE</b></div>{fault?<div className="command-exception critical"><AlertTriangle size={14}/><div><b>CV-03 simulated fault active</b><span>Vision station requires operator review in this scenario.</span></div></div>:<div className="command-exception clear"><CheckCircle2 size={14}/><div><b>No simulated line fault</b><span>No manually triggered fault is active at this moment.</span></div></div>}{!running&&<div className="command-exception warning"><Activity size={14}/><div><b>Production line paused</b><span>Output counter is not advancing while the line is paused.</span></div></div>}<div className="command-source-note">Gateway sensor readings are shown when available. Missing sensor values remain blank; machine states and line KPIs are simulation values.</div></article>
  </div>
  <div className="command-disclaimer">COMMAND CENTRE IS A DIGITAL-TWIN SIMULATION. Shift output, OEE, yield, availability and production plans are illustrative calculations, not validated MES/ERP records. Shift timer starts when this page is opened; it is not a clock-synchronised plant shift record.</div>
 </section>
}
