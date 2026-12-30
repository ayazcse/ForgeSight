import { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Environment, Html, OrbitControls } from '@react-three/drei'
import { Activity, AlertTriangle, Camera, Gauge, Pause, Play, RotateCcw, Zap } from 'lucide-react'
import * as THREE from 'three'
import './DigitalTwin.css'

const machines = [
  { id: 'ST-01', name: 'Servo stamping press', state: 'running', temp: '64.2 °C', vibration: '2.1 mm/s', load: '72%', hours: '1,842 h', position: [-3.1, 0, -1.15] },
  { id: 'RB-02', name: 'Robotic handling cell', state: 'running', temp: '48.6 °C', vibration: '1.4 mm/s', load: '58%', hours: '926 h', position: [-.65, 0, -1.15] },
  { id: 'CV-03', name: 'Vision inspection station', state: 'warning', temp: '51.8 °C', vibration: '3.8 mm/s', load: '91%', hours: '2,106 h', position: [1.8, 0, -1.15] },
  { id: 'QG-04', name: 'Pneumatic reject gate', state: 'standby', temp: '39.1 °C', vibration: '0.8 mm/s', load: '12%', hours: '612 h', position: [4, 0, -1.15] },
]
const statusColor = { running: '#35d6a1', warning: '#f2b85f', critical: '#f16d70', standby: '#7890a8' }

function Machine({ item, onSelect, active, fault }) {
  const pulse = useRef()
  useFrame(({ clock }) => { if (pulse.current) pulse.current.material.emissiveIntensity = .35 + Math.sin(clock.elapsedTime * 3) * .2 })
  const color = fault && item.id === 'CV-03' ? '#ef686d' : statusColor[item.state]
  return <group position={item.position} onClick={(e) => { e.stopPropagation(); onSelect(item) }}>
    <mesh position={[0,.12,0]} castShadow><boxGeometry args={[1.65,.24,1.45]}/><meshStandardMaterial color="#26384b" metalness={.72} roughness={.32}/></mesh>
    <mesh position={[0,.94,0]} castShadow><boxGeometry args={[1.35,1.35,1.12]}/><meshStandardMaterial color={item.id === 'RB-02' ? '#253c50' : '#33495d'} metalness={.68} roughness={.3}/></mesh>
    <mesh position={[0,1.66,0]}><boxGeometry args={[1.46,.12,1.22]}/><meshStandardMaterial color="#60778b" metalness={.8}/></mesh>
    <mesh position={[0,1.12,.57]}><boxGeometry args={[.82,.36,.035]}/><meshStandardMaterial color="#07131f" emissive={color} emissiveIntensity={.12}/></mesh>
    <mesh ref={pulse} position={[.48,1.13,.595]}><sphereGeometry args={[.065,16,16]}/><meshStandardMaterial color={color} emissive={color} emissiveIntensity={.5}/></mesh>
    <mesh position={[-.48,.48,.58]}><boxGeometry args={[.2,.35,.035]}/><meshStandardMaterial color="#152333" metalness={.4}/></mesh>
    <mesh position={[0,2.05,0]}><cylinderGeometry args={[.045,.045,.62,12]}/><meshStandardMaterial color="#71879a" metalness={.8}/></mesh>
    <mesh position={[0,2.38,0]}><sphereGeometry args={[.09,16,16]}/><meshStandardMaterial color={color} emissive={color} emissiveIntensity={.6}/></mesh>
    <Html position={[0,2.65,0]} center distanceFactor={9} style={{pointerEvents:'none'}}>
      <div className="twin-machine-tag"><i style={{background:color}}/>{item.id}<small>{item.name}</small></div>
    </Html>
  </group>
}

