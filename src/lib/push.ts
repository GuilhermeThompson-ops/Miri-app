import { supabase } from './supabase'
import { SUPABASE_URL, VAPID_PUBLIC_KEY } from './config'
import { isIPad } from './env'

function b64ToBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}
async function sha(s: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && typeof Notification !== 'undefined'

async function save(sub: PushSubscription) {
  const j = sub.toJSON()
  const { error } = await supabase.from('miri_push_subscriptions').upsert({
    id: await sha(sub.endpoint), endpoint: sub.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth,
    device: isIPad() ? 'iPad' : /iPhone/.test(navigator.userAgent) ? 'iPhone' : 'other', updated_at: new Date().toISOString(),
  }, { onConflict: 'id' })
  if (error) throw error
}

/** Só pode ser chamada a partir de um toque (exigência do iOS). */
export async function enablePush(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (!pushSupported()) return 'unsupported'
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return 'denied'
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC_KEY) })
  await save(sub)
  return 'granted'
}

/** A cada abertura: o iOS pode derrubar a inscrição sem avisar. Se caiu, refaz. */
export async function ensurePush() {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return
    const reg = await navigator.serviceWorker.ready
    let sub = await reg.pushManager.getSubscription()
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC_KEY) })
    await save(sub)
  } catch (e) { console.warn('push check failed', e) }
}

export async function sendTestPush(): Promise<number> {
  const { data } = await supabase.auth.getSession()
  const r = await fetch(`${SUPABASE_URL}/functions/v1/miri-push`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify({ test: true }),
  })
  const j = await r.json()
  return j.sent ?? 0
}

/** Ao sair: cancela a inscrição neste aparelho e apaga a linha no banco. */
export async function disablePush() {
  try {
    if (!pushSupported()) return
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (!sub) return
    await supabase.from('miri_push_subscriptions').delete().eq('id', await sha(sub.endpoint))
    await sub.unsubscribe()
  } catch { /* segue o logout */ }
}
