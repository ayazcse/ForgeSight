import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Environment, Html, OrbitControls } from '@react-three/drei'
import { Activity, AlertTriangle, Camera, Gauge, Pause, Play, RotateCcw, Zap, Maximize, Bell, CheckCircle2, Minimize2 } from 'lucide-react'
import * as THREE from 'three'
import './DigitalTwin.css'
import ProductOperations from './ProductOperations'
import MachineControlDesk from './MachineControlDesk'
import FactoryCommandCentre from './FactoryCommandCentre'
import ShiftOperations from './ShiftOperations'
import PlantAnalytics from './PlantAnalytics'
import AgentCommandCentre from './AgentCommandCentre'
import PerformanceOverview from './PerformanceOverview'

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

const machines = [
  { id: 'RB-02', name: 'Body-in-white robotic welding', short: 'BODY WELDING', state: 'running', temp: '48.6 °C', vibration: '1.4 mm/s', load: '58%', hours: '926 h', position: [-5.1, 0, -1.62] },
  { id: 'CV-03', name: 'Paint shop & surface inspection', short: 'PAINT + VISION', state: 'warning', temp: '51.8 °C', vibration: '3.8 mm/s', load: '91%', hours: '2,106 h', position: [-1.7, 0, -1.62] },
  { id: 'ST-01', name: 'Powertrain marriage & assembly', short: 'POWERTRAIN ASSEMBLY', state: 'running', temp: '64.2 °C', vibration: '2.1 mm/s', load: '72%', hours: '1,842 h', position: [1.7, 0, -1.62] },
  { id: 'QG-04', name: 'Final vehicle quality gate', short: 'FINAL QUALITY GATE', state: 'standby', temp: '39.1 °C', vibration: '0.8 mm/s', load: '12%', hours: '612 h', position: [5.1, 0, -1.62] },
]
const statusColor = { running: '#35d6a1', warning: '#f2b85f', critical: '#f16d70', standby: '#7890a8' }
const metal = { color: '#aebdca', metalness: .82, roughness: .26 }
const darkMetal = { color: '#26394b', metalness: .8, roughness: .3 }

