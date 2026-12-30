import React, { useEffect, useState } from 'react'
import { Boxes, ClipboardCheck, Factory, PackageCheck, Play, Pause, Plus, RotateCcw, ShieldCheck } from 'lucide-react'
import './ProductOperations.css'

const STORAGE_KEY = 'forgesight.product-orders.v1'
const catalog = [
  { sku: 'FS-AV-101', name: 'Astra City Hatchback', family: 'Compact passenger vehicle', material: 'High-strength steel body · aluminium closures', mass: '1,180 kg', cycle: 0.50, bom: ['Welded body-in-white shell', '1.2L petrol powertrain', 'Painted exterior panels', 'Interior, glass and restraint kit', 'Four-wheel and brake assembly'], specs: [{ label: 'Body gap tolerance', value: '3.5 ± 0.8 mm' }, { label: 'Paint film thickness', value: '90–140 µm' }, { label: 'End-of-line brake test', value: 'Pass / fail verification' }] },
  { sku: 'FS-AV-220', name: 'Eon Electric Sedan', family: 'Battery electric vehicle', material: 'Mixed steel and aluminium body structure', mass: '1,620 kg', cycle: 0.35, bom: ['BIW underbody and closures', 'Lithium-ion battery pack', 'Front e-axle and inverter', 'Paint, glazing and cabin trim', 'Thermal and high-voltage safety kit'], specs: [{ label: 'Battery capacity', value: '60 kWh nominal' }, { label: 'High-voltage isolation', value: 'Site-defined test limit' }, { label: 'Wheel alignment', value: 'Within OEM specification' }] },
  { sku: 'FS-AV-330', name: 'Terra Urban SUV', family: 'Sport utility vehicle', material: 'High-strength steel · reinforced underbody', mass: '1,850 kg', cycle: 0.30, bom: ['Reinforced body-in-white shell', 'Turbo petrol powertrain', 'Suspension and subframe set', 'Painted exterior and panoramic glass', 'Interior, ADAS and wheel assembly'], specs: [{ label: 'Door flushness', value: 'OEM master tolerance' }, { label: 'Suspension torque', value: 'Traceable torque record' }, { label: 'Water leak test', value: 'No cabin ingress' }] },
  { sku: 'FS-AV-440', name: 'Volt X Electric Crossover', family: 'Battery electric crossover', material: 'Aluminium-intensive EV platform', mass: '2,050 kg', cycle: 0.25, bom: ['EV skateboard chassis', 'High-voltage battery module set', 'Dual motor drive units', 'Painted body and glazing kit', 'Cabin, ADAS and final wheel set'], specs: [{ label: 'Battery capacity', value: '78 kWh nominal' }, { label: 'Drive unit calibration', value: 'End-of-line diagnostic pass' }, { label: 'Charging test', value: 'AC / DC handshake pass' }] },
]

function readOrders() {
  try { const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); return Array.isArray(value) ? value.slice(0, 12) : [] } catch { return [] }
}

