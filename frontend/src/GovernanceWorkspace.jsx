import { useCallback, useEffect, useState } from 'react'
import { Activity, Check, ClipboardList, Copy, Cpu, KeyRound, RefreshCw, Shield, Trash2, Users } from 'lucide-react'

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
const ROLES = ['admin', 'engineer', 'operator', 'viewer']

async function readJson(response) {
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.detail || 'The request could not be completed.')
  return payload
}

export default function GovernanceWorkspace({ accessToken = '' }) {
  const [profile, setProfile] = useState(null)
  const [members, setMembers] = useState([])
  const [audit, setAudit] = useState([])
  const [telemetry, setTelemetry] = useState([])
  const [gatewayKeys, setGatewayKeys] = useState([])
  const [gatewayName, setGatewayName] = useState('Production line gateway')
  const [issuedKey, setIssuedKey] = useState('')
  const [auditAllowed, setAuditAllowed] = useState(true)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('operator')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)

  const reload = useCallback(async () => {
  if (!accessToken) {
      setProfile(null)
      setMembers([])
      setAudit([])
      setTelemetry([])
      setGatewayKeys([])
      return
    }
    setLoading(true)
    setError('')
    const headers = { Authorization: 'Bearer ' + accessToken }
    try {
      const [meResponse, membersResponse, auditResponse, telemetryResponse, gatewayResponse] = await Promise.all([
        fetch(API + '/api/v1/auth/me', { headers }),
        fetch(API + '/api/v1/organization/members', { headers }),
        fetch(API + '/api/v1/audit?limit=20', { headers }),
        fetch(API + '/api/v1/telemetry/latest?limit=100', { headers }),
        fetch(API + '/api/v1/integrations/gateway-keys', { headers })
      ])
      const me = await readJson(meResponse)
      const memberData = await readJson(membersResponse)
      setProfile(me)
      setMembers(memberData.items || [])

      if (auditResponse.status === 403) {
        setAuditAllowed(false)
        setAudit([])
      } else {
        const auditData = await readJson(auditResponse)
        setAuditAllowed(true)
        setAudit(auditData.items || [])
      }
      if (telemetryResponse.ok) {
        const telemetryData = await readJson(telemetryResponse)
        setTelemetry(telemetryData.items || [])
      } else {
        setTelemetry([])
      }
      if (gatewayResponse.status === 403) {
        setGatewayKeys([])
      } else {
        const gatewayData = await readJson(gatewayResponse)
        setGatewayKeys(gatewayData.items || [])
      }
    } catch (err) {
      setError(err.message === 'Failed to fetch'
        ? 'Could not reach the ForgeSight API.'
        : err.message)
    } finally {
      setLoading(false)
    }

  }, [accessToken])

  useEffect(() => { reload() }, [reload])

    async function createGatewayKey(event) {
      event.preventDefault()
      setBusy(true)
      setError('')
      setNotice('')
      setIssuedKey('')
      try {
        const response = await fetch(API + '/api/v1/integrations/gateway-keys', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
          body: JSON.stringify({ name: gatewayName.trim() })
        })
        const data = await readJson(response)
        setIssuedKey(data.api_key)
        setNotice('Gateway key created. Copy it now; the secret is shown only once.')
        await reload()
      } catch (err) {
        setError(err.message)
      } finally {
        setBusy(false)
      }
    }
  
    async function revokeGatewayKey(key) {
      setBusy(true)
      setError('')
      setNotice('')
      try {
        const response = await fetch(API + '/api/v1/integrations/gateway-keys/' + key.id, {
          method: 'DELETE',
          headers: { Authorization: 'Bearer ' + accessToken }
        })
        if (!response.ok) await readJson(response)
        setNotice('Gateway credential revoked.')
        await reload()
      } catch (err) {
        setError(err.message)
      } finally {
        setBusy(false)
      }
    }
  
    async function copyGatewayKey() {
      try {
        await navigator.clipboard.writeText(issuedKey)
        setNotice('Gateway key copied. Store it in the edge gateway secret manager.')
      } catch {
        setError('Clipboard access was blocked. Select and copy the key manually.')
      }
    }


  async function addMember(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(API + '/api/v1/organization/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
        body: JSON.stringify({ email: email.trim(), role })
      })
      await readJson(response)
      setEmail('')
      setNotice('Member added to this organization.')
      await reload()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function changeRole(member, nextRole) {
    if (member.role === 'owner' || nextRole === member.role) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(API + '/api/v1/organization/members/' + member.membership_id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
        body: JSON.stringify({ role: nextRole })
      })
      await readJson(response)
      setNotice('Role updated for ' + member.email + '.')
      await reload()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function removeMember(member) {
    if (member.role === 'owner') return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(API + '/api/v1/organization/members/' + member.membership_id, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + accessToken }
      })
      if (!response.ok) await readJson(response)
      setNotice('Member access removed for ' + member.email + '.')
      await reload()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }


  if (!accessToken) {
    return <section className="governance-workspace governance-locked">
      <div className="governance-heading"><div className="governance-icon"><Shield size={17}/></div><div><h2>Access & audit</h2><p>Sign in to manage organization membership and review the activity trail.</p></div></div>
      <span className="governance-lock-label">ORGANIZATION OWNER / ADMIN ACCESS</span>
    </section>
  }

  const canAdmin = profile?.role === 'owner' || profile?.role === 'admin'
  return <section className="governance-workspace">
    <div className="governance-heading">
      <div className="governance-title">
        <div className="governance-icon"><Shield size={17}/></div>
        <div><h2>Access & audit</h2><p>{profile?.organization?.name || 'Organization'} · role-based access and traceable actions</p></div>
      </div>
      <div className="governance-toolbar"><span className="governance-role">{profile?.role || 'checking'}</span><button onClick={reload} disabled={loading}><RefreshCw size={13}/>{loading ? 'Refreshing' : 'Refresh'}</button></div>
    </div>

    {error && <div className="governance-message error">{error}</div>}
    {notice && <div className="governance-message success"><Check size={13}/>{notice}</div>}

    <div className="governance-grid">
      <section className="governance-card">
        <div className="governance-card-heading"><div><Users size={15}/><b>Organization members</b></div><span>{members.length} MEMBERS</span></div>
        {canAdmin && <form className="member-add-form" onSubmit={addMember}>
          <label>EXISTING ACCOUNT EMAIL<input type="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} placeholder="colleague@company.com"/></label>
          <label>ROLE<select value={role} onChange={e => setRole(e.target.value)}>{ROLES.filter(value => profile?.role === 'owner' || value !== 'admin').map(value => <option key={value} value={value}>{value.toUpperCase()}</option>)}</select></label>
          <button disabled={busy || !email.trim()}><Users size={13}/> Add member</button>
          <small>Only an existing ForgeSight account can be added. Invite emails are not configured.</small>
        </form>}
        <div className="member-list">
          {members.map(member => <div className="member-row" key={member.membership_id}>
            <div className="member-avatar">{(member.full_name || member.email).slice(0, 1).toUpperCase()}</div>
            <div className="member-identity"><b>{member.full_name}</b><small>{member.email}</small></div>
            <span className={'member-role-badge '+(member.role==='owner'?'owner':'')}>{member.role}</span>
            {canAdmin && member.role !== 'owner' ? <>
              <select aria-label={'Change role for '+member.email} value={member.role} disabled={busy} onChange={e => changeRole(member, e.target.value)}>
                {ROLES.filter(value => profile?.role === 'owner' || value !== 'admin').map(value => <option key={value} value={value}>{value}</option>)}
              </select>
              <button className="member-remove" disabled={busy} onClick={() => removeMember(member)} title={'Remove '+member.email} aria-label={'Remove '+member.email}><Trash2 size={13}/></button>
            </> : <span className="member-protected">Protected</span>}
          </div>)}
          {!members.length && <p className="governance-empty">{loading ? 'Loading members…' : 'No organization members found.'}</p>}
        </div>
      </section>

      <section className="governance-card audit-card">
        <div className="governance-card-heading"><div><ClipboardList size={15}/><b>Organization audit trail</b></div><span>{auditAllowed ? audit.length+' EVENTS' : 'RESTRICTED'}</span></div>
        {auditAllowed ? <div className="audit-list">
          {audit.map(item => <div className="audit-row" key={item.id}>
            <span className="audit-dot"/>
            <div><b>{item.action.replaceAll('.', ' · ')}</b><small>{item.entity_type}{item.entity_id ? ' · '+item.entity_id.slice(0, 8) : ''}</small></div>
            <time>{new Date(item.created_at).toLocaleString()}</time>
          </div>)}
          {!audit.length && <p className="governance-empty">{loading ? 'Loading audit events…' : 'No audit events yet.'}</p>}
        </div> : <p className="governance-empty">Audit history is available to organization Owners and Admins.</p>}
        <div className="audit-footnote"><Activity size={12}/> Review decisions, membership changes and account actions are recorded by the API.</div>
      </section>
    </div>

    <section className="governance-card telemetry-card">
      <div className="governance-card-heading"><div><Cpu size={15}/><b>Industrial telemetry gateway</b></div><span>{telemetry.length} LIVE SENSOR SERIES</span></div>
      <div className="telemetry-integration-grid">
        <div className="gateway-key-panel">
          <div className="telemetry-subheading"><KeyRound size={13}/><b>Gateway credentials</b></div>
          {canAdmin && <form className="gateway-create-form" onSubmit={createGatewayKey}>
            <label>GATEWAY NAME<input required minLength={2} maxLength={100} value={gatewayName} onChange={e=>setGatewayName(e.target.value)} /></label>
            <button disabled={busy||!gatewayName.trim()}><KeyRound size={13}/> Create key</button>
          </form>}
          {issuedKey && <div className="issued-gateway-key"><small>ONE-TIME SECRET · COPY BEFORE LEAVING</small><code>{issuedKey}</code><button onClick={copyGatewayKey}><Copy size={12}/> Copy key</button></div>}
          <div className="gateway-key-list">
            {gatewayKeys.map(key=><div className="gateway-key-row" key={key.id}>
              <div><b>{key.name}</b><small>{key.key_prefix}… · {key.last_used_at?'Last used '+new Date(key.last_used_at).toLocaleString():'Never used'}</small></div>
              <span className={key.active?'gateway-key-active':'gateway-key-revoked'}>{key.active?'ACTIVE':'REVOKED'}</span>
              {canAdmin&&key.active&&<button disabled={busy} onClick={()=>revokeGatewayKey(key)} aria-label={'Revoke '+key.name}><Trash2 size={12}/></button>}
            </div>)}
            {!gatewayKeys.length&&<p className="governance-empty">{canAdmin?'No gateway keys created yet.':'Gateway keys are managed by Owners/Admins.'}</p>}
          </div>
          <small className="gateway-key-footnote">Secrets are stored as SHA-256 digests and shown only once. Revoke a key immediately if it is exposed.</small>
        </div>
        <div className="telemetry-feed-panel">
          <div className="telemetry-subheading"><Activity size={13}/><b>Latest sensor readings</b><span>READ-ONLY</span></div>
          {telemetry.length?<div className="telemetry-feed">
            {telemetry.slice(0,12).map(item=><div className="telemetry-feed-row" key={item.id}>
              <span><b>{item.machine_id}</b><small>{item.metric_name.replaceAll('_',' ')}</small></span>
              <strong>{Number(item.value).toLocaleString(undefined,{maximumFractionDigits:2})}<small>{item.unit}</small></strong>
              <time>{new Date(item.occurred_at).toLocaleTimeString()}</time>
            </div>)}
          </div>:<div className="telemetry-empty"><Cpu size={23}/><b>No sensor events received</b><p>Create a gateway key and have a customer-side PLC/OPC-UA/MQTT adapter push validated readings to the ingestion API.</p></div>}
        </div>
      </div>
    </section>
  </section>
}