function Belt({ running, speed }) {
  const slats = useRef()
  useFrame((_, delta) => { if (slats.current && running) slats.current.position.z = (slats.current.position.z + delta * speed * .7) % .36 })
  return <group>
    <mesh position={[0,.18,0]} receiveShadow><boxGeometry args={[9.7,.32,1.65]}/><meshStandardMaterial color="#26394d" metalness={.7} roughness={.36}/></mesh>
    <mesh position={[0,.36,0]}><boxGeometry args={[9.45,.08,1.38]}/><meshStandardMaterial color="#0a1420" metalness={.2} roughness={.8}/></mesh>
    <group ref={slats}>{Array.from({length:42},(_,i)=><mesh key={i} position={[0,.415,-.66+i*.032]}><boxGeometry args={[9.35,.018,.012]}/><meshStandardMaterial color="#61768a" metalness={.8}/></mesh>)}</group>
    {[-.82,.82].map(z=><mesh key={z} position={[0,.47,z]}><boxGeometry args={[9.4,.13,.08]}/><meshStandardMaterial color="#73889a" metalness={.8}/></mesh>)}
    {[-4.45,4.45].map(x=><mesh key={x} position={[x,-.08,0]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.13,.13,1.72,24]}/><meshStandardMaterial color="#52677b" metalness={.8}/></mesh>)}
  </group>
}

function MovingParts({ running, speed, defective }) {
  const group = useRef()
  useFrame((_, delta) => { if (group.current && running) { group.current.children.forEach((part) => { part.position.x += delta * speed * .48; if (part.position.x > 4.7) part.position.x = -4.7 }) } })
  return <group ref={group}>{[-3.7,-1.4,.9,3.2].map((x,i)=><group key={i} position={[x,.56,.05]}>
    <mesh castShadow><boxGeometry args={[.66,.28,.58]}/><meshPhysicalMaterial color={defective && i===2 ? '#b64e55' : '#a8bac9'} metalness={.86} roughness={.24} clearcoat={.8}/></mesh>
    <mesh position={[.08,.15,.294]}><boxGeometry args={[.28,.025,.012]}/><meshBasicMaterial color={defective && i===2 ? '#ff435e' : '#d6e2ec'}/></mesh>
    {defective && i===2 && <mesh position={[0,.3,0]}><sphereGeometry args={[.07,12,12]}/><meshBasicMaterial color="#ff465d"/></mesh>}
  </group>)}</group>
}

function Robot({ running }) {
  const arm = useRef()
  const wrist = useRef()
  useFrame(({clock}) => { if (running && arm.current) { arm.current.rotation.z = Math.sin(clock.elapsedTime*1.25)*.34; wrist.current.rotation.z = Math.sin(clock.elapsedTime*1.25+.8)*.48 } })
  return <group position={[-.65,.52,-.95]}>
    <mesh position={[0,.12,0]}><cylinderGeometry args={[.42,.5,.24,32]}/><meshStandardMaterial color="#e3a743" metalness={.65}/></mesh>
    <group ref={arm} position={[0,.25,0]}>
      <mesh position={[0,.55,0]} rotation={[0,0,-.22]}><boxGeometry args={[.28,1.08,.3]}/><meshStandardMaterial color="#e2a33f" metalness={.7}/></mesh>
      <mesh position={[.12,1.1,0]}><sphereGeometry args={[.23,24,24]}/><meshStandardMaterial color="#526c80" metalness={.8}/></mesh>
      <group ref={wrist} position={[.12,1.1,0]}>
        <mesh position={[.36,.16,0]} rotation={[0,0,-.6]}><boxGeometry args={[.72,.18,.2]}/><meshStandardMaterial color="#e2a33f" metalness={.7}/></mesh>
        <mesh position={[.7,.34,0]}><boxGeometry args={[.16,.32,.18]}/><meshStandardMaterial color="#71889a" metalness={.8}/></mesh>
        {[-.07,.07].map(z=><mesh key={z} position={[.76,.18,z]}><boxGeometry args={[.08,.28,.055]}/><meshStandardMaterial color="#c3d0da" metalness={.8}/></mesh>)}
      </group>
    </group>
  </group>
}

