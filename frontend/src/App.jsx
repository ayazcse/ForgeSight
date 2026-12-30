import { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { Activity, AlertTriangle, ArrowUpRight, Boxes, CircleGauge, Factory, Gauge, LayoutDashboard, Radio, Settings2, ShieldCheck, Wifi } from 'lucide-react'
import InspectionWorkspace from './InspectionWorkspace.jsx'
import AuthPanel from './AuthPanel.jsx'
import GovernanceWorkspace from './GovernanceWorkspace.jsx'
import DigitalTwin from './DigitalTwin.jsx'

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

function Conveyor() {
  const slats = useRef()
  useFrame((_, delta) => { if (slats.current) slats.current.position.z = (slats.current.position.z + delta * .55) % .48 })
  return <group>
    <mesh position={[0,-.12,0]}><boxGeometry args={[5.8,.22,2.1]}/><meshStandardMaterial color="#26364a" metalness={.65} roughness={.38}/></mesh>
    <mesh position={[0,.02,0]}><boxGeometry args={[5.55,.08,1.8]}/><meshStandardMaterial color="#101b29" metalness={.3} roughness={.7}/></mesh>
    <group ref={slats}>{Array.from({length:24},(_,i)=><mesh key={i} position={[-2.6,-.02,-.95+i*.08]}><boxGeometry args={[5.45,.018,.025]}/><meshStandardMaterial color="#536579" metalness={.65}/></mesh>)}</group>
    {[-2.55,2.55].map(x=><group key={x} position={[x,-.48,0]}>{[-.82,.82].map(z=><mesh key={z} position={[0,0,z]}><cylinderGeometry args={[.09,.09,.72,20]}/><meshStandardMaterial color="#71849a" metalness={.75}/></mesh>)}</group>)}
  </group>
}
function Part({position,defective=false,rotation=0}) {
  return <group position={position} rotation={[0,rotation,0]}>
    <mesh castShadow position={[0,.24,0]}><boxGeometry args={[.78,.42,.72]}/><meshPhysicalMaterial color={defective?'#bd514e':'#9aacc0'} metalness={.82} roughness={.27} clearcoat={.6}/></mesh>
    <mesh castShadow position={[0,.47,0]}><boxGeometry args={[.54,.08,.48]}/><meshStandardMaterial color="#c8d5e2" metalness={.72} roughness={.22}/></mesh>
    {defective&&<mesh position={[.18,.49,.365]}><boxGeometry args={[.28,.025,.012]}/><meshBasicMaterial color="#ff4057"/></mesh>}
  </group>
}
function FactoryScene() {
  return <group>
    <ambientLight intensity={1.1}/><directionalLight position={[3,6,4]} intensity={2.4} castShadow/>
    <pointLight position={[-3,3,-2]} color="#2dd4bf" intensity={18} distance={8}/>
    <Conveyor/>
    <Part position={[-1.6,.1,.05]} rotation={.12}/><Part position={[.15,.1,.05]} defective rotation={-.08}/><Part position={[1.9,.1,.05]} rotation={.06}/>
    <group position={[.15,1.35,-.82]}>
      <mesh><boxGeometry args={[.16,.9,.16]}/><meshStandardMaterial color="#52657a" metalness={.7}/></mesh>
      <mesh position={[0,-.48,.16]}><boxGeometry args={[.55,.12,.5]}/><meshStandardMaterial color="#24364b" metalness={.6}/></mesh>
      <mesh position={[0,-.48,.42]}><cylinderGeometry args={[.13,.13,.08,24]} rotation={[Math.PI/2,0,0]}/><meshBasicMaterial color="#2dd4bf"/></mesh>
      <pointLight position={[0,-.4,.4]} color="#2dd4bf" intensity={7}/>
    </group>
    <gridHelper args={[12,24,'#25354a','#172335']} position={[0,-.25,0]}/>
  </group>
}
function FactoryViewport() {
  return <div className="viewport">
    <div className="view-label"><span className="live-dot"/> LIVE DIGITAL TWIN <span className="view-sep">/</span> LINE A · PRESS & INSPECT</div>
    <div className="view-hint">DRAG TO ROTATE · SCROLL TO ZOOM</div>
    <Canvas camera={{position:[5,4.2,6.5],fov:38}} shadows dpr={[1,1.7]}>
      <color attach="background" args={['#0b1421']}/><FactoryScene/>
      <ContactShadows position={[0,-.25,0]} opacity={.34} scale={12} blur={2.5}/>
      <OrbitControls enablePan={false} minDistance={4} maxDistance={12} maxPolarAngle={Math.PI/2.05}/>
    </Canvas>
    <div className="viewport-legend"><span><i className="legend-ok"/> NORMAL PART</span><span><i className="legend-bad"/> DEFECT FLAGGED</span></div>
  </div>
}
function Metric({label,value,unit,trend,icon:Icon,tone=''}) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><span className={'metric-icon '+tone}><Icon size={16}/></span></div><div className="metric-value">{value}<small>{unit}</small></div><div className="metric-foot"><span className="trend">Demo data</span><span>not a live plant feed</span></div></article>
}
function downloadReport(stats, events) {
  const escapeCsv = value => '"' + String(value ?? '').replaceAll('"', '""') + '"'
  const rows = [
    ['record_type', 'id', 'name_or_part', 'value_or_status', 'station', 'confidence', 'source'],
    ...Object.entries(stats).map(([key, value]) => ['metric', '', key, value, '', '', 'simulation']),
    ...events.map(event => ['inspection_event', event.id, event.part_type, event.type, event.station, event.confidence ?? '', event.simulated === true ? 'simulation' : 'unknown'])
  ]
  const csv = rows.map(row => row.map(escapeCsv).join(',')).join(String.fromCharCode(13, 10))
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'forgesight-demo-report.csv'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}