function Box({ position, size, color = '#71879a', metalness = .65, roughness = .32, castShadow = true, ...props }) {
  return <mesh position={position} castShadow={castShadow} receiveShadow {...props}><boxGeometry args={size}/><meshStandardMaterial color={color} metalness={metalness} roughness={roughness}/></mesh>
}
function Bolt({ position, color = '#d7e2ea' }) {
  return <mesh position={position} castShadow><cylinderGeometry args={[.035,.035,.018,12]}/><meshStandardMaterial color={color} metalness={.9} roughness={.2}/></mesh>
}
function Machine({ item, onSelect, active, fault, speed, running, defective, onBoxStatus }) {
  const pulse = useRef()
  useFrame(({ clock }) => { if (pulse.current) pulse.current.material.emissiveIntensity = .45 + Math.sin(clock.elapsedTime * 3) * .22 })
  const color = fault && item.id === 'CV-03' ? '#ef686d' : statusColor[item.state]
  const press = item.id === 'ST-01', robot = item.id === 'RB-02', vision = item.id === 'CV-03', reject = item.id === 'QG-04'
  return <group position={item.position} scale={1.14} onClick={(e) => { e.stopPropagation(); onSelect(item) }}>
    {active && <mesh position={[0,.255,0]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[1.1,1.2,48]}/><meshBasicMaterial color="#3fe0ce" transparent opacity={.95} side={THREE.DoubleSide}/></mesh>}
    <Box position={[0,.12,0]} size={[1.9,.24,1.72]} color="#26394c"/>
    <Box position={[-.78,.72,0]} size={[.18,1.08,1.35]} color="#657b8e"/>
    <Box position={[.78,.72,0]} size={[.18,1.08,1.35]} color="#657b8e"/>
    <Box position={[0,1.28,-.67]} size={[1.72,.18,.18]} color="#8799a9"/>
    <Box position={[0,1.28,.67]} size={[1.72,.18,.18]} color="#8799a9"/>
    {press && <>
      <Box position={[-.72,1.25,0]} size={[.16,2.05,.16]} color="#c0ccd5"/>
      <Box position={[.72,1.25,0]} size={[.16,2.05,.16]} color="#c0ccd5"/>
      <Box position={[0,2.28,0]} size={[1.7,.2,1.35]} color="#526b7e"/>
      <Box position={[0,1.88,0]} size={[1.15,.34,.9]} color="#d5a047"/>
      <Box position={[0,1.64,.05]} size={[.78,.22,.62]} color="#26394c"/>
      <mesh position={[0,1.67,.38]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.19,.19,.1,24]}/><meshStandardMaterial color="#aebdca" metalness={.85}/></mesh>
      {[-.38,.38].map(x=><mesh key={x} position={[x,1.68,.38]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.12,.12,.18,20]}/><meshStandardMaterial color="#d6e0e8" metalness={.9}/></mesh>)}
      <Box position={[0,.42,0]} size={[1.25,.12,.95]} color="#e3a33f"/>
      <Box position={[0,.2,0]} size={[1.5,.12,1.15]} color="#26394c"/>
      <Html position={[0,2.48,.74]} center distanceFactor={7} style={{pointerEvents:'none'}}><div className="twin-machine-logo">ENGINE MARRIAGE CELL</div></Html>
    </>}
    {robot && <>
      <mesh position={[0,.34,0]} castShadow><cylinderGeometry args={[.5,.56,.35,32]}/><meshStandardMaterial color="#e3a33f" metalness={.75} roughness={.25}/></mesh>
      <Box position={[0,.58,0]} size={[.82,.12,.82]} color="#26394b"/>
      <Box position={[-.62,-.23,.95]} size={[.92,.1,.82]} color="#33495c"/><Box position={[-.62,-.17,.95]} size={[.82,.025,.72]} color="#d5a047"/><RobotArm speed={speed} running={running}/>
      <Box position={[0,1.75,0]} size={[1.15,.22,1.05]} color="#60778a"/>
      <Box position={[0,1.89,0]} size={[.8,.08,.75]} color="#d5a047"/>
      <Box position={[0,1.04,.52]} size={[.52,.36,.04]} color="#101d2a" metalness={.2}/>
      <mesh position={[0,1.04,.55]}><circleGeometry args={[.11,24]}/><meshBasicMaterial color="#42d9d0"/></mesh>
    </>}
    {vision && <>
      <Box position={[-.65,1.15,0]} size={[.15,1.9,.18]} color="#9aaab7"/>
      <Box position={[.65,1.15,0]} size={[.15,1.9,.18]} color="#9aaab7"/>
      <Box position={[0,2.08,0]} size={[1.42,.18,1.35]} color="#c0ccd5"/>
      <Box position={[0,1.88,.1]} size={[.86,.16,.75]} color="#26394b"/>
      <Box position={[0,1.45,.55]} size={[.7,.46,.035]} color="#0b1927" metalness={.15}/>
      <Box position={[0,1.42,.59]} size={[.28,.08,.015]} color="#36d9d1" metalness={.1}/>
      <mesh position={[0,.72,.05]}><cylinderGeometry args={[.08,.08,.35,20]}/><meshBasicMaterial color="#34d9d1"/></mesh>
      <Box position={[.86,.88,.12]} size={[.48,.12,.18]} color="#d5a047"/>
      <Box position={[.98,.7,.12]} size={[.12,.38,.12]} color="#d5a047"/>
      <mesh position={[.98,.52,.12]} rotation={[0,0,-.35]}><boxGeometry args={[.48,.07,.1]}/><meshStandardMaterial color="#e3a33f" metalness={.7}/></mesh>
      <mesh position={[0,1.18,.42]}><sphereGeometry args={[.075,16,16]}/><meshBasicMaterial color="#ff5964"/></mesh>
      <pointLight position={[0,1.15,.4]} color="#27e2df" intensity={4.5} distance={2.4}/>
      <mesh position={[0,.52,.02]}><boxGeometry args={[.82,.025,.72]}/><meshBasicMaterial color="#2ce6e0" transparent opacity={.42}/></mesh>
    </>}
    {reject && <>
      <Box position={[-.55,1.05,0]} size={[.14,1.7,.16]} color="#a9b8c5"/>
      <Box position={[.55,1.05,0]} size={[.14,1.7,.16]} color="#a9b8c5"/>
      <Box position={[0,1.9,0]} size={[1.25,.18,1.28]} color="#becbd4"/>
      <Box position={[0,1.62,.05]} size={[.92,.25,.82]} color="#344b5e"/>
      <Box position={[0,1.24,.49]} size={[.65,.34,.06]} color="#111e2a"/>
      <Box position={[0,.78,.15]} size={[.13,.6,.13]} color="#d7a13e"/>
      <Box position={[0,.48,.15]} size={[.58,.12,.42]} color="#d7a13e"/>
      <Box position={[0,2.1,.72]} size={[.62,.12,.04]} color="#e4b247"/>
    </>}
    {robot && <group>
      <Box position={[-.05,2.62,0]} size={[1.75,.12,.18]} color="#8195a6"/>
      {[-.58,.58].map((z,i)=><group key={z} position={[i === 0 ? -.62 : .62,1.08,z]}>
        <mesh><cylinderGeometry args={[.19,.23,.2,24]}/><meshStandardMaterial color="#d99d3d" metalness={.8}/></mesh>
        <mesh position={[i === 0 ? .2 : -.2,.35,0]} rotation={[0,0,i === 0 ? -.42 : .42]}><boxGeometry args={[.16,.72,.16]}/><meshStandardMaterial color="#e4ad48" metalness={.72}/></mesh>
        <mesh position={[i === 0 ? .39 : -.39,.68,0]}><sphereGeometry args={[.12,16,16]}/><meshStandardMaterial color="#526b7e" metalness={.9}/></mesh>
        <mesh position={[i === 0 ? .5 : -.5,.55,0]}><boxGeometry args={[.1,.25,.12]}/><meshStandardMaterial color="#aebdca" metalness={.85}/></mesh>
        <pointLight position={[i === 0 ? .52 : -.52,.42,0]} color="#ffb64c" intensity={.7} distance={.8}/>
      </group>)}
    </group>}
    {vision && <group>
      <Box position={[0,1.35,-.48]} size={[1.55,2.35,.12]} color="#526b7e"/>
      <Box position={[0,2.56,0]} size={[1.7,.16,1.55]} color="#b9c7d2"/>
      <Box position={[-.78,1.38,0]} size={[.1,2.25,1.5]} color="#71879a"/>
      <Box position={[.78,1.38,0]} size={[.1,2.25,1.5]} color="#71879a"/>
      {[-.48,-.16,.16,.48].map(x=><group key={x}>
        <mesh position={[x,2.43,.28]}><cylinderGeometry args={[.055,.055,.35,16]}/><meshStandardMaterial color="#8ea1b0" metalness={.8}/></mesh>
        <mesh position={[x,2.23,.28]}><coneGeometry args={[.09,.16,16]}/><meshStandardMaterial color="#37d5cf" emissive="#0a6c68" emissiveIntensity={.4}/></mesh>
      </group>)}
      <Box position={[0,.18,.62]} size={[1.55,.08,.08]} color="#35cfc5"/>
      <Html position={[0,2.72,.78]} center distanceFactor={8} style={{pointerEvents:'none'}}><div className="twin-machine-logo">PAINT BOOTH · VISION SCAN</div></Html>
    </group>}
    {press && <group>
      <Box position={[0,.72,-.48]} size={[1.25,.12,.55]} color="#d49a39"/>
      <Box position={[0,1.05,-.48]} size={[.72,.48,.42]} color="#566d80" metalness={.78}/>
      <mesh position={[0,1.34,-.48]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.2,.2,.48,28]}/><meshStandardMaterial color="#aebdca" metalness={.9}/></mesh>
      {[-.24,.24].map(x=><mesh key={x} position={[x,.82,-.48]}><cylinderGeometry args={[.08,.08,.25,16]}/><meshStandardMaterial color="#d5a047" metalness={.85}/></mesh>)}
      <Box position={[0,.52,.72]} size={[1.35,.08,.16]} color="#26394c"/>
      <Html position={[0,2.72,.76]} center distanceFactor={8} style={{pointerEvents:'none'}}><div className="twin-machine-logo">POWERTRAIN · ENGINE MARRIAGE</div></Html>
    </group>}
    {reject && <group>
      <Box position={[-.62,1.35,0]} size={[.13,2.65,.16]} color="#b6c5d0"/>
      <Box position={[.62,1.35,0]} size={[.13,2.65,.16]} color="#b6c5d0"/>
      <Box position={[0,2.67,0]} size={[1.35,.16,.2]} color="#526b7e"/>
      <Box position={[0,2.48,.18]} size={[.9,.12,.06]} color="#1b3347"/>
      {[-.45,0,.45].map(x=><mesh key={x} position={[x,2.35,.25]}><sphereGeometry args={[.07,16,16]}/><meshBasicMaterial color="#35d8d0"/></mesh>)}
      {[-.42,.42].map(x=><mesh key={x} position={[x,.3,.35]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.13,.13,.72,20]}/><meshStandardMaterial color="#657d90" metalness={.86}/></mesh>)}
      <Html position={[0,2.92,.4]} center distanceFactor={8} style={{pointerEvents:'none'}}><div className="twin-machine-logo">END-OF-LINE · 360° INSPECTION</div></Html>
    </group>}
    <Box position={[0,.28,.88]} size={[1.08,.08,.05]} color="#172b3b"/>
    <mesh ref={pulse} position={[.66,1.55,.62]}><sphereGeometry args={[.075,16,16]}/><meshStandardMaterial color={color} emissive={color} emissiveIntensity={.6}/></mesh>
    <mesh position={[-.66,1.56,.62]}><boxGeometry args={[.16,.35,.035]}/><meshStandardMaterial color="#142333" metalness={.5}/></mesh>
    <mesh position={[0,2.18,0]}><cylinderGeometry args={[.045,.045,.48,12]}/><meshStandardMaterial color="#71879a" metalness={.8}/></mesh>
    <mesh position={[0,2.45,0]}><sphereGeometry args={[.085,16,16]}/><meshStandardMaterial color={color} emissive={color} emissiveIntensity={.65}/></mesh>
    <Html position={[0,2.98,0]} center distanceFactor={9} style={{pointerEvents:'none'}}><div className="twin-machine-tag"><i style={{background:color}}/>{item.id}<small>{item.short}</small></div></Html>
  </group>
}

