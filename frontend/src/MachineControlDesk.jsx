import React, { useEffect, useState } from 'react'
import { Activity, AlertTriangle, ClipboardList, Clock3, Gauge, Pause, Play, RotateCcw, ShieldCheck, Wrench } from 'lucide-react'
import './MachineControlDesk.css'

const KEY = 'forgesight.machine-desk.v1'
const defaults = [
  { id:'RB-02', mode:'AUTO', state:'RUNNING', downtime:0, reason:'', workOrders:0 },
  { id:'CV-03', mode:'AUTO', state:'RUNNING', downtime:0, reason:'', workOrders:0 },
  { id:'ST-01', mode:'AUTO', state:'STANDBY', downtime:0, reason:'', workOrders:0 },
  { id:'QG-04', mode:'AUTO', state:'RUNNING', downtime:0, reason:'', workOrders:0 }
]
const initial = () => { try { const v=JSON.parse(localStorage.getItem(KEY)||'null'); return Array.isArray(v)&&v.length===4?v:defaults } catch { return defaults } }
const stamp = () => new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})

export default function MachineControlDesk({ items, selectedId, onSelect, fault, lineRunning }) {
  const [assets,setAssets]=useState(initial)
  const [events,setEvents]=useState([{id:1,time:stamp(),machine:'SYSTEM',type:'INFO',message:'Machine control desk initialised in local simulation mode.'}])
  const [workOrders,setWorkOrders]=useState([])
  const [reason,setReason]=useState('Scheduled inspection')
  const [target,setTarget]=useState('RB-02')
  const [showWorkOrder,setShowWorkOrder]=useState(false)
  useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(assets))}catch{}},[assets])
  const addEvent=(machine,type,message)=>setEvents(old=>[{id:Date.now()+Math.random(),time:stamp(),machine,type,message},...old].slice(0,30))
  const update=(id,patch)=>setAssets(old=>old.map(a=>a.id===id?{...a,...patch}:a))
  const selected=assets.find(a=>a.id===selectedId)||assets[0]
  const actual=items.find(m=>m.id===selected.id)
  const isFault=fault&&selected.id==='CV-03'
  const startDowntime=(id)=>{const a=assets.find(x=>x.id===id);if(a.state==='DOWN')return;update(id,{state:'DOWN',downSince:Date.now(),reason:'Operator stop'});addEvent(id,'DOWN','Machine placed in simulated downtime.')}
  const restore=(id)=>{const a=assets.find(x=>x.id===id);const mins=a.downSince?Math.max(1,Math.round((Date.now()-a.downSince)/60000)):0;update(id,{state:'RUNNING',downtime:(a.downtime||0)+mins,downSince:null,reason:''});addEvent(id,'RESTORED','Machine returned to simulated run state. Downtime +'+mins+' min.')}
  const changeMode=(id,mode)=>{update(id,{mode});addEvent(id,'MODE', 'Operating mode changed to '+mode+'.')}
  const reset=(id)=>{update(id,{state:'STANDBY',mode:'AUTO',downtime:0,downSince:null,reason:''});addEvent(id,'RESET','Simulation counters and state reset.')}
  const createWO=()=>{const asset=assets.find(a=>a.id===target);const wo={id:'MWO-'+String(Date.now()).slice(-7),machine:target,reason,created:stamp(),status:'OPEN'};setWorkOrders(old=>[wo,...old].slice(0,20));update(target,{workOrders:(asset?.workOrders||0)+1});addEvent(target,'WORK ORDER',wo.id+' created: '+reason);setShowWorkOrder(false)}
  const closeWO=id=>{setWorkOrders(old=>old.map(w=>w.id===id?{...w,status:'CLOSED'}:w));const wo=workOrders.find(w=>w.id===id);if(wo)addEvent(wo.machine,'WORK ORDER',id+' closed by operator.')}
  return <section className="machine-desk">
    <div className="machine-desk-head"><div><span>ASSET OPERATIONS · CONTROL & MAINTENANCE</span><h3>Machine Control Desk</h3><p>Station-level operating modes, simulated downtime, maintenance actions and event history.</p></div><button className="machine-new-wo" onClick={()=>setShowWorkOrder(v=>!v)}><Wrench size={14}/>{showWorkOrder?'CLOSE':'CREATE WORK ORDER'}</button></div>
    <div className="machine-desk-grid">
      {assets.map(asset=>{const machine=items.find(m=>m.id===asset.id);const isSelected=selected.id===asset.id;const down=asset.state==='DOWN';const warning=fault&&asset.id==='CV-03';return <button key={asset.id} className={'machine-desk-card '+(isSelected?'selected':'')+(down?' down':'')} onClick={()=>onSelect(machine)}>
        <div className="machine-desk-card-top"><b>{asset.id}</b><span className={down||warning?'state-danger':asset.state==='RUNNING'?'state-running':'state-standby'}>{warning?'FAULT':asset.state}</span></div>
        <h4>{machine?.name||asset.id}</h4><div className="machine-desk-mode">{asset.mode} MODE <span>·</span> {asset.workOrders} WORK ORDERS</div>
        <div className="machine-desk-readings"><span><small>TEMP</small><b>{machine?.temp||'—'}</b></span><span><small>VIBRATION</small><b>{machine?.vibration||'—'}</b></span><span><small>LOAD</small><b>{machine?.load||'—'}</b></span></div>
        <div className="machine-desk-down"><Clock3 size={12}/> {down?'DOWNTIME IN PROGRESS':(asset.downtime||0)+' MIN RECORDED'}</div>
      </button>})}
    </div>
    {showWorkOrder&&<div className="machine-wo-form"><div><b>NEW MAINTENANCE WORK ORDER</b><small>LOCAL SIMULATION REGISTER</small></div><label>ASSET<select value={target} onChange={e=>setTarget(e.target.value)}>{assets.map(a=><option key={a.id}>{a.id}</option>)}</select></label><label>WORK TYPE / REASON<select value={reason} onChange={e=>setReason(e.target.value)}><option>Scheduled inspection</option><option>Preventive maintenance</option><option>Vibration investigation</option><option>Temperature investigation</option><option>Cleaning and lubrication</option><option>Unplanned breakdown</option></select></label><button onClick={createWO}>CREATE MWO</button></div>}
    <div className="machine-desk-detail">
      <div className="machine-detail-heading"><div><span>SELECTED MACHINE</span><h4>{selected.id} · {actual?.name}</h4></div><span className={selected.state==='DOWN'||isFault?'state-danger':'state-running'}>{isFault?'SIMULATED FAULT':selected.state}</span></div>
      <div className="machine-control-row"><div className="machine-mode-control"><small>OPERATING MODE</small><div>{['AUTO','MANUAL','MAINTENANCE'].map(mode=><button key={mode} className={selected.mode===mode?'active':''} onClick={()=>changeMode(selected.id,mode)}>{mode}</button>)}</div></div>
      <div className="machine-action-control"><small>SIMULATION ACTIONS</small><div>{selected.state==='DOWN'?<button className="restore" onClick={()=>restore(selected.id)}><Play size={13}/> RESTORE MACHINE</button>:<button className="stop" onClick={()=>startDowntime(selected.id)}><Pause size={13}/> RECORD DOWNTIME</button>}<button onClick={()=>reset(selected.id)}><RotateCcw size={13}/> RESET STATE</button></div></div></div>
      <div className="machine-detail-note"><ShieldCheck size={14}/><span>Mode selection is a digital-twin setting. Manual mode does not provide physical jog/PLC control. Verify all maintenance and isolation procedures on the real equipment.</span></div>
    </div>
    <div className="machine-desk-bottom">
      <div className="machine-workorders"><div className="machine-subhead"><b><ClipboardList size={14}/> MAINTENANCE WORK ORDERS</b><span>{workOrders.filter(w=>w.status==='OPEN').length} OPEN</span></div>{workOrders.length?workOrders.map(wo=><div className="machine-wo-row" key={wo.id}><div><b>{wo.id}</b><span>{wo.machine} · {wo.reason} · {wo.created}</span></div><button className={wo.status==='CLOSED'?'closed':''} disabled={wo.status==='CLOSED'} onClick={()=>closeWO(wo.id)}>{wo.status==='CLOSED'?'CLOSED':'CLOSE WO'}</button></div>):<div className="machine-no-data">No maintenance work orders. Create one to start the local maintenance register.</div>}</div>
      <div className="machine-events"><div className="machine-subhead"><b><Activity size={14}/> MACHINE EVENT LOG</b><span>LAST {events.length}</span></div><div className="machine-event-list">{events.map(e=><div className="machine-event" key={e.id}><i className={e.type==='DOWN'?'event-red':e.type==='RESTORED'?'event-green':'event-cyan'}/><time>{e.time}</time><b>{e.machine}</b><span>{e.message}</span></div>)}</div></div>
    </div>
    <div className="machine-desk-footnote"><AlertTriangle size={12}/> Machine state, downtime totals, modes and maintenance orders are browser-local simulation records. They are not PLC commands, verified sensor states, CMMS work orders or an auditable production history. The master line pause remains controlled by the 3D line controls.</div>
  </section>
}