function getServiceRows(readiness, health) {
  const modelReady = readiness?.model?.inference_enabled === true
  const databaseReady = readiness?.persistence?.configured === true
  const databaseDurable = readiness?.persistence?.durable === true
  const accessReady = readiness?.identity_access?.configured === true
  const hardwareReady = readiness?.hardware?.connected === true
  return [
    { name: 'Vision model', status: modelReady ? 'Enabled' : 'Not configured', detail: 'Image classifier', tone: modelReady ? 'ok' : 'warning' },
    { name: 'Production API', status: health === 'online' ? 'Connected' : 'Unavailable', detail: 'Backend', tone: health === 'online' ? 'ok' : 'warning' },
    { name: 'Database', status: databaseDurable ? 'Durable PostgreSQL' : databaseReady ? 'SQLite demo · ephemeral' : 'Not connected', detail: 'Persistence', tone: databaseDurable ? 'ok' : 'warning' },
    { name: 'Identity & roles', status: accessReady ? (databaseDurable ? 'Configured' : 'Demo storage only') : 'Not configured', detail: 'Access control', tone: accessReady && databaseDurable ? 'ok' : 'warning' },
    { name: 'Machine I/O', status: hardwareReady ? 'Connected' : 'Not connected', detail: 'PLC / OPC UA / MQTT', tone: hardwareReady ? 'ok' : 'muted' },
    { name: 'Event stream', status: 'Simulated', detail: 'Demo data', tone: 'muted' }
  ]
}