function VehicleBody({ paint = '#c8d5df', ev = false }) {
  const glass = '#17364a'
  return <group>
    <mesh position={[0,0,0]} castShadow><boxGeometry args={[1.42,.2,.62]}/><meshPhysicalMaterial color={paint} metalness={.72} roughness={.22} clearcoat={1}/></mesh>
    <mesh position={[.34,.075,0]} castShadow><boxGeometry args={[.48,.18,.64]}/><meshPhysicalMaterial color={paint} metalness={.7} roughness={.2} clearcoat={1}/></mesh>
    <mesh position={[-.48,.07,0]} castShadow><boxGeometry args={[.36,.17,.63]}/><meshPhysicalMaterial color={paint} metalness={.7} roughness={.2} clearcoat={1}/></mesh>
    <mesh position={[-.06,.235,0]} castShadow><boxGeometry args={[.7,.29,.49]}/><meshPhysicalMaterial color={paint} metalness={.65} roughness={.19} clearcoat={1}/></mesh>
    <mesh position={[-.06,.245,0]}><boxGeometry args={[.48,.025,.43]}/><meshStandardMaterial color="#25394b" metalness={.65} roughness={.24}/></mesh>
    <mesh position={[.305,.25,0]} rotation={[0,0,-.48]}><boxGeometry args={[.035,.27,.45]}/><meshPhysicalMaterial color={glass} metalness={.25} roughness={.12} transparent opacity={.94}/></mesh>
    <mesh position={[-.43,.25,0]} rotation={[0,0,.48]}><boxGeometry args={[.035,.27,.45]}/><meshPhysicalMaterial color={glass} metalness={.25} roughness={.12} transparent opacity={.94}/></mesh>
    {[-.06,.17].map(x=>[-.252,.252].map(z=><mesh key={x+':'+z} position={[x,.245,z]}><boxGeometry args={[.18,.17,.012]}/><meshPhysicalMaterial color={glass} metalness={.25} roughness={.1} transparent opacity={.96}/></mesh>))}
    {[-.22,.22].map(z=><group key={z}>
      <mesh position={[.715,.015,z]}><boxGeometry args={[.018,.075,.12]}/><meshBasicMaterial color="#eaf8ff"/></mesh>
      <mesh position={[-.715,.015,z]}><boxGeometry args={[.018,.07,.12]}/><meshBasicMaterial color="#f45f63"/></mesh>
    </group>)}
    <mesh position={[.73,-.055,0]}><boxGeometry args={[.025,.06,.36]}/><meshStandardMaterial color="#26394b" metalness={.8}/></mesh>
    <mesh position={[-.73,-.055,0]}><boxGeometry args={[.025,.06,.36]}/><meshStandardMaterial color="#26394b" metalness={.8}/></mesh>
    {[-.43,.43].flatMap(x=>[-.325,.325].map(z=><group key={x+':'+z} position={[x,-.105,z]} rotation={[Math.PI/2,0,0]}>
      <mesh castShadow><cylinderGeometry args={[.145,.145,.085,28]}/><meshStandardMaterial color="#101820" roughness={.9}/></mesh>
      <mesh position={[0,0,.047]}><cylinderGeometry args={[.078,.078,.09,24]}/><meshStandardMaterial color="#b9c8d2" metalness={.95} roughness={.18}/></mesh>
      <mesh position={[0,0,.096]}><cylinderGeometry args={[.026,.026,.012,16]}/><meshStandardMaterial color="#526b7e" metalness={.9}/></mesh>
    </group>))}
    {[-.29,.29].map(z=><mesh key={z} position={[0,-.035,z]}><boxGeometry args={[.78,.055,.025]}/><meshStandardMaterial color="#647e91" metalness={.8}/></mesh>)}
    {/* Sculpted hood, tailgate, side doors, mirrors and exterior trim */}
    <mesh position={[.49,.112,0]}><boxGeometry args={[.32,.018,.54]}/><meshStandardMaterial color={paint} metalness={.82} roughness={.2}/></mesh>
    <mesh position={[-.57,.112,0]}><boxGeometry args={[.22,.018,.54]}/><meshStandardMaterial color={paint} metalness={.82} roughness={.2}/></mesh>
    {[-.18,.18].map(x=>[-.322,.322].map(z=><group key={x+':'+z}>
      <mesh position={[x,.08,z]}><boxGeometry args={[.34,.012,.012]}/><meshStandardMaterial color="#7890a1" metalness={.9}/></mesh>
      <mesh position={[x+.08,.19,z*1.02]}><boxGeometry args={[.1,.035,.055]}/><meshStandardMaterial color="#d9e2e9" metalness={.92}/></mesh>
    </group>))}
    {[-.24,.24].map(z=><group key={z}>
      <mesh position={[.36,.18,z*1.52]} rotation={[0,0,-.12]}><boxGeometry args={[.12,.07,.13]}/><meshStandardMaterial color={paint} metalness={.8}/></mesh>
      <mesh position={[.38,.19,z*1.52]}><boxGeometry args={[.08,.04,.012]}/><meshStandardMaterial color={glass} metalness={.6}/></mesh>
      <mesh position={[.68,-.025,z*1.18]}><boxGeometry args={[.08,.07,.04]}/><meshStandardMaterial color="#26394b" metalness={.85}/></mesh>
    </group>)}
    <mesh position={[.744,-.045,0]}><boxGeometry args={[.018,.12,.3]}/><meshStandardMaterial color="#26394b" metalness={.85}/></mesh>
    <mesh position={[-.744,-.045,0]}><boxGeometry args={[.018,.12,.3]}/><meshStandardMaterial color="#26394b" metalness={.85}/></mesh>
    {[-.19,.19].map(z=><mesh key={z} position={[.756,-.02,z]}><boxGeometry args={[.012,.045,.09]}/><meshBasicMaterial color="#d8f2ff"/></mesh>)}
    <mesh position={[0,-.13,0]}><boxGeometry args={[1.12,.08,.48]}/><meshStandardMaterial color="#243747" metalness={.8}/></mesh>
    {ev && <mesh position={[-.08,.12,0]}><boxGeometry args={[.42,.035,.34]}/><meshStandardMaterial color="#3ed6c5" emissive="#0d665f" emissiveIntensity={.35}/></mesh>}
  </group>
}
function RobotArm({speed=1,running=true}) {
  const elapsed=useRef(0)
  const upperLink=useRef(), lowerLink=useRef(), elbowJoint=useRef(), wrist=useRef(), gripper=useRef()
  const start = useMemo(()=>new THREE.Vector3(0,1.18,0),[])
  const elbow = useMemo(()=>new THREE.Vector3(),[])
  const end = useMemo(()=>new THREE.Vector3(),[])
  const up = useMemo(()=>new THREE.Vector3(0,1,0),[])
  const placeLink = (ref,a,b) => {
    if(!ref.current)return
    const direction=b.clone().sub(a)
    ref.current.position.copy(a).add(b).multiplyScalar(.5)
    ref.current.quaternion.setFromUnitVectors(up,direction.clone().normalize())
    ref.current.scale.y=direction.length()
  }
  useFrame((_,delta)=>{
    if(running) elapsed.current += Math.min(delta,.05)*speed
    const cycleDuration=8.5
    const phase=elapsed.current%cycleDuration
    const mix=(a,b,t)=>THREE.MathUtils.lerp(a,b,THREE.MathUtils.clamp(t,0,1))
    let x=-.62,y=1.35,z=.95
    if(phase<1){x=-.62;y=1.35;z=.95}
    else if(phase<1.55){const t=(phase-1)/.55;y=mix(1.35,-.397,t)}
    else if(phase<2.05){y=-.397}
    else if(phase<3.05){const t=(phase-2.05)/1;y=mix(-.397,.25,t)}
    else if(phase<4.55){const t=(phase-3.05)/1.5;x=mix(-.62,1.15,t);y=.15;z=mix(.95,1.55,t)}
    else if(phase<5.35){x=1.15;y=.25;z=1.55}
    else if(phase<5.9){x=1.15;y=.15;z=1.55}
    else if(phase<7.05){const t=(phase-5.9)/1.15;x=mix(1.15,-.62,t);y=mix(.25,1.35,t);z=mix(1.55,.95,t)}
    else {x=-.62;y=1.35;z=.95}
    end.set(x,y,z)
    elbow.set(x*.46,1.48,z*.42)
    placeLink(upperLink,start,elbow)
    placeLink(lowerLink,elbow,end)
    if(elbowJoint.current)elbowJoint.current.position.copy(elbow)
    if(wrist.current){wrist.current.position.copy(end);wrist.current.rotation.x=.12}
    if(gripper.current){
      gripper.current.position.copy(end)
      const open=phase<1.55||phase>=5.35
      const spread=open ? .17 : .085
      gripper.current.children[0].position.x=-spread
      gripper.current.children[1].position.x=spread
    }
  })
  return <group position={[0,.72,0]}>
    <mesh position={[0,.12,0]} castShadow><cylinderGeometry args={[.34,.42,.22,32]}/><meshStandardMaterial color="#d99a35" metalness={.78} roughness={.25}/></mesh>
    <mesh position={[0,.28,0]} castShadow><cylinderGeometry args={[.22,.26,.16,24]}/><meshStandardMaterial color="#40596e" metalness={.86}/></mesh>
    <mesh ref={upperLink} castShadow><boxGeometry args={[.27,1,.3]}/><meshStandardMaterial color="#e7a83f" metalness={.76} roughness={.24}/></mesh>
    <mesh ref={elbowJoint} castShadow><sphereGeometry args={[.19,24,24]}/><meshStandardMaterial color="#40596e" metalness={.9}/></mesh>
    <mesh ref={lowerLink} castShadow><boxGeometry args={[.22,1,.25]}/><meshStandardMaterial color="#e7a83f" metalness={.76} roughness={.24}/></mesh>
    <mesh ref={wrist} castShadow><sphereGeometry args={[.13,20,20]}/><meshStandardMaterial color="#d5dfe6" metalness={.88}/></mesh>
    <group ref={gripper}>
      <mesh position={[-.17,-.13,0]} castShadow><boxGeometry args={[.09,.28,.12]}/><meshStandardMaterial color="#d9e3eb" metalness={.86}/></mesh>
      <mesh position={[.17,-.13,0]} castShadow><boxGeometry args={[.09,.28,.12]}/><meshStandardMaterial color="#d9e3eb" metalness={.86}/></mesh>
      <mesh position={[0,-.025,0]}><boxGeometry args={[.28,.08,.2]}/><meshStandardMaterial color="#344d62" metalness={.8}/></mesh>
    </group>
    <Html position={[.2,2.35,1.25]} center distanceFactor={8} style={{pointerEvents:'none'}}><div className="twin-machine-logo">ROBOTIC BODY-IN-WHITE · WELD CELL</div></Html>
  </group>
}

