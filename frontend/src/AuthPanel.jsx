import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { LogIn, LogOut, ShieldCheck, UserPlus, X } from 'lucide-react'

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

export default function AuthPanel({ accessToken, onAuthenticated, onSignOut }) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState('login')
  const [profile, setProfile] = useState(null)
  const [fullName, setFullName] = useState('')
  const [organizationName, setOrganizationName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    if (!accessToken) {
      setProfile(null)
      return () => { active = false }
    }
    fetch(API + '/api/v1/auth/me', {
      headers: { Authorization: 'Bearer ' + accessToken }
    }).then(async response => {
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.detail || 'Session expired.')
      if (active) setProfile(data)
    }).catch(() => {
      if (active) onSignOut()
    })
    return () => { active = false }
  }, [accessToken, onSignOut])

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const payload = mode === 'register'
        ? { full_name: fullName, organization_name: organizationName, email, password }
        : { email, password }
      const response = await fetch(API + '/api/v1/auth/' + mode, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.detail || 'Authentication failed.')
      onAuthenticated(data.access_token)
      setPassword('')
      setOpen(false)
    } catch (err) {
      setError(err.message === 'Failed to fetch'
        ? 'ForgeSight API is unreachable. Check the backend service.'
        : err.message)
    } finally {
      setBusy(false)
    }
  }

  if (accessToken && profile) {
    return <div className="auth-user">
      <span className="auth-user-icon"><ShieldCheck size={14}/></span>
      <span className="auth-user-copy"><b>{profile.user.full_name}</b><small>{profile.organization.name} · {profile.role.toUpperCase()}</small></span>
      <button className="auth-signout" onClick={onSignOut} title="Sign out" aria-label="Sign out"><LogOut size={15}/></button>
    </div>
  }

  return <>
    <button className="auth-open" onClick={() => setOpen(true)}><LogIn size={14}/> Sign in</button>
    {open && createPortal(<div className="auth-backdrop" role="presentation" onMouseDown={event => {
      if (event.target === event.currentTarget) setOpen(false)
    }}>
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="auth-close" onClick={() => setOpen(false)} aria-label="Close"><X size={17}/></button>
        <div className="auth-symbol"><ShieldCheck size={22}/></div>
        <div className="auth-eyebrow">FORGESIGHT WORKSPACE ACCESS</div>
        <h2 id="auth-title">{mode === 'register' ? 'Create plant workspace' : 'Welcome back'}</h2>
        <p>{mode === 'register'
          ? 'Register an organization and create its first Owner account.'
          : 'Sign in to access organization-scoped records and audit history.'}</p>
        <form onSubmit={submit} className="auth-form">
          {mode === 'register' && <>
            <label>Full name<input required minLength={2} maxLength={120} value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Plant administrator"/></label>
            <label>Organization<input required minLength={2} maxLength={120} value={organizationName} onChange={e => setOrganizationName(e.target.value)} placeholder="Example Manufacturing"/></label>
          </>}
          <label>Email address<input required type="email" maxLength={254} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@company.com"/></label>
          <label>Password<input required type="password" minLength={12} maxLength={256} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 12 characters"/></label>
          {error && <div className="auth-error">{error}</div>}
          <button className="auth-submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'register' ? <><UserPlus size={15}/> Create workspace</> : <><LogIn size={15}/> Sign in securely</>}</button>
        </form>
        <div className="auth-switch">{mode === 'register' ? 'Already have an account?' : 'New manufacturing workspace?'} <button onClick={() => { setMode(mode === 'register' ? 'login' : 'register'); setError('') }}>{mode === 'register' ? 'Sign in' : 'Create one'}</button></div>
        <div className="auth-security-note">30-minute access token · Argon2 password hashing · Organization-scoped roles</div>
      </section>
    </div>, document.body)}
  </>
}