export default function ProductOperations({ lineRunning, speed, defective }) {
  const [orders, setOrders] = useState(readOrders)
  const [sku, setSku] = useState(catalog[0].sku)
  const [quantity, setQuantity] = useState(120)
  const [showCreate, setShowCreate] = useState(false)
  const product = catalog.find(item => item.sku === sku) || catalog[0]
  const activeOrder = orders.find(order => order.status === 'RUNNING')
  const current = orders[0]
  const completedToday = orders.filter(order => order.status === 'COMPLETED').reduce((sum, order) => sum + order.target, 0)
  const totalProduced = orders.reduce((sum, order) => sum + order.produced, 0)

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(orders.slice(0, 12))) } catch { /* local storage may be unavailable */ }
  }, [orders])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setOrders(previous => {
        const running = previous.findIndex(order => order.status === 'RUNNING')
        if (running < 0 || !lineRunning) return previous
        const next = [...previous]
        const order = { ...next[running] }
        const rate = (order.rate || 42) * speed / 60
        const produced = Math.min(order.target, order.produced + rate)
        order.produced = produced
        if (produced >= order.target) { order.produced = order.target; order.status = 'COMPLETED'; order.completedAt = new Date().toISOString() }
        next[running] = order
        return next
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [lineRunning, speed])

  const createOrder = () => {
    const now = new Date()
    const stamp = now.toISOString().replace(/[-:T]/g, '').slice(2, 12)
    const sequence = String((orders.length % 999) + 1).padStart(3, '0')
    const order = { id: 'FS-' + stamp + '-' + sequence, sku: product.sku, name: product.name, family: product.family, material: product.material, target: Math.max(10, Math.min(10000, Number(quantity) || 120)), produced: 0, rate: product.cycle, defectMode: defective, status: 'QUEUED', createdAt: now.toISOString(), specs: product.specs }
    setOrders(previous => [order, ...previous.map(item => item.status === 'RUNNING' ? { ...item, status: 'PAUSED' } : item)].slice(0, 12))
    setShowCreate(false)
  }

  const startOrder = id => setOrders(previous => previous.map(order => order.id === id ? { ...order, status: 'RUNNING' } : order.status === 'RUNNING' ? { ...order, status: 'PAUSED' } : order))
  const pauseOrder = id => setOrders(previous => previous.map(order => order.id === id && order.status === 'RUNNING' ? { ...order, status: 'PAUSED' } : order))
  const resetOrder = id => setOrders(previous => previous.map(order => order.id === id ? { ...order, produced: 0, status: 'QUEUED', completedAt: null } : order))
  const progress = order => Math.min(100, order.produced / order.target * 100)
  const rejectEstimate = order => Math.floor(order.produced * (order.defectMode ? 0.18 : 0.02))
  const qualityYield = order => order.produced ? ((order.produced - rejectEstimate(order)) / order.produced * 100).toFixed(1) : '—'

  return <section className="product-ops">
    <div className="product-ops-head">
      <div><span className="product-ops-kicker">PRODUCT ENGINEERING · DIGITAL WORK ORDERS</span><h3>Product & Batch Studio</h3><p>Configure a product, release a production order and follow its digital batch passport.</p></div>
      <button className="product-primary" onClick={() => setShowCreate(value => !value)}><Plus size={14}/>{showCreate ? 'CLOSE' : 'NEW PRODUCTION ORDER'}</button>
    </div>
    <div className="product-summary">
      <article><small>PRODUCT CATALOG</small><b>{catalog.length.toString().padStart(2, '0')}</b><span>VEHICLE MODELS</span></article>
      <article><small>UNITS SIMULATED</small><b>{Math.floor(totalProduced).toLocaleString()}</b><span>ACROSS SAVED BATCHES</span></article>
      <article><small>COMPLETED ORDERS</small><b>{orders.filter(order => order.status === 'COMPLETED').length}</b><span>{completedToday.toLocaleString()} TARGET UNITS</span></article>
      <article><small>ACTIVE WORK ORDER</small><b>{activeOrder ? 'RUNNING' : 'IDLE'}</b><span>{activeOrder ? activeOrder.id : 'NO ORDER IN EXECUTION'}</span></article>
    </div>
    {showCreate && <div className="product-create">
      <div className="product-create-title"><b>RELEASE A NEW WORK ORDER</b><span>LOCAL SIMULATION · NO ERP CONNECTION</span></div>
      <label>PRODUCT / SKU<select value={sku} onChange={event => setSku(event.target.value)}>{catalog.map(item => <option key={item.sku} value={item.sku}>{item.sku} — {item.name}</option>)}</select></label>
      <label>TARGET QUANTITY<input type="number" min="10" max="10000" step="10" value={quantity} onChange={event => setQuantity(event.target.value)}/><small>10–10,000 units</small></label>
      <div className="product-create-preview"><span>{product.family}</span><b>{product.material}</b><span>Nominal rate · {product.cycle} vehicles/min</span></div>
      <button className="product-primary" onClick={createOrder}>CREATE WORK ORDER <Plus size={13}/></button>
    </div>}
    <div className="product-detail-grid">
      <article className="product-card product-spec-card">
        <div className="product-card-heading"><span><Boxes size={15}/> PRODUCT DEFINITION</span><small>SELECTED SKU</small></div>
        <div className="product-hero"><div className="product-part-visual vehicle-silhouette"><div className="part-ring"/><div className="part-core"/><span>{product.sku.slice(-3)}</span></div><div><small>{product.sku}</small><h4>{product.name}</h4><p>{product.family} · {product.mass}</p></div></div>
        <div className="product-facts"><span>BASE MATERIAL <b>{product.material}</b></span><span>ROUTING <b>BODY WELD → PAINT → POWERTRAIN → FINAL QC</b></span></div>
        <div className="product-card-heading product-subheading"><span><ClipboardCheck size={14}/> QUALITY SPECIFICATION</span><small>REFERENCE LIMITS</small></div>
        <div className="product-spec-list">{product.specs.map(spec => <div key={spec.label}><span>{spec.label}</span><b>{spec.value}</b></div>)}</div>
      </article>
      <article className="product-card">
        <div className="product-card-heading"><span><Factory size={15}/> BILL OF MATERIALS</span><small>{product.bom.length} COMPONENTS</small></div>
        <ol className="product-bom">{product.bom.map((part, index) => <li key={part}><i>{String(index + 1).padStart(2, '0')}</i><span>{part}</span><b>REQUIRED</b></li>)}</ol>
        <div className="product-card-heading product-subheading"><span><ShieldCheck size={14}/> PROCESS ROUTING</span><small>4 CONTROL POINTS</small></div>
        <div className="product-routing">{['Body-in-white welding','Paint & surface inspection','Powertrain marriage','Final vehicle quality gate'].map((step, index) => <div key={step}><i>{String(index + 1).padStart(2, '0')}</i><span>{step}</span><b>{['RB-02','CV-03','ST-01','QG-04'][index]}</b></div>)}</div>
      </article>
    </div>
    <div className="product-orders">
      <div className="product-orders-heading"><div><span>TRACEABILITY REGISTER</span><h4>Production orders & batch passports</h4></div><small>{orders.length} SAVED LOCALLY</small></div>
      {orders.length ? <div className="product-order-list">{orders.map(order => <article className="product-order" key={order.id}>
        <div className="product-order-main"><div className="product-order-id"><b>{order.id}</b><span className={'order-status '+order.status.toLowerCase()}>{order.status}</span></div><h5>{order.name}</h5><small>{order.sku} · {order.material} · {new Date(order.createdAt).toLocaleString()}</small><div className="order-progress"><i style={{width: progress(order) + '%'}}/></div><div className="order-progress-meta"><span>{Math.floor(order.produced).toLocaleString()} / {order.target.toLocaleString()} units</span><b>{progress(order).toFixed(1)}%</b></div></div>
        <div className="product-order-metrics"><span><small>EST. GOOD YIELD</small><b>{qualityYield(order)}{order.produced ? '%' : ''}</b></span><span><small>EST. REJECTS</small><b>{rejectEstimate(order).toLocaleString()}</b></span></div>
        <div className="product-order-actions">{order.status === 'RUNNING' ? <button onClick={() => pauseOrder(order.id)}><Pause size={13}/> PAUSE</button> : order.status === 'COMPLETED' ? <button onClick={() => resetOrder(order.id)}><RotateCcw size={13}/> RE-RUN</button> : <button onClick={() => startOrder(order.id)}><Play size={13}/> {order.status === 'PAUSED' ? 'RESUME' : 'START'}</button>}</div>
      </article>)}</div> : <div className="product-empty"><PackageCheck size={22}/><b>No production orders yet</b><span>Create your first product work order to generate a batch passport.</span></div>}
    </div>
    <div className="product-ops-note">Product definitions and work orders are stored in this browser only. Output rate and estimated yield are simulation values; they are not MES/ERP records or measured production results. Defect mode is captured when an order is created.</div>
  </section>
}