function VehicleFlow({running,speed,defective,onBoxStatus=()=>{}}) {
  // Ten vehicles are staged from the upstream queue through final inspection.
  const count=10
  const lineStart=-1.5
  const pitch=1.25
  const lineEnd=12.3
  const vehicles=useRef([])
  const tags=useRef([])
  useFrame((_,rawDelta)=>{
    const delta=Math.min(rawDelta,.05)
    vehicles.current.forEach((vehicle,index)=>{
      if(!vehicle)return
      const tag=tags.current[index]
      if(!vehicle.userData.initialized){
        vehicle.userData.initialized=true
        vehicle.userData.cycle=1
        vehicle.userData.defectiveAtPickup=defective&&(index%4===0)
        vehicle.userData.decided=false
        vehicle.userData.stage='BODY-IN-WHITE'
        vehicle.userData.status='BODY-IN-WHITE'
      }
      if(!vehicle.visible){
        vehicle.userData.wait=(vehicle.userData.wait||0)-delta
        if(vehicle.userData.wait<=0){
          vehicle.position.set(lineStart,.02,1.62)
          vehicle.visible=true
          vehicle.userData.cycle=(vehicle.userData.cycle||0)+1
          vehicle.userData.defectiveAtPickup=defective&&(index%4===0)
          vehicle.userData.decided=false
          vehicle.userData.stage='BODY-IN-WHITE'
          vehicle.userData.status='BODY-IN-WHITE'
        }
        return
      }
      if(!vehicle.userData.decided) vehicle.userData.defectiveAtPickup=defective&&(index%4===0)
      if(running) vehicle.position.x+=delta*.86*speed
      const x=vehicle.position.x
      const marks=[
        {at:3.4,stage:'PAINT & SURFACE SCAN'},
        {at:6.8,stage:'POWERTRAIN MARRIAGE'},
        {at:9.8,stage:'FINAL QUALITY GATE'}
      ]
      let stage='BODY-IN-WHITE'
      marks.forEach(mark=>{if(x>=mark.at)stage=mark.stage})
      if(!vehicle.userData.decided&&vehicle.userData.stage!==stage){
        vehicle.userData.stage=stage
        vehicle.userData.status=stage
      }
      if(x>=10.55&&!vehicle.userData.decided){
        vehicle.userData.decided=true
        vehicle.userData.status=vehicle.userData.defectiveAtPickup?'REWORK HOLD':'PASSED'
        vehicle.userData.stage=vehicle.userData.status
        onBoxStatus(vehicle.userData.status)
      }
      const rejected=vehicle.userData.status==='REWORK HOLD'
      vehicle.position.z=THREE.MathUtils.damp(vehicle.position.z,rejected?4.17:1.62,5,delta)
      if(tag){
        const status=vehicle.userData.status||'BODY-IN-WHITE'
        const label='CAR-'+String(index+1).padStart(2,'0')
        const tone=status==='REWORK HOLD'?'reject':status==='PASSED'?'pass':status==='FINAL QUALITY GATE'?'qc':'queued'
        if(tag.dataset.label!==label||tag.dataset.tone!==tone){
          tag.dataset.label=label
          tag.dataset.tone=tone
          tag.textContent=label
          tag.className='twin-part-label '+tone
        }
      }
      if(x>=lineEnd){
        vehicle.visible=false
        vehicle.userData.wait=.45
        if(!rejected)onBoxStatus('FINISHED VEHICLE')
      }
    })
  })
  return <group position={[-5.1,.72,-1.62]}>
    {Array.from({length:count},(_,index)=><group key={index} ref={node=>{vehicles.current[index]=node}} visible position={[lineStart+pitch*index,.02,1.62]} scale={.62}>
      <VehicleBody paint={['#dce6ee','#148eaa','#b5bec8','#a83e4d','#d5a04a'][index%5]} ev={index%3===1}/>
      <Html position={[0,.64,0]} center distanceFactor={12} style={{pointerEvents:'none'}}><div ref={node=>{tags.current[index]=node}} className="twin-part-label queued">CAR-{String(index+1).padStart(2,'0')}</div></Html>
    </group>)}
    <Html position={[-1.35,1.45,1.62]} center distanceFactor={10} style={{pointerEvents:'none'}}><div className="twin-machine-logo">UPSTREAM VEHICLE QUEUE · 10 UNITS</div></Html>
  </group>
}
function Conveyor({running,speed,defective}) {
  const rollers=useRef()
  useFrame((_,delta)=>{
    if(running&&rollers.current)rollers.current.children.forEach(r=>{r.rotation.x+=delta*speed*2.5})
  })
  return <group>
    <Box position={[0,.27,0]} size={[15.2,.3,1.58]} color="#33495c"/>
    <Box position={[0,.44,0]} size={[14.95,.08,1.32]} color="#121e2a" metalness={.75}/>
    <group ref={rollers}>{Array.from({length:50},(_,i)=><mesh key={i} position={[-7.2+i*.294,.45,0]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.09,.09,1.38,16]}/><meshStandardMaterial color="#93a4b2" metalness={.9} roughness={.2}/></mesh>)}</group>
    {[-.76,.76].map(z=><Box key={z} position={[0,.55,z]} size={[14.95,.18,.09]} color="#9baab6"/>)}
    {Array.from({length:13},(_,i)=><group key={i} position={[-6.9+i*1.15,-.05,0]}><Box position={[0,0,-.58]} size={[.12,.72,.12]} color="#536b7d"/><Box position={[0,0,.58]} size={[.12,.72,.12]} color="#536b7d"/><Box position={[0,-.34,0]} size={[.18,.08,1.35]} color="#263b4d"/></group>)}
    {/* Product is created only by the robotic arm at the pick station. */}
    <Box position={[5.0,.5,2.45]} size={[4.7,.035,.07]} color="#e6a84b" metalness={.2}/>
    <Box position={[6.25,.2,2.65]} size={[1.15,.12,1.25]} color="#a93645" metalness={.25}/>
    <Box position={[6.25,.48,2.65]} size={[.88,.48,.9]} color="#5c2934" metalness={.2}/>
    <Html position={[6.25,.88,2.65]} center distanceFactor={8} style={{pointerEvents:'none'}}><div className="twin-route-label reject">QUALITY HOLD</div></Html>
    <Box position={[6.5,.16,-.05]} size={[1.15,.16,1.32]} color="#147d68" metalness={.35}/>
    <Html position={[6.5,.62,-.05]} center distanceFactor={8} style={{pointerEvents:'none'}}><div className="twin-route-label pass">FINISHED VEHICLES</div></Html>
  </group>
}
function SafetyFence({side}) {
  return <group position={[0,0,side*3.55]}>
    {Array.from({length:15},(_,i)=><group key={i} position={[-7.0+i*.96,0,0]}>
      <Box position={[0,.72,0]} size={[.055,1.42,.055]} color="#e1b64b"/>
      <Box position={[0,1.38,0]} size={[.96,.045,.045]} color="#e1b64b"/>
      <Box position={[0,.08,0]} size={[.96,.045,.045]} color="#e1b64b"/>
    </group>)}
    {Array.from({length:14},(_,i)=><Box key={i} position={[-6.52+i*.96,.72,0]} size={[.88,1.12,.018]} color="#244457" metalness={.2} roughness={.55}/>)}
  </group>
}
function Scene({running,speed,defective,fault,onSelect,selected,onBoxStatus}) {
  return <>
    <color attach="background" args={['#071321']}/><fog attach="fog" args={['#071321',15,29]}/>
    <ambientLight intensity={.8}/><hemisphereLight args={['#d8edff','#152536',1.1]}/>
    <directionalLight position={[2,10,7]} intensity={2.6} castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048}/>
    <pointLight position={[-4,4,-3]} color="#13c6c4" intensity={22} distance={12}/>
    <pointLight position={[4,3,3]} color="#1688b8" intensity={12} distance={10}/>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.34,0]} receiveShadow><planeGeometry args={[22,15]}/><meshStandardMaterial color="#101d2b" roughness={.92}/></mesh>
    <gridHelper args={[22,44,'#28465d','#172b40']} position={[0,-.325,0]}/>
    <Box position={[0,-.17,0]} size={[19,.12,9.2]} color="#172d40"/>
    {[-8.6,8.6].flatMap(x=>[-4.15,4.15].map(z=><Box key={x+':'+z} position={[x,2.55,z]} size={[.22,5.1,.22]} color="#526b7e"/>))}
    <Box position={[0,5.15,-4.15]} size={[17.4,.18,.18]} color="#526b7e"/>
    <Box position={[0,5.15,4.15]} size={[17.4,.18,.18]} color="#526b7e"/>
    {[-6.8,-3.4,0,3.4,6.8].map((x,i)=><group key={x}>
      <Box position={[x,-.095,2.95]} size={[2.8,.025,.035]} color={i===1?'#d5a047':'#2d6674'}/>
      <Html position={[x,3.65,-3.25]} center distanceFactor={11} style={{pointerEvents:'none'}}><div className="twin-machine-logo">{['BODY SHOP','PAINT SHOP','POWERTRAIN','FINAL ASSEMBLY','QUALITY GATE'][i]}</div></Html>
    </group>)}
    <Box position={[0,4.85,0]} size={[17.2,.12,.12]} color="#344b5f"/>
    <Box position={[0,-.095,3.55]} size={[16.8,.035,.055]} color="#25c9d2" metalness={0.25}/>
    <Box position={[0,-.095,-3.55]} size={[16.8,.035,.055]} color="#25c9d2" metalness={0.25}/>
    <Conveyor running={running} speed={speed} defective={defective}/>
    <VehicleFlow running={running} speed={speed} defective={defective} onBoxStatus={onBoxStatus}/>
    <SafetyFence side={-1}/><SafetyFence side={1}/>
    {machines.map(m=><Machine key={m.id} item={m} onSelect={onSelect} active={selected?.id===m.id} fault={fault} speed={speed} running={running} defective={defective} onBoxStatus={onBoxStatus}/>)}
    <ContactShadows position={[0,-.31,0]} opacity={.48} scale={19} blur={2.8}/>
    <Environment preset="warehouse"/>
  </>
}
function HealthPanel({fault,selected,onSelect,telemetry=[]}) {
  const read = (metric, fallback) => {
    const sample=telemetry.find(item=>item.metric_name===metric)
    return sample ? Number(sample.value).toLocaleString(undefined,{maximumFractionDigits:2})+' '+sample.unit : fallback
  }
  const liveCount=['temperature_c','vibration_mm_s','motor_load_pct','operating_hours'].filter(metric=>telemetry.some(item=>item.metric_name===metric)).length
  const metrics = [
    { label: 'TEMPERATURE', value: read('temperature_c',selected.temp), icon: <Activity size={12}/> },
    { label: 'VIBRATION', value: read('vibration_mm_s',selected.vibration), icon: <Gauge size={12}/> },
    { label: 'MOTOR LOAD', value: read('motor_load_pct',selected.load), icon: <Zap size={12}/> },
    { label: 'OPERATING HOURS', value: read('operating_hours',selected.hours), icon: <RotateCcw size={12}/> },
  ]
  return <aside className="twin-health-panel" aria-label="Selected machine telemetry">
    <div className="health-panel-title"><b>Machine Health</b><small className="health-demo-label">{liveCount?`GATEWAY DATA · ${liveCount}/4`:`SIMULATED DATA`}</small></div>
    <div className="health-spark"><svg viewBox="0 0 190 42" aria-hidden="true"><polyline points="0,23 9,23 15,20 20,28 26,8 31,32 37,19 45,22 52,22 59,18 65,26 72,9 77,31 84,20 92,22 100,21 107,17 113,25 119,8 125,31 132,20 140,22 148,21 154,17 160,25 166,8 172,31 180,20 190,22"/></svg></div>
    <div className="health-score"><CheckCircle2 size={17}/><strong>{fault?'72.4':'99.1'}%</strong><small>{fault?'Simulated fault score':'Demo-only health score'}</small></div>
    <div className="health-divider"/>
    <div className="health-selected-asset">
      <div className="health-selected-heading"><small>SELECTED EQUIPMENT</small><b>{selected.id}</b></div>
      <h3>{selected.name}</h3>
      <div className="health-selected-grid">
        {metrics.map(metric=><div key={metric.label}><span>{metric.icon}{metric.label}</span><b>{metric.value}</b></div>)}
      </div>
      <small className="health-touch-hint">Tap or click a machine in the 3D scene to switch its details.</small>
    </div>
    <div className="health-divider"/>
    <b className="health-subtitle">Station status</b>
    {machines.map(m=><button type="button" className={'health-status '+(selected.id===m.id?'selected':'')} key={m.id} onClick={()=>onSelect(m)}>
      <span><i style={{background:fault&&m.id==='CV-03'?'#ef686d':statusColor[m.state]}}/>{m.id}</span>
      <em>{fault&&m.id==='CV-03'?'Critical':m.state==='running'?'Running':m.state==='warning'?'Warning':'Standby'}</em>
    </button>)}
  </aside>
}