export default function App() {
  const [health,setHealth]=useState('connecting')
  const [accessToken,setAccessToken]=useState(()=>sessionStorage.getItem('forgesight_access_token')||'')
  const [overview,setOverview]=useState(null)
  const [events,setEvents]=useState([])
  const [readiness,setReadiness]=useState(null)
  useEffect(()=>{
    let active=true
    Promise.all([
      fetch(API+'/api/v1/overview').then(r=>{if(!r.ok)throw new Error('Overview API unavailable');return r.json()}),
      fetch(API+'/api/v1/inspection/events?limit=5').then(r=>{if(!r.ok)throw new Error('Events API unavailable');return r.json()}),
      fetch(API+'/api/v1/readiness').then(r=>r.ok?r.json():null).catch(()=>null)
    ]).then(([data,eventData,readinessData])=>{
      if(active){setOverview(data);setEvents(eventData.items||[]);setReadiness(readinessData);setHealth('online')}
    }).catch(()=>{
      if(active){setHealth('demo');setReadiness(null);setEvents([
        {id:'FS-2048',type:'surface_scratch',status:'review',station:'Camera 02'},
        {id:'FS-2047',type:'pass',status:'accepted',station:'Camera 02'},
        {id:'FS-2046',type:'surface_dent',status:'review',station:'Camera 01'}
      ])}
    })
    return ()=>{active=false}
  },[])
  const stats=overview?.metrics||{production:1284,yield:98.4,defects:21,uptime:96.8}
  return <main className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Factory size={21}/></div><div><b>FORGE<span>SIGHT</span></b><small>INDUSTRIAL INTELLIGENCE</small></div></div>
      <div className="plant-select"><span className="plant-pulse"/><div><small>ACTIVE FACILITY</small><b>Plant 01 · Automotive</b></div><span className="chevron">⌄</span></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav><a className="active" href="#overview"><LayoutDashboard size={17}/> Overview</a><a href="#production-line"><Boxes size={17}/> Production line</a><a href="#quality-inspection"><ShieldCheck size={17}/> Quality inspection <em>21</em></a><a href="#analytics"><Activity size={17}/> Analytics</a></nav>
      <div className="nav-caption system-caption">SYSTEM</div>
      <nav><a href="#event-stream"><Radio size={17}/> Event stream</a><a href="#configuration"><Settings2 size={17}/> Configuration</a></nav>
      <div className="sidebar-bottom"><div className="operator"><div className="operator-avatar">FS</div><div><b>ForgeSight Demo</b><small>Plant operator</small></div><span>•••</span></div><div className="build-tag">PLATFORM BUILD <b>0.6.0</b></div></div>
    </aside>
    <section className="main-area">
      <header className="topbar">
        <a className="topbar-brand" href="#overview" aria-label="ForgeSight home"><span className="brand-mark"><Factory size={18}/></span><span><b>FORGE<span>SIGHT</span></b><small>INDUSTRIAL INTELLIGENCE</small></span></a>
        <nav className="top-nav" aria-label="Main navigation"><a href="#overview">Overview</a><a href="#production-line">Digital twin</a><a href="#quality-inspection">Inspection</a><a href="#analytics">Analytics</a><a href="#configuration">Settings</a></nav>
        <div className="top-actions"><div className="breadcrumb">Operations <span>/</span> <b>Overview</b></div><div className={'connection '+health}><Wifi size={14}/>{health==='online'?'API CONNECTED':health==='demo'?'DEMO DATA':'CONNECTING'}</div><span className="top-date">SHIFT A · SIMULATION</span><AuthPanel accessToken={accessToken} onAuthenticated={token=>{sessionStorage.setItem('forgesight_access_token',token);setAccessToken(token)}} onSignOut={()=>{sessionStorage.removeItem('forgesight_access_token');setAccessToken('')}}/></div></header>
      <div className="content" id="overview">
        <div className="page-heading"><div><div className="eyebrow">AUTOMOTIVE OPERATIONS <span>•</span> DIGITAL TWIN SIMULATION</div><h1>Automotive plant overview</h1><p>Vehicle body, paint, powertrain and final assembly operations in one interactive factory simulation.</p></div><button className="outline-btn" onClick={() => downloadReport(stats, events)}><ArrowUpRight size={15}/> Export CSV</button></div>
        <div className="metric-grid">
          <Metric label="UNITS PRODUCED" value={stats.production.toLocaleString()} unit=" pcs" trend="↑ 8.2%" icon={Boxes}/>
          <Metric label="FIRST-PASS YIELD" value={stats.yield} unit="%" trend="↑ 1.4%" icon={CircleGauge}/>
          <Metric label="DEFECTS DETECTED" value={stats.defects} unit=" cases" trend="↓ 12.5%" icon={AlertTriangle} tone="amber"/>
          <Metric label="LINE AVAILABILITY" value={stats.uptime} unit="%" trend="↑ 0.8%" icon={Gauge}/>
        </div>
        <div id="production-line" style={{scrollMarginTop: 88}}><DigitalTwin accessToken={accessToken}/></div>
        <div id="quality-inspection" style={{scrollMarginTop: 88}}><InspectionWorkspace accessToken={accessToken}/></div>
        <div id="configuration" style={{scrollMarginTop: 88}}><GovernanceWorkspace accessToken={accessToken}/></div>
        <div className="bottom-grid" id="analytics" style={{scrollMarginTop: 88}}>
          <section className="panel" id="event-stream" style={{scrollMarginTop: 88}}><div className="panel-heading"><div><h3>Inspection activity</h3><p>Latest quality events</p></div><button className="text-btn">View all <ArrowUpRight size={13}/></button></div>
            {events.map(event=>{
              const isPass=event.status==='accepted'
              const label=event.type==='pass'?'Inspection passed':event.type.replaceAll('_',' ').replace(/\b\w/g,char=>char.toUpperCase())+' detected'
              const statusLabel=isPass?'PASS':event.status.toUpperCase()
              return <div className="event-row" key={event.id}>
                <span className={'event-symbol '+(isPass?'success':'danger')}>{isPass?<ShieldCheck size={15}/>:<AlertTriangle size={15}/>}</span>
                <div><b>{label}</b><small>Part #{event.id} · {event.station}</small></div>
                <span className="event-time">{event.confidence?Math.round(event.confidence*100)+'% confidence':'Simulation'}</span>
                <strong className={'event-badge '+(isPass?'success-text':'danger-text')}>{statusLabel}</strong>
              </div>
            })}
          </section>
          <section className="panel health-panel"><div className="panel-heading"><div><h3>System health</h3><p>Core service status</p></div><span className="health-check"><ShieldCheck size={16}/> INTEGRATION STATUS</span></div>
            {getServiceRows(readiness,health).map(item=><div className="service-row" key={item.name}><span className={item.tone==='warning'?'service-dot service-dot-warning':'service-dot'}/><b>{item.name}</b><span>{item.detail}</span><small className={'service-'+item.tone}>{item.status}</small></div>)}
            <div className="health-note"><span className="live-dot"/>{health==='online'?'API reachable · line and inspection values remain simulated':'API unavailable · showing fallback demo values'}</div>
          </section>
        </div>
        <footer className="site-footer"><div className="footer-brand"><span className="brand-mark"><Factory size={16}/></span><div><b>FORGE<span>SIGHT</span></b><small>Industrial Intelligence Platform</small></div></div><div className="footer-links"><a href="#overview">Overview</a><a href="#production-line">Digital twin</a><a href="#quality-inspection">Inspection</a><a href="#analytics">Analytics</a></div><div className="footer-meta"><span>SIMULATION ENVIRONMENT · NOT CONNECTED TO PHYSICAL EQUIPMENT</span><small>© 2026 ForgeSight · Prototype interface</small></div></footer>
      </div>
    </section>
  </main>
}
