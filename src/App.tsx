import { Suspense, lazy, useEffect, useState } from 'react'
import type { Session } from './lib/supabase'
import { supabase } from './lib/supabase'
import { isIOS, isStandalone } from './lib/env'
import { Install } from './screens/Install'
import { Login } from './screens/Login'
import { Today } from './screens/Today'
// Abas fora de Today carregam sob demanda: a abertura do app fica mais leve.
const Plan = lazy(() => import('./screens/Plan').then((m) => ({ default: m.Plan })))
const Progress = lazy(() => import('./screens/History').then((m) => ({ default: m.History })))
const Study = lazy(() => import('./screens/Study').then((m) => ({ default: m.StudyScreen })))
const Settings = lazy(() => import('./screens/Settings').then((m) => ({ default: m.Settings })))
import { Toasts } from './components/Toast'
import { FocusLayer } from './components/Focus'
import { startSyncLoop, syncNow, scheduleSync } from './lib/sync'
import { onLocalChange } from './lib/db'
import { haptic } from './lib/haptics'
import { Tick } from './components/Tick'
import { ensurePush } from './lib/push'
import { closeYou, goTab, useUi, type Tab } from './lib/ui'
import { Sheet } from './components/Sheet'
import { setInitial } from './components/Header'


// Quatro abas, cada uma responde uma pergunta do dia dela. Settings mora no círculo com a inicial (folha You).
const ICONS: Record<Tab, React.ReactNode> = {
  today: <svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-9.2-9C1.6 8.2 3.6 5 6.8 5c2 0 3.6 1.2 5.2 3 1.6-1.8 3.2-3 5.2-3 3.2 0 5.2 3.2 4 6.5-1.7 4.4-9.2 9-9.2 9z" /></svg>,
  study: <svg viewBox="0 0 24 24"><circle cx="12" cy="13.5" r="7.5" /><path d="M12 9.5v4l2.6 2M9.5 3h5" /></svg>,
  progress: <svg viewBox="0 0 24 24"><path d="M5 20V11M12 20V5M19 20v-7" /></svg>,
  plan: <svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="4" /><path d="M8 3v4M16 3v4M3.5 10h17" /></svg>,
}
const LABELS: Record<Tab, string> = { today: 'Today', study: 'Study', progress: 'Progress', plan: 'Plan' }

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [preview, setPreview] = useState(() => sessionStorage.getItem('miri-preview') === '1')
  const { tab, you } = useUi()
  const [ready, setReady] = useState(false)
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
  setInitial(name || 'M')
  return (
    <div className="app">
      <main className={`screen screen-${tab}`} key={tab}>
        {tab === 'today' && <Today name={name} />}
        <Suspense fallback={<p className="empty">…</p>}>
          {tab === 'study' && <Study />}
          {tab === 'progress' && <Progress />}
          {tab === 'plan' && <Plan />}
        </Suspense>
      </main>
      <nav className="tabbar" aria-label="Main">
        {(Object.keys(LABELS) as Tab[]).map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => { if (t !== tab) { haptic(); goTab(t) } }} aria-current={tab === t}>
            {ICONS[t]}<span>{LABELS[t]}</span><Tick />
          </button>
        ))}
      </nav>
      <Sheet open={you} onClose={closeYou} title="You">
        <Suspense fallback={<p className="empty">…</p>}>{you && <Settings email={session.user.email || ''} />}</Suspense>
      </Sheet>
      {ready && <FocusLayer />}
      <Toasts />
    </div>
  )
}