function ScenarioLab() {
  const [defectRate,setDefectRate]=useState(4)
  const [lineSpeed,setLineSpeed]=useState(1)
  const [duration,setDuration]=useState(60)
  const planned=Math.round(42*lineSpeed*duration/60)
  const rejects=Math.round(planned*defectRate/100)
  const good=planned-rejects
  const delta=planned-Math.round(42*duration/60)
  return <section className="scenario-lab">
    <div className="scenario-heading"><div><span>ENGINEERING WORKSPACE</span><h3>What-if Scenario Lab</h3><p>Estimate production impact before changing line settings.</p></div><span className="scenario-badge">MODEL · ESTIMATE</span></div>
    <div className="scenario-controls">
      <label><span>Defect rate <b>{defectRate}%</b></span><input aria-label="Scenario defect rate" type="range" min="0" max="30" value={defectRate} onChange={e=>setDefectRate(Number(e.target.value))}/><small>0% · 30%</small></label>
      <label><span>Line speed <b>{lineSpeed.toFixed(1)}×</b></span><input aria-label="Scenario line speed" type="range" min="0.5" max="2" step="0.1" value={lineSpeed} onChange={e=>setLineSpeed(Number(e.target.value))}/><small>0.5× · 2.0×</small></label>
      <label><span>Run duration</span><select value={duration} onChange={e=>setDuration(Number(e.target.value))}><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option><option value="120">2 hours</option><option value="480">8 hours</option></select></label>
    </div>
    <div className="scenario-results">
      <div><small>ESTIMATED VEHICLES</small><b>{planned.toLocaleString()}</b><em>vehicles</em></div>
      <div><small>EXPECTED PASS</small><b className="scenario-good">{good.toLocaleString()}</b><em>vehicles</em></div>
      <div><small>QUALITY HOLD</small><b className="scenario-bad">{rejects.toLocaleString()}</b><em>{defectRate}% of vehicles</em></div>
      <div><small>VS BASELINE</small><b>{delta>=0?'+':''}{delta.toLocaleString()}</b><em>vehicles · {lineSpeed.toFixed(1)}× speed</em></div>
    </div>
    <div className="scenario-note">Planning estimate uses a illustrative baseline of 42 vehicles/hour at 1× speed. Not a live forecast; validate actual cycle time, yield and equipment limits.</div>
  </section>
}