function Scanner() {
  const beam = useRef()
  useFrame(({clock}) => { if (beam.current) beam.current.material.opacity = .22 + (Math.sin(clock.elapsedTime*3)+1)*.12 })
  return <group position={[1.8,.5,-.95]}>
    <mesh position={[0,1.1,0]}><boxGeometry args={[1.05,.12,.95]}/><meshStandardMaterial color="#24384c" metalness={.7}/></mesh>
    {[-.42,.42].map(x=><mesh key={x} position={[x,.58,0]}><boxGeometry args={[.1,1.05,.12]}/><meshStandardMaterial color="#71889b" metalness={.8}/></mesh>)}
    <mesh ref={beam} position={[0,.65,.04]}><boxGeometry args={[.8,.025,.82]}/><meshBasicMaterial color="#38e3dc" transparent opacity={.3}/></mesh>
    <pointLight position={[0,.7,.2]} color="#2de0d3" intensity={3} distance={2}/>
  </group>
}

function Scene({ running, speed, defective, fault, onSelect, selected }) {
  return <>
    <color attach="background" args={['#081321']}/><fog attach="fog" args={['#081321',12,25]}/>
    <ambientLight intensity={1.1}/><directionalLight position={[3,9,6]} intensity={2.1} castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048}/>
    <pointLight position={[-4,4,-3]} color="#16b8b0" intensity={22} distance={11}/>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.28,0]} receiveShadow><planeGeometry args={[18,10]}/><meshStandardMaterial color="#101d2b" roughness={.9}/></mesh>
    <gridHelper args={[18,36,'#294158','#17283b']} position={[0,-.265,0]}/>
    <Belt running={running} speed={speed}/><MovingParts running={running} speed={speed} defective={defective}/><Robot running={running}/><Scanner/>
    {machines.map(m=><Machine key={m.id} item={m} onSelect={onSelect} active={selected?.id===m.id} fault={fault}/>)}
    <mesh position={[5.25,.04,0]}><boxGeometry args={[.8,.15,2.5]}/><meshStandardMaterial color="#245b50" emissive="#0d6d5b" emissiveIntensity={.25}/></mesh>
    <mesh position={[5.25,.08,2.1]}><boxGeometry args={[.8,.18,1.5]}/><meshStandardMaterial color="#67313a" emissive="#8b2636" emissiveIntensity={.2}/></mesh>
    <ContactShadows position={[0,-.25,0]} opacity={.4} scale={18} blur={2.6}/>
    <Environment preset="warehouse"/>
  </>
}

