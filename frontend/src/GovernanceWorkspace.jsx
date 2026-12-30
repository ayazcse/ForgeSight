import { useCallback, useEffect, useState } from 'react'
import { Activity, Check, ClipboardList, RefreshCw, Shield, Trash2, Users } from 'lucide-react'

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
      return
    }
    setLoading(true)
    setError('')
    const headers = { Authorization: 'Bearer ' + accessToken }
    try {
      const [meResponse, membersResponse, auditResponse] = await Promise.all([
        fetch(API + '/api/v1/auth/me', { headers }),
        fetch(API + '/api/v1/organization/members', { headers }),
        fetch(API + '/api/v1/audit?limit=20', { headers })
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
    } catch (err) {
      setError(err.message === 'Failed to fetch'
        ? 'Could not reach the ForgeSight API.'
        : err.message)
    } finally {
      setLoading(false)
    }
  }, [accessToken])

  useEffect(() => { reload() }, [reload])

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
  </section>
}