function buildMaintenanceSnapshot(items, telemetry, fault) {
  const latest = new Map()
  telemetry.forEach(reading => {
    const key = reading.machine_id + ':' + reading.metric_name
    if (!latest.has(key)) latest.set(key, reading.value)
  })
  return items.map(machine => {
    const temperature = latest.get(machine.id + ':temperature_c') ?? Number.parseFloat(machine.temp)
    const vibration = latest.get(machine.id + ':vibration_mm_s') ?? Number.parseFloat(machine.vibration)
    const load = latest.get(machine.id + ':motor_load_pct') ?? Number.parseFloat(machine.load)
    const temperatureRisk = temperature >= 85 ? 35 : temperature >= 70 ? 18 : 0
    const vibrationRisk = vibration >= 7.1 ? 40 : vibration >= 4.5 ? 22 : 0
    const loadRisk = load >= 97 ? 25 : load >= 90 ? 12 : 0
    const faultRisk = fault && machine.id === 'CV-03' ? 25 : 0
    const score = Math.max(0, 100 - temperatureRisk - vibrationRisk - loadRisk - faultRisk)
    const level = score < 50 ? 'CRITICAL' : score < 80 ? 'ATTENTION' : 'HEALTHY'
    const reasons = []
    if (temperatureRisk) reasons.push('Temperature elevated')
    if (vibrationRisk) reasons.push('Vibration elevated')
    if (loadRisk) reasons.push('Motor load elevated')
    if (faultRisk) reasons.push('Simulated fault active')
    return { ...machine, temperature, vibration, load, score, level, reasons }
  })
}

function MaintenanceIntelligence({ items, telemetry, fault }) {
  const snapshot = useMemo(() => buildMaintenanceSnapshot(items, telemetry, fault), [items, telemetry, fault])
  const attention = snapshot.filter(item => item.level !== 'HEALTHY')
  return <section className="maintenance-intelligence">
    <div className="maintenance-heading">
      <div><span>ASSET RELIABILITY · RULE-BASED ANALYSIS</span><h3>Maintenance intelligence</h3><p>Condition indicators from available sensor readings and demo baselines.</p></div>
      <b>{attention.length} ASSETS NEED ATTENTION</b>
    </div>
    <div className="maintenance-grid">
      {snapshot.map(item => <article className={'maintenance-card '+item.level.toLowerCase()} key={item.id}>
        <div className="maintenance-card-top"><b>{item.id}</b><span>{item.level}</span></div>
        <div className="maintenance-score"><strong>{item.score}</strong><small>/ 100 health score</small></div>
        <div className="maintenance-meter"><i style={{width:item.score+'%'}}/></div>
        <div className="maintenance-readings"><span>{item.temperature.toFixed(1)} °C</span><span>{item.vibration.toFixed(1)} mm/s</span><span>{item.load.toFixed(0)}% load</span></div>
        <p>{item.reasons.length ? item.reasons.join(' · ') : 'No threshold breach detected'}</p>
        <div className="maintenance-action">{item.level === 'CRITICAL' ? 'ACTION · Inspect asset and follow site lockout procedure' : item.level === 'ATTENTION' ? 'ACTION · Schedule condition check' : 'ACTION · Continue routine monitoring'}</div>
        <small className="maintenance-source">{telemetry.some(reading => reading.machine_id === item.id) ? 'GATEWAY SENSOR DATA' : 'SIMULATED BASELINE'}</small>
      </article>)}
    </div>
    <div className="maintenance-footnote">Rule-based condition screening only — not a trained failure-prediction model, safety alarm or maintenance instruction. Confirm findings with qualified personnel.</div>
  </section>
}