export default function DigitalTwin() {
  const [running,setRunning]=useState(true), [speed,setSpeed]=useState(1), [defective,setDefective]=useState(true), [fault,setFault]=useState(false), [selected,setSelected]=useState(machines[2]), [reset,setReset]=useState(0)
  const [cameraMode,setCameraMode]=useState('orbit')
  const activeState = fault ? 'critical' : 'nominal'
  const kpis = useMemo(()=>[{label:'LINE OEE',value:fault?'71.4':'86.2',unit:'%'},{label:'THROUGHPUT',value:Math.round(42*speed),unit:'pcs/min'},{label:'FIRST PASS YIELD',value:defective?'97.8':'99.1',unit:'%'},{label:'LINE UTILIZATION',value:running?'92.4':'0.0',unit:'%'}],[fault,speed,defective,running])
  return <section className="digital-twin">
    <div className="twin-head"><div><div className="twin-kicker"><span/> SPATIAL OPERATIONS · LINE A</div><h2>Factory digital twin</h2><p>Interactive production cell · Select any station to inspect its telemetry</p></div><div className={'twin-live '+(fault?'fault':'')}><i/>{fault?'SIMULATED FAULT':'SIMULATION LIVE'}</div></div>
    <div className="twin-kpis">{kpis.map(k=><div key={k.label}><small>{k.label}</small><b>{k.value}<em>{k.unit}</em></b></div>)}</div>
    <div className="twin-stage">
      <div className="twin-stage-top"><span><i/> 3D FACILITY MODEL <b>·</b> AUTOMOTIVE / PRESS LINE 01</span><span>SCENE {String(reset+1).padStart(2,'0')} · {cameraMode.toUpperCase()} VIEW</span></div>
      <Canvas key={reset + cameraMode} shadows dpr={[1,1.6]} camera={{position:cameraMode === "top" ? [0,12,.01] : [8,6.4,9],fov:cameraMode === "top" ? 43 : 37}}>
        <Scene running={running} speed={speed} defective={defective} fault={fault} onSelect={setSelected} selected={selected}/>
        <OrbitControls makeDefault enableDamping dampingFactor={.08} minDistance={5} maxDistance={18} maxPolarAngle={Math.PI/2.05}/>
      </Canvas>
      <div className="twin-overlay twin-overlay-left"><span className="overlay-chip"><i className="ok-dot"/> 2 RUNNING</span><span className="overlay-chip"><i className="warn-dot"/> {fault?'1 CRITICAL':'1 WARNING'}</span><span className="overlay-chip"><i className="idle-dot"/> 1 STANDBY</span></div>
      <div className="twin-overlay twin-overlay-right"><button onClick={()=>setReset(v=>v+1)} title="Reset camera"><RotateCcw size={14}/></button><button onClick={()=>setCameraMode(v=>v==='orbit'?'top':'orbit')} title="Toggle camera view"><Camera size={14}/></button></div>
      <div className="twin-overlay twin-overlay-bottom"><button className="play-control" onClick={()=>setRunning(v=>!v)}>{running?<Pause size={13}/>:<Play size={13}/>} {running?'PAUSE LINE':'RESUME LINE'}</button><label>SIM SPEED <select value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value="0.5">0.5×</option><option value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label><button onClick={()=>setDefective(v=>!v)} className={defective?'active-tool':''}><Zap size={13}/> {defective?'DEFECT ON':'DEFECT OFF'}</button><button onClick={()=>setFault(v=>!v)} className={fault?'danger-tool':''}><AlertTriangle size={13}/> {fault?'CLEAR FAULT':'TRIGGER FAULT'}</button></div>
    </div>
    <div className="twin-lower">
      <div className="station-list"><div className="twin-panel-title"><b>ASSET REGISTER</b><span>4 STATIONS</span></div>{machines.map(m=><button key={m.id} onClick={()=>setSelected(m)} className={selected.id===m.id?'selected':''}><i style={{background:fault&&m.id==='CV-03'?'#ef686d':statusColor[m.state]}}/><span><b>{m.name}</b><small>{m.id} · {m.state.toUpperCase()}</small></span><em>›</em></button>)}</div>
      <div className="asset-detail"><div className="twin-panel-title"><b>ASSET TELEMETRY</b><span>{selected.id} · LIVE SIMULATION</span></div><div className="asset-name"><div><small>SELECTED EQUIPMENT</small><h3>{selected.name}</h3></div><span className={'asset-state '+(fault&&selected.id==='CV-03'?'critical':selected.state)}>{fault&&selected.id==='CV-03'?'CRITICAL':selected.state.toUpperCase()}</span></div><div className="telemetry-grid"><div><Activity/><small>TEMPERATURE</small><b>{selected.temp}</b></div><div><Gauge/><small>VIBRATION</small><b>{selected.vibration}</b></div><div><Zap/><small>MOTOR LOAD</small><b>{selected.load}</b></div><div><RotateCcw/><small>OPERATING HOURS</small><b>{selected.hours}</b></div></div><div className="asset-foot"><span>MAINTENANCE CONDITION</span><b>{fault&&selected.id==='CV-03'?'Inspection required':'Within operating envelope'}</b></div></div>
    </div>
    <div className="twin-disclaimer">SIMULATED DIGITAL TWIN · Telemetry, throughput and machine states are demo values. No physical PLC, robot or production equipment is connected.</div>
  </section>
}
