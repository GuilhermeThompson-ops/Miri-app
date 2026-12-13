import { Fragment, Suspense, lazy, useEffect, useState } from 'react'
import type { Session } from './lib/supabase'
import { supabase } from './lib/supabase'
import { isIOS, isStandalone } from './lib/env'
import { Install } from './screens/Install'
import { Login } from './screens/Login'
import { Today } from './screens/Today'
// Abas fora de Today carregam sob demanda: a abertura do app fica mais leve.
const Plan = lazy(() => import('./screens/Plan').then((m) => ({ default: m.Plan })))
const History = lazy(() => import('./screens/History').then((m) => ({ default: m.History })))
const Settings = lazy(() => import('./screens/Settings').then((m) => ({ default: m.Settings })))
import { Toasts } from './components/Toast'
import { FocusLayer } from './components/Focus'
import { startSyncLoop, syncNow, scheduleSync } from './lib/sync'
import { onLocalChange } from './lib/db'
import { haptic } from './lib/haptics'
import { Tick } from './components/Tick'
import { ensurePush } from './lib/push'

type Tab = 'today' | 'plan' | 'history' | 'settings'

const ICONS: Record<Tab, React.ReactNode> = {
  today: <svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-9.2-9C1.6 8.2 3.6 5 6.8 5c2 0 3.6 1.2 5.2 3 1.6-1.8 3.2-3 5.2-3 3.2 0 5.2 3.2 4 6.5-1.7 4.4-9.2 9-9.2 9z" /></svg>,
  plan: <svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="4" /><path d="M8 3v4M16 3v4M3.5 10h17" /></svg>,
  history: <svg viewBox="0 0 24 24"><path d="M5 20V11M12 20V5M19 20v-7" /></svg>,
  settings: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" /></svg>,
}
const LABELS: Record<Tab, string> = { today: 'Today', plan: 'Plan', history: 'Progress', settings: 'Settings' }

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [preview, setPreview] = useState(() => sessionStorage.getItem('miri-preview') === '1')
  const [tab, setTab] = useState<Tab>('today')
  const [ready, setReady] = useState(false)
  const [addSignal, setAddSignal] = useState(0)
  const standalone = isStandalone()

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return
    startSyncLoop()
    const off = onLocalChange(() => scheduleSync())
    const onVis = () => { if (document.visibilityState === 'visible') ensurePush() }
    document.addEventListener('visibilitychange', onVis)
    ;(async () => {
      // O login é compartilhado com outro app: só contas liberadas usam o Miri.
      const { data: allowed, error } = await supabase.rpc('miri_is_allowed')
      if (!error && allowed === false) { sessionStorage.setItem('miri-denied', '1'); await supabase.auth.signOut(); return }
      await syncNow()
      setReady(true)
      scheduleSync(300)
      ensurePush()
    })()
    return () => { off(); document.removeEventListener('visibilitychange', onVis) }
  }, [session?.user.id])

  // No iPhone, aberto no Safari: só a tela de instalação.
  if (!standalone && isIOS()) return <Install />
  if (!standalone && !preview) return <Install onPreview={() => { sessionStorage.setItem('miri-preview', '1'); setPreview(true) }} />
  if (session === undefined) return <div className="splash"><img src="/doll/happy.png" alt="" /></div>
  if (!session) return <><Login /><Toasts /></>
  if (!ready) return <div className="splash"><img src="/doll/happy.png" alt="" /><p>Getting your day ready…</p></div>

  const name = String(session.user.user_metadata?.name || '')
  return (
    <div className="app">
      <main className="screen" key={tab}>
        {tab === 'today' && <Today name={name} addSignal={addSignal} />}
        <Suspense fallback={<p className="empty">…</p>}>
          {tab === 'plan' && <Plan />}
          {tab === 'history' && <History />}
          {tab === 'settings' && <Settings email={session.user.email || ''} />}
        </Suspense>
      </main>
      <nav className="tabbar">
        {(Object.keys(LABELS) as Tab[]).map((t, i) => (
          <Fragment key={t}>
            {i === 2 && (
              <button className="tab-add" aria-label="Add something" onClick={() => { haptic(); setTab('today'); setAddSignal((n) => n + 1) }}>
                <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
                <Tick />
              </button>
            )}
            <button className={tab === t ? 'on' : ''} onClick={() => { if (t !== tab) { haptic(); setTab(t); window.scrollTo({ top: 0 }) } }} aria-current={tab === t}>
              {ICONS[t]}<span>{LABELS[t]}</span><Tick />
            </button>
          </Fragment>
        ))}
      </nav>
      {ready && <FocusLayer />}
      <Toasts />
    </div>
  )
}