function TelemetryHistory({ accessToken, machineId }) {
 const [history,setHistory]=useState({}),[state,setState]=useState('waiting')
 useEffect(()=>{let active=true;if(!accessToken){setHistory({});setState('demo');return()=>{active=false}}
 const load=async()=>{try{const metrics=['temperature_c','vibration_mm_s','motor_load_pct'];const responses=await Promise.all(metrics.map(metric=>fetch(API+'/api/v1/telemetry/history?machine_id='+encodeURIComponent(machineId)+'&metric_name='+metric+'&limit=60',{headers:{Authorization:'Bearer '+accessToken}}).then(r=>{if(!r.ok)throw Error();return r.json()})));if(active){const next=Object.fromEntries(metrics.map((m,i)=>[m,responses[i].items||[]]));setHistory(next);setState(metrics.some(m=>next[m].length)?'gateway':'empty')}}catch{if(active)setState('unavailable')}}
 load();const timer=window.setInterval(load,30000);return()=>{active=false;window.clearInterval(timer)}
 },[accessToken,machineId])
 const charts=[{key:'temperature_c',label:'TEMPERATURE',unit:'°C',color:'#f2b85f'},{key:'vibration_mm_s',label:'VIBRATION',unit:'mm/s',color:'#63d7cc'},{key:'motor_load_pct',label:'MOTOR LOAD',unit:'%',color:'#82a9f4'}]
 return <section className="telemetry-history"><div className="history-heading"><div><span>CONNECTED SENSOR DATA</span><h3>Historical telemetry trends</h3><p>{machineId} · latest 60 readings · refreshes every 30 seconds</p></div><b className={'history-state '+state}>{state==='gateway'?'GATEWAY HISTORY':state==='empty'?'NO SENSOR HISTORY':state==='unavailable'?'API UNAVAILABLE':state==='demo'?'DEMO MODE':'LOADING'}</b></div>
 {state==='gateway'?<div className="history-grid">{charts.map(chart=>{const values=(history[chart.key]||[]).map(p=>Number(p.value)).filter(Number.isFinite);const min=values.length?Math.min(...values):0,max=values.length?Math.max(...values):1,span=max-min||1;const coords=values.map((v,i)=>[8+i/Math.max(1,values.length-1)*284,68-(v-min)/span*52]);const line=coords.map(p=>p.join(',')).join(' ');return <article className="history-chart" key={chart.key}><div><b>{chart.label}</b><strong>{values.length?values[values.length-1].toFixed(1)+' '+chart.unit:'—'}</strong></div>{values.length>1?<svg viewBox="0 0 300 82" role="img" aria-label={chart.label+' historical trend'}><line x1="8" y1="68" x2="292" y2="68" stroke="#29445a"/><polyline points={line} fill="none" stroke={chart.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/><circle cx={coords[coords.length-1][0]} cy={coords[coords.length-1][1]} r="3.5" fill={chart.color}/></svg>:<div className="history-empty">Need at least 2 gateway readings</div>}<small>{values.length} readings · range {values.length?min.toFixed(1)+'–'+max.toFixed(1)+' '+chart.unit:'not available'}</small></article>})}</div>:<div className="history-placeholder">{state==='empty'?'No gateway readings recorded for this asset yet. Connect a gateway and send repeated sensor events to build trend history.':state==='demo'?'Historical charts appear when authenticated gateway sensor readings are connected. Demo baselines are not presented as historical data.':state==='unavailable'?'Could not load sensor history. Check the API connection and sign in again.':'Loading connected sensor history…'}</div>}
 <div className="history-footnote">Trend charts use stored gateway readings only. They do not interpolate demo values or represent an ML prediction.</div></section>
}


function SmartAlertCentre({ telemetry, fault }) {
 const [acknowledged,setAcknowledged]=useState([])
 const alerts=useMemo(()=>{
  const latest=new Map()
  telemetry.forEach(item=>{const key=item.machine_id+'|'+item.metric_name;const old=latest.get(key);if(!old||new Date(item.occurred_at)>new Date(old.occurred_at))latest.set(key,item)})
  const rules=[['temperature_c',70,85,'Temperature elevated','Temperature has crossed the operating watch threshold.'],['vibration_mm_s',4.5,7.1,'Vibration elevated','Vibration has crossed the condition-monitoring threshold.'],['motor_load_pct',90,97,'Motor load elevated','Motor load is above the normal watch threshold.']]
  const next=[]
  rules.forEach(([metric,warning,critical,label,description])=>{latest.forEach(item=>{if(item.metric_name===metric&&Number(item.value)>=warning){next.push({id:item.machine_id+'|'+metric,machine:item.machine_id,metric,value:Number(item.value),unit:item.unit,severity:Number(item.value)>=critical?'CRITICAL':'WARNING',title:label,description,time:item.occurred_at,source:'GATEWAY'})}})})
  if(fault)next.push({id:'SIMULATED|CV-03',machine:'CV-03',metric:'simulated_fault',value:null,unit:'',severity:'CRITICAL',title:'Vision station simulated fault',description:'A fault has been manually activated in the digital-twin simulation.',time:new Date().toISOString(),source:'SIMULATION'})
  return next.sort((a,b)=>(a.severity==='CRITICAL'?-1:1)-(b.severity==='CRITICAL'?-1:1)||new Date(b.time)-new Date(a.time))
 },[telemetry,fault])
 const active=alerts.filter(a=>!acknowledged.includes(a.id))
 const acknowledge=id=>setAcknowledged(items=>items.includes(id)?items:[...items,id])
 return <section className="smart-alert-centre">
  <div className="alert-centre-head"><div><span>OPERATIONS · EVENT MANAGEMENT</span><h3>Smart Alert Centre</h3><p>Threshold-based monitoring · gateway events and simulation faults</p></div><div className="alert-counts"><b>{active.length}</b><small>ACTIVE</small><b>{alerts.length}</b><small>TOTAL</small></div></div>
  <div className="alert-summary"><span><i className="critical-dot"/> {active.filter(a=>a.severity==='CRITICAL').length} CRITICAL</span><span><i className="warning-dot"/> {active.filter(a=>a.severity==='WARNING').length} WARNING</span><span><i className="ack-dot"/> {acknowledged.length} ACKNOWLEDGED</span></div>
  {alerts.length?<div className="alert-event-list">{alerts.map(alert=><article className={'alert-event '+alert.severity.toLowerCase()+(acknowledged.includes(alert.id)?' acknowledged':'')} key={alert.id}>
   <div className="alert-event-icon">{alert.severity==='CRITICAL'?'!':'▲'}</div><div className="alert-event-main"><div className="alert-event-meta"><b>{alert.severity}</b><span>{alert.machine}</span><span>{alert.source}</span></div><h4>{alert.title}</h4><p>{alert.description}</p><small>{alert.value===null?'Manual simulation event':alert.metric.replaceAll('_',' ').toUpperCase()+' · '+alert.value+' '+alert.unit} · {new Date(alert.time).toLocaleString()}</small></div>
   <div className="alert-event-action">{acknowledged.includes(alert.id)?<span>ACKNOWLEDGED</span>:<button onClick={()=>acknowledge(alert.id)}>ACKNOWLEDGE</button>}</div>
  </article>)}</div>:<div className="alert-empty"><b>All clear</b><span>No threshold breaches in the latest connected sensor readings. Simulate a fault to test a critical event.</span></div>}
  <div className="alert-disclaimer">Threshold alerts are rule-based operational indicators, not certified safety alarms. Acknowledgements are held in this browser session only; persistent audit history and external notifications are not enabled.</div>
 </section>
}

export default function DigitalTwin({accessToken=''}) {
  const [running,setRunning]=useState(true),[speed,setSpeed]=useState(1),[defective,setDefective]=useState(false),[boxStatus,setBoxStatus]=useState('WAITING FOR ROBOT'),[fault,setFault]=useState(false),[selected,setSelected]=useState(machines[0]),[reset,setReset]=useState(0),[cameraMode,setCameraMode]=useState('orbit'),[isFullscreen,setIsFullscreen]=useState(false)
  const sceneLayoutRef=useRef(null)
  const [telemetry,setTelemetry]=useState([])
  const [telemetryState,setTelemetryState]=useState('demo')
  useEffect(()=>{
    let active=true
    if(!accessToken){setTelemetry([]);setTelemetryState('demo');return ()=>{active=false}}
    const loadTelemetry=async()=>{
      try{
        const response=await fetch(API+'/api/v1/telemetry/latest?limit=100',{headers:{Authorization:'Bearer '+accessToken}})
        if(!response.ok)throw new Error('Telemetry unavailable')
        const data=await response.json()
        if(active){setTelemetry(data.items||[]);setTelemetryState(data.items?.length?'gateway':'waiting')}
      }catch{
        if(active)setTelemetryState('unavailable')
      }
    }
    loadTelemetry()
    const interval=window.setInterval(loadTelemetry,15000)
    return ()=>{active=false;window.clearInterval(interval)}
  },[accessToken])
  const selectedTelemetry=useMemo(()=>telemetry.filter(item=>item.machine_id===selected.id),[telemetry,selected.id])
  useEffect(()=>{
    const syncFullscreen=()=>setIsFullscreen(document.fullscreenElement===sceneLayoutRef.current)
    document.addEventListener('fullscreenchange',syncFullscreen)
    return ()=>document.removeEventListener('fullscreenchange',syncFullscreen)
  },[])
  const toggleFullscreen=async()=>{
    const scene=sceneLayoutRef.current
    if(!scene)return
    try{
      if(document.fullscreenElement===scene) await document.exitFullscreen()
      else if(isFullscreen) setIsFullscreen(false)
      else if(!document.fullscreenElement && scene.requestFullscreen) await scene.requestFullscreen({navigationUI:'hide'})
      else setIsFullscreen(true)
    }catch(error){
      console.warn('Native fullscreen unavailable; using immersive viewport mode.',error)
      setIsFullscreen(true)
    }
  }
  const kpis=useMemo(()=>[{label:'LINE OEE',value:fault?'71.4':'96.2',unit:'%'},{label:'THROUGHPUT',value:Math.round(42*speed),unit:'vehicles/hr'},{label:'FIRST PASS YIELD',value:defective?'97.8':'99.1',unit:'%'},{label:'LINE UTILIZATION',value:running?'92.4':'0.0',unit:'%'}],[fault,speed,defective,running])
  return <section className="digital-twin">
    <div className="twin-head"><div><div className="twin-kicker"><span/> AUTOMOTIVE MANUFACTURING · FINAL ASSEMBLY LINE A</div><h2>ForgeSight · Automotive Plant Digital Twin</h2><p>Body-in-white welding → paint & surface inspection → powertrain marriage → final vehicle quality gate</p></div><div className={'twin-live '+(fault?'fault':'')}><i/>{fault?'SIMULATED FAULT':'SIMULATION MODE'}</div></div>
    <div className={'twin-scene-layout '+(isFullscreen?'is-fullscreen':'')} ref={sceneLayoutRef}>
    <div className="twin-stage">
      <div className="twin-stage-top"><span><i/> 3D FACILITY MODEL <b>·</b> AUTOMOTIVE ASSEMBLY PLANT 01</span><span>SCENE {String(reset+1).padStart(2,'0')} · {cameraMode.toUpperCase()} VIEW</span></div>
      <div className="twin-touch-hint"><span className="touch-hint-pulse"/> SELECT A PRODUCTION CELL OR VEHICLE TO INSPECT</div>
      <Canvas key={reset+cameraMode} shadows dpr={[1,1.6]} camera={{position:cameraMode==='top'?[0,18,.01]:[12,8.2,13],fov:cameraMode==='top'?48:39}}>
        <Scene running={running} speed={speed} defective={defective} fault={fault} onSelect={setSelected} selected={selected} onBoxStatus={setBoxStatus}/>
        <OrbitControls makeDefault enableDamping dampingFactor={.08} minDistance={7} maxDistance={25} maxPolarAngle={Math.PI/2.04}/>
      </Canvas>
      <div className="twin-overlay twin-overlay-left"><span className="overlay-chip"><i className={running?'ok-dot':'idle-dot'}/> {running?'LINE RUNNING':'LINE PAUSED'}</span><span className="overlay-chip"><i className={fault?'warn-dot':'ok-dot'}/> {fault?'SIMULATED FAULT':'NO ACTIVE FAULT'}</span><span className="overlay-chip"><i className={defective?'warn-dot':'ok-dot'}/> {defective?'DEFECT SCENARIO ON':'QUALITY SCENARIO NORMAL'}</span></div>
      <div className="twin-overlay twin-overlay-right">
        <button onClick={()=>setReset(v=>v+1)} title="Reset camera" aria-label="Reset camera"><RotateCcw size={15}/></button>
        <button onClick={()=>setCameraMode(v=>v==='orbit'?'top':'orbit')} title="Toggle camera view" aria-label="Toggle camera view"><Camera size={15}/></button>
        <button onClick={()=>setReset(v=>v+1)} title="Reframe scene" aria-label="Reframe scene"><Maximize size={15}/></button>
        <button className="fullscreen-control" onClick={toggleFullscreen} title={isFullscreen?'Exit fullscreen':'Open 3D factory in fullscreen'} aria-label={isFullscreen?'Exit fullscreen':'Open 3D factory in fullscreen'}>{isFullscreen?<Minimize2 size={15}/>:<Maximize size={15}/>}</button>
      </div>
      <div className="twin-overlay twin-overlay-bottom"><button className="play-control" onClick={()=>setRunning(v=>!v)}>{running?<Pause size={13}/>:<Play size={13}/>} {running?'PAUSE LINE':'RESUME LINE'}</button><label><select value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value=".5">0.5×</option><option value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label><button onClick={()=>setDefective(v=>!v)} className={defective?'active-tool':''}><Zap size={13}/> {defective?'DEFECT ON':'DEFECT OFF'}</button><button onClick={()=>setFault(v=>!v)} className={fault?'danger-tool':''}><Bell size={13}/> {fault?'CLEAR FAULT':'SIMULATE FAULT'}</button></div>
      <div className="twin-brand-plaque"><span>FS</span><div><b>ForgeSight Automotive</b><small>CONNECTED VEHICLE PRODUCTION</small><em>Body shop · Paint shop · Final assembly</em></div></div>
    </div>
    <HealthPanel fault={fault} selected={selected} onSelect={setSelected} telemetry={selectedTelemetry}/>
    </div>
    <div className="twin-process-guide">
      <div className="process-guide-heading"><b>VEHICLE PRODUCTION FLOW</b><span>BODY SHOP · PAINT SHOP · POWERTRAIN · FINAL ASSEMBLY</span></div>
      <div className="process-guide-steps">{machines.map((m,i)=><React.Fragment key={m.id}><button className={selected.id===m.id?'active':''} onClick={()=>setSelected(m)}><small>0{i+1}</small><b>{m.id}</b><span>{m.name}</span></button>{i<machines.length-1&&<i className="process-arrow">→</i>}</React.Fragment>)}</div>
      <div className="process-guide-legend"><span className="pass">● PASS → Finished vehicle lane</span><span className="reject">● REJECT → Rework / quality hold</span><span>Quality fault simulation: <b>{defective?'ON':'OFF'}</b></span></div>
    </div>
    <div className="twin-box-tracker"><span className="tracker-label">VEHICLE TRACEABILITY · LIVE SIMULATION</span><strong className={boxStatus.toLowerCase().replaceAll(' ','-')}>{boxStatus}</strong><small>{defective?'Defect scenario ON · final inspection routes the affected vehicle to quality hold':'Defect scenario OFF · vehicle proceeds through final inspection to finished lane'}</small></div>
    <div className="twin-kpis">{kpis.map(k=><div key={k.label}><small>{k.label}</small><b>{k.value}<em>{k.unit}</em></b></div>)}</div>
    <PerformanceOverview running={running} speed={speed} fault={fault} defective={defective}/>
    <ScenarioLab />
    <ProductOperations lineRunning={running} speed={speed} defective={defective}/>
    <div className="twin-lower">
      <div className="station-list"><div className="twin-panel-title"><b>ASSET REGISTER</b><span>4 STATIONS</span></div>{machines.map(m=><button key={m.id} onClick={()=>setSelected(m)} className={selected.id===m.id?'selected':''}><i style={{background:fault&&m.id==='CV-03'?'#ef686d':statusColor[m.state]}}/><span><b>{m.name}</b><small>{m.id} · {m.state.toUpperCase()}</small></span><em>›</em></button>)}</div>
      <div className="asset-detail"><div className="twin-panel-title"><b>ASSET TELEMETRY</b><span>{selected.id} · LIVE SIMULATION</span></div><div className="asset-name"><div><small>SELECTED EQUIPMENT</small><h3>{selected.name}</h3></div><span className={'asset-state '+(fault&&selected.id==='CV-03'?'critical':selected.state)}>{fault&&selected.id==='CV-03'?'CRITICAL':selected.state.toUpperCase()}</span></div><div className="telemetry-grid"><div><Activity/><small>TEMPERATURE</small><b>{selected.temp}</b></div><div><Gauge/><small>VIBRATION</small><b>{selected.vibration}</b></div><div><Zap/><small>MOTOR LOAD</small><b>{selected.load}</b></div><div><RotateCcw/><small>OPERATING HOURS</small><b>{selected.hours}</b></div></div><div className="asset-foot"><span>MAINTENANCE CONDITION</span><b>{fault&&selected.id==='CV-03'?'Inspection required':'Within operating envelope'}</b></div></div>
    </div>
    <MachineControlDesk items={machines} selectedId={selected.id} onSelect={setSelected} fault={fault} lineRunning={running}/>
    <FactoryCommandCentre running={running} speed={speed} fault={fault} defective={defective} telemetry={telemetry}/>
    <ShiftOperations accessToken={accessToken}/>
    <PlantAnalytics accessToken={accessToken}/>
    <AgentCommandCentre accessToken={accessToken}/>
    <MaintenanceIntelligence items={machines} telemetry={telemetry} fault={fault}/>
    <TelemetryHistory accessToken={accessToken} machineId={selected.id}/>
    <SmartAlertCentre telemetry={telemetry} fault={fault}/>
    <div className="twin-disclaimer">{telemetryState==='gateway'?'GATEWAY DATA AVAILABLE FOR CONNECTED SENSORS · LINE GEOMETRY AND OEE REMAIN SIMULATED.':telemetryState==='waiting'?'GATEWAY CONNECTED · WAITING FOR SENSOR EVENTS. LINE KPIs REMAIN SIMULATED.':telemetryState==='unavailable'?'TELEMETRY API UNAVAILABLE · SHOWING DEMO SENSOR VALUES.':'SIMULATED DIGITAL TWIN · Telemetry, throughput and machine states are demo values until a gateway is connected.'}</div>
  </section>
}
