import { useEffect, useState, useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase'
import { pendingCount, syncNow, syncStore } from '../lib/sync'
import { APP_NAME, APP_VERSION, TZ } from '../lib/config'
import { iosVersion, isStandalone } from '../lib/env'
import { wipeLocal } from '../lib/db'
import { haptic } from '../lib/haptics'
import { Puppy, Heart } from '../components/Deco'
import { toast } from '../components/Toast'
import { disablePush, enablePush, sendTestPush } from '../lib/push'
import { getTheme, setTheme, type Theme } from '../lib/theme'
import { aiEnabled, refreshAiLines, setAiEnabled } from '../lib/ai'
import { getNotifyPrefs, setNotifyPrefs, type NotifyPrefs } from '../lib/notify'
import { downloadMyData } from '../lib/backup'

export function Settings({ email }: { email: string }) {
  const sync = useSyncExternalStore(syncStore.subscribe, syncStore.get)
  const [taps, setTaps] = useState(0)
  const [diag, setDiag] = useState<Record<string, string> | null>(null)
  const [ai, setAi] = useState<boolean | null>(null)
  useEffect(() => { aiEnabled().then(setAi) }, [])
  const [theme, setThemeState] = useState<Theme>(getTheme())
  const [np, setNp] = useState<NotifyPrefs | null>(null)
  useEffect(() => { getNotifyPrefs().then(setNp) }, [])
  const updNp = (patch: Partial<NotifyPrefs>) => { if (!np) return; const next = { ...np, ...patch }; setNp(next); setNotifyPrefs(next) }
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported')

  useEffect(() => {
    if (taps < 7) return
    haptic(2)
    ;(async () => {
      let sub = 'no'
      try { const reg = await navigator.serviceWorker?.getRegistration(); sub = (await reg?.pushManager?.getSubscription()) ? 'yes' : 'no' } catch { sub = 'n/a' }
      setDiag({
        'App version': APP_VERSION,
        'Standalone (installed)': isStandalone() ? 'yes' : 'no',
        'Notification permission': typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
        'Push subscription': sub,
        'Detected time zone': Intl.DateTimeFormat().resolvedOptions().timeZone + ` (app uses ${TZ})`,
        'Last sync': syncStore.lastSync() ? new Date(syncStore.lastSync()!).toLocaleString('en-GB') : 'never',
        'Offline queue': String(await pendingCount()),
        'iOS version': iosVersion(),
        'Screen': `${screen.width}×${screen.height} @${devicePixelRatio}x`,
      })
    })()
  }, [taps])

  const [busy, setBusy] = useState(false)
  async function askNotifications() {
    haptic(); setBusy(true)
    try {
      const r = await enablePush()
      if (r === 'unsupported') toast('Open Miri from your Home Screen to turn on reminders')
      else if (r === 'denied') toast('Reminders are off. Turn them on in Settings › Notifications › Miri')
      else { setPerm('granted'); toast('Reminders ON! I’ll be watching 👀'); await sendTestPush() }
    } catch { toast('Couldn’t turn on reminders. Check your internet?') }
    setBusy(false)
  }
  async function test() {
    haptic(); setBusy(true)
    try { const n = await sendTestPush(); toast(n ? 'Sent! Lock your phone to see it 📲' : 'No device subscribed yet. Tap “Allow reminders” first') }
    catch { toast('Couldn’t send. Check your internet?') }
    setBusy(false)
  }

  return (
    <div className="settings">
      <header className="top"><div><p className="eyebrow">Make it yours</p><h1>Settings</h1></div></header>

      <div className="card reminder-card">
        <Puppy size={52} />
        <div>
          <b>Reminders</b>
          <p className="small muted">I’ll nudge you only about what’s still open, right when it matters. {perm === 'granted' ? 'Allowed ✅' : ''}</p>
          {perm !== 'granted'
            ? <button className="btn primary small-btn" disabled={busy} onClick={askNotifications}>Allow reminders</button>
            : <button className="btn soft small-btn" disabled={busy} onClick={test}>Send test notification</button>}
        </div>
      </div>

      {perm === 'granted' && np && (
        <ul className="list notify-prefs">
          <li>
            <span className="li-emoji">🗣️</span>
            <div><b>How I nudge you</b><small>{np.tone === 'sweet' ? 'Soft and kind' : 'Cheeky and bossy (with love)'}</small></div>
            <div className="seg small" role="radiogroup" aria-label="Nudge style">
              {(['sweet', 'bossy'] as const).map((t) => <button key={t} role="radio" aria-checked={np.tone === t} className={np.tone === t ? 'on' : ''} onClick={() => { haptic(); updNp({ tone: t }) }}>{t === 'sweet' ? 'Sweet' : 'Bossy'}</button>)}
            </div>
          </li>
          <li>
            <span className="li-emoji">🔁</span>
            <div><b>Second nudge</b><small>If a task ends and it’s still open</small></div>
            <input type="checkbox" role="switch" {...{ switch: '' }} aria-label="Second nudge" checked={np.followUp} onChange={(e) => updNp({ followUp: e.target.checked })} />
          </li>
          <li>
            <span className="li-emoji">🌙</span>
            <div><b>Quiet time</b><small>No nudges in between (your wake-up alarm still rings)</small></div>
            <div className="quiet-times">
              <input type="time" aria-label="Quiet from" value={np.quietFrom} onChange={(e) => e.target.value && updNp({ quietFrom: e.target.value })} />
              <span>to</span>
              <input type="time" aria-label="Quiet until" value={np.quietTo} onChange={(e) => e.target.value && updNp({ quietTo: e.target.value })} />
            </div>
          </li>
          <li>
            <span className="li-emoji">📊</span>
            <div><b>Sunday recap</b><small>At 7 pm, a nudge to see your week</small></div>
            <input type="checkbox" role="switch" {...{ switch: '' }} aria-label="Sunday recap" checked={np.weekly} onChange={(e) => updNp({ weekly: e.target.checked })} />
          </li>
        </ul>
      )}

      <div className="card theme-card">
        <b>Look</b>
        <div className="seg small" role="radiogroup" aria-label="Look">
          {(['auto', 'light', 'dark'] as Theme[]).map((t) => (
            <button key={t} role="radio" aria-checked={theme === t} className={theme === t ? 'on' : ''} onClick={() => { haptic(); setTheme(t); setThemeState(t) }}>
              {t === 'auto' ? 'Like my iPhone' : t === 'light' ? 'Light 🌸' : 'Dark 🌙'}
            </button>
          ))}
        </div>
      </div>

      <ul className="list">
        <li>
          <span className="li-emoji">🧠</span>
          <div><b>Smart cheers (AI)</b><small>Miri writes her lines with AI from today’s task names and numbers. Tasks marked private are never sent, and notes never leave the app.</small></div>
          <input type="checkbox" role="switch" {...{ switch: '' }} aria-label="Smart cheers (AI)" checked={ai ?? true} disabled={ai == null}
            onChange={async (e) => { const on = e.target.checked; setAi(on); await setAiEnabled(on); if (on) refreshAiLines(); toast(on ? 'Smart cheers ON 💖' : 'Smart cheers OFF. Back to my classic lines') }} />
        </li>
      </ul>

      <ul className="list">
        <li><span className="li-emoji">👤</span><div><b>Account</b><small>{email}</small></div></li>
        <li className="press" onClick={() => { haptic(); syncNow().then(() => toast('All synced 💖')) }}>
          <span className="li-emoji">🔄</span><div><b>Sync now</b><small>{sync === 'synced' ? 'Everything is saved' : sync}</small></div><span className="chev">›</span></li>
        <li className="press" onClick={async () => { haptic(); try { if (await downloadMyData() === 'saved') toast('Your data is saved 📁') } catch { toast('Couldn’t make the file. Try again?') } }}>
          <span className="li-emoji">💾</span><div><b>Download my data</b><small>Everything you’ve logged, in one file</small></div><span className="chev">›</span></li>
        <li className="press" onClick={() => { haptic(); location.reload() }}><span className="li-emoji">✨</span><div><b>Check for updates</b><small>Reloads the app</small></div><span className="chev">›</span></li>
      </ul>

      <ul className="list">
        <li className="press danger" onClick={async () => {
          if (!confirm('Sign out of Miri on this device?')) return
          await syncNow(); await disablePush(); await supabase.auth.signOut(); await wipeLocal(); localStorage.removeItem('miri-study-timer'); location.reload()
        }}><span className="li-emoji">👋</span><div><b>Sign out</b></div></li>
      </ul>

      <button className="version" onClick={() => setTaps((t) => t + 1)}>{APP_NAME} v{APP_VERSION} <Heart size={10} /> made with love</button>

      {diag && (
        <div className="card diag">
          <h3 className="card-title">Diagnostics</h3>
          <p className="small muted">Take a screenshot and send it to Guilherme.</p>
          <dl>{Object.entries(diag).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <button className="btn soft wide" onClick={() => { setDiag(null); setTaps(0) }}>Close</button>
        </div>
      )}
    </div>
  )
}
