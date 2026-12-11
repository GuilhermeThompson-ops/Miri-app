import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { Doll } from '../components/Doll'
import { Sprinkles } from '../components/Deco'
import { haptic } from '../lib/haptics'
import { APP_NAME } from '../lib/config'

export function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(() => { const d = sessionStorage.getItem('miri-denied'); sessionStorage.removeItem('miri-denied'); return d ? 'This account isn’t set up for Miri. Ask Guilherme 💌' : '' })
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setErr('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) { haptic(2); setErr(error.message.includes('Invalid') ? 'Hmm, that email or password isn’t right. Try again?' : 'Can’t reach the server. Check your internet?') }
    else haptic()
  }
  return (
    <form className="login screen-pad" onSubmit={submit}>
      <Sprinkles />
      <Doll mood={err ? 'sad' : 'happy'} size={140} line={err ? 'Oops! 🙈' : `Welcome to ${APP_NAME}! Let’s get you in 💖`} />
      <h1 className="login-title">Hello again!</h1>
      <label className="field"><span>Email</span>
        <input type="email" autoComplete="username" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="field"><span>Password</span>
        <div className="pw">
          <input type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="button" className="pw-toggle" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
        </div>
      </label>
      {err && <p className="error">{err}</p>}
      <button className="btn primary wide" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <p className="muted small center">Forgot your password? Message Guilherme and he’ll reset it for you 💌</p>
    </form>
  )
}
