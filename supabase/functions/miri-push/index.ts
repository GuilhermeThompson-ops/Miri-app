// Miri: envia lembretes (Declarative Web Push) do que ainda está pendente, no horário de Londres.
// Chamado pelo Cron a cada minuto com o cabeçalho x-cron-secret, ou pelo app (usuária logada) com {"test": true}.
// Também marca sozinho o hábito de inglês quando ela conclui o estudo no frase a frase.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { plannedFor, type DayState } from '../_shared/calc.ts'
import { isQuiet, notifyPrefsId, readPrefs, type Tone } from '../_shared/notify.ts'

const APP_URL = 'https://miri-app.pages.dev/'
const TZ = 'Europe/London'
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type', 'access-control-allow-methods': 'POST, OPTIONS' }
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'content-type': 'application/json' } })

let secrets: Record<string, string> | null = null
async function secret(name: string) {
  secrets ||= {}
  if (!secrets[name]) {
    const { data, error } = await sb.rpc('miri_get_secret', { secret_name: name })
    if (error || !data) throw new Error('secret missing: ' + name)
    secrets[name] = data as string
  }
  return secrets[name]
}

function london(d = new Date()) {
  const p: Record<string, string> = {}
  for (const x of new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(d)) p[x.type] = x.value
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday)
  return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute), wd }
}
const toMin = (t?: string | null) => { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0) }
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

const START = [
  (n: string, e: string) => [`${e} ${n}`, pick(['It’s time! Let’s go 💪', 'Your future self is watching 👀', 'Tap in, babe. You’ve got this 💖'])],
  (n: string, e: string) => [`Time for ${n} ${e}`, pick(['Right now. Not in 5 minutes 😤', 'Quick start, big win ✨', 'Let’s make Miri proud 🌸'])],
]
const START_SWEET = [
  (n: string, e: string) => [`${e} ${n}`, pick(['Whenever you’re ready, it’s time 🌸', 'Small start, big hug from me 💖', 'Just the first step. That’s all ✨'])],
  (n: string, e: string) => [`Time for ${n} ${e}`, pick(['You’ve got this, love 💕', 'Two minutes counts. Start soft 🌷', 'I’m right here with you 🫶'])],
]
const NAG_SWEET = [
  (n: string, e: string) => [`${n} is still waiting ${e}`, pick(['No pressure. Even the Minimum counts 🌱', 'Want to make it shorter? Hold it in the app 💖', 'A tiny bit is still a win ✨'])],
  (n: string, e: string) => [`Still time for ${n} ${e}`, pick(['Be kind to yourself and start small 🌸', 'Your garden is cheering for you 🌷', 'Five minutes? I believe in you 💕'])],
]
const NAG = [
  (n: string, e: string) => [`Ahem… ${n}? ${e}`, pick(['Still not checked. I’m waiting 😤', 'Don’t make me come over there 💢', 'Two minutes. Just start. GO ⚡'])],
  (n: string, e: string) => [`${n} is still open ${e}`, pick(['Excuse me?! Go go go 💢', 'Your garden needs water 🌱 Do it!', 'I believe in you. Now move 🙄💖'])],
]

type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string }

async function sendTo(subs: Sub[], title: string, body: string) {
  const payload = JSON.stringify({ web_push: 8030, notification: { title, body, navigate: APP_URL, lang: 'en-GB', dir: 'ltr', silent: false }, title, body })
  let sent = 0
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600, urgency: 'high' })
      sent++
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) await sb.from('miri_push_subscriptions').delete().eq('id', s.id)
      else console.warn('push failed', code)
    }
  }
  return sent
}

async function once(user: string, itemKey: string, day: string, kind: string) {
  const id = `${user}:${itemKey}:${day}:${kind}`
  const { error } = await sb.from('miri_notification_log').insert({ id, user_id: user, item_key: itemKey, day, kind })
  return !error // erro = já enviado (chave repetida)
}

// Estudo feito no frase a frase marca sozinho o hábito de inglês no Miri.
async function bridgeFraseAFrase(user: string, now: ReturnType<typeof london>) {
  const { data } = await sb.rpc('miri_fa_status_for', { p_user: user })
  const st = (data || [])[0]
  if (!st || !st.reviews_today) return false
  const finished = st.due_left === 0 || (st.min_reviews != null && st.reviews_today >= st.min_reviews)
  if (!finished) return false
  const id = `${st.habit_id}@${now.day}`
  const { data: prev } = await sb.from('miri_checkins').select('id,value,deleted_at').eq('id', id).maybeSingle()
  if (prev && !prev.deleted_at && Number(prev.value) > 0) return false
  const ts = new Date().toISOString()
  await sb.from('miri_checkins').upsert({ id, user_id: user, item_type: 'habit', item_id: st.habit_id, day: now.day, value: 1, deleted_at: null, updated_at: ts })
  // o bloco de estudo ligado a esse hábito também conta
  const { data: blocks } = await sb.from('miri_routine_blocks').select('id,days').eq('user_id', user).eq('habit_id', st.habit_id).is('deleted_at', null)
  for (const b of blocks || []) if (b.days.includes(now.wd)) {
    await sb.from('miri_checkins').upsert({ id: `${b.id}@${now.day}`, user_id: user, item_type: 'block', item_id: b.id, day: now.day, value: 1, deleted_at: null, updated_at: ts })
  }
  await sb.from('miri_settings').upsert({ id: `${user.slice(0, 8)}-fa-today`, user_id: user, data: { day: now.day, reviews: st.reviews_today }, updated_at: ts })
  return true
}

const leadLabel = (m: number) => m >= 1440 ? 'tomorrow' : m >= 60 ? `in ${m / 60} hour${m === 60 ? '' : 's'}` : `in ${m} min`
const nextDay = (d: string) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10) }

async function runForUser(user: string, subs: Sub[], now: ReturnType<typeof london>) {
  const tomorrow = nextDay(now.day)
  const [{ data: blocks }, { data: allAppts }, { data: habits }, { data: cks }, { data: dayRow }, { data: prefRow }] = await Promise.all([
    sb.from('miri_routine_blocks').select('*').eq('user_id', user).is('deleted_at', null),
    sb.from('miri_appointments').select('*').eq('user_id', user).in('day', [now.day, tomorrow]).is('deleted_at', null),
    sb.from('miri_habits').select('*').eq('user_id', user).is('deleted_at', null),
    sb.from('miri_checkins').select('item_id,value').eq('user_id', user).eq('day', now.day).is('deleted_at', null),
    sb.from('miri_days').select('level,rest,adjustments').eq('user_id', user).eq('day', now.day).is('deleted_at', null).maybeSingle(),
    sb.from('miri_settings').select('data,deleted_at').eq('id', notifyPrefsId(user)).maybeSingle(),
  ])
  const prefs = readPrefs(prefRow && !prefRow.deleted_at ? prefRow.data : null)
  const quiet = isQuiet(prefs, now.min)
  const tone: Tone = prefs.tone
  // mesma regra do app: nível do dia, descanso, pausados, pular, mover e agenda por versão
  const state = (dayRow as DayState | null) ?? null
  const skip = (id: string) => !!state?.adjustments?.[id]?.skip
  const todayBlocks = plannedFor(blocks || [], now.day, state).filter((p) => !skip(p.id))
  const todayHabits = plannedFor(habits || [], now.day, state).filter((p) => !skip(p.id))
  const done = new Set((cks || []).filter((c) => Number(c.value) > 0).map((c) => c.item_id))
  type It = { key: string; name: string; emoji: string; start: number; end: number; wake: boolean }
  const items: It[] = []
  for (const { item: b, moved, minutes } of todayBlocks) {
    if (!b.reminder || done.has(b.id) || (b.habit_id && done.has(b.habit_id))) continue
    const s = toMin(moved || b.start_time)!
    const end = minutes ? s + minutes : moved ? s + 30 : toMin(b.end_time) ?? s + 30
    items.push({ key: b.id, name: b.name, emoji: b.emoji || '✨', start: s, end, wake: /wake/i.test(b.name) })
  }
  // compromissos: aviso com a antecedência escolhida (até 1 dia) e, se pedido, na véspera
  let sent = 0
  for (const a of allAppts || []) {
    if (a.reminder && a.start_time && !done.has(a.id)) {
      const lead = Math.max(0, Math.min(1440, Number(a.lead_min ?? 60)))
      const at = (a.day === now.day ? 0 : 1440) + toMin(a.start_time)! - lead
      if (now.min >= at && now.min < at + 10 && (!quiet || lead <= 30) && await once(user, a.id, a.day, 'start')) {
        sent += await sendTo(subs, `${a.emoji || '📌'} ${a.title} ${leadLabel(lead)}`, a.start_time ? `At ${a.start_time}. ${tone === 'sweet' ? 'You’ll do great 💕' : 'Get ready, cutie! ⏰'}` : 'Get ready ⏰')
      }
    }
    if (a.eve && a.day === tomorrow) {
      const eveAt = isQuiet(prefs, 19 * 60) ? 18 * 60 : 19 * 60
      if (now.min >= eveAt && now.min < eveAt + 10 && await once(user, a.id, a.day, 'eve')) {
        sent += await sendTo(subs, `Tomorrow: ${a.title} ${a.emoji || '📌'}`, `${a.start_time ? `At ${a.start_time}. ` : ''}${tone === 'sweet' ? 'Get your things ready and sleep well 🌙' : 'Pack your bag tonight and get some sleep 😤🌙'}`)
      }
    }
  }
  const covered = new Set(todayBlocks.map((p) => p.item.habit_id).filter(Boolean))
  for (const { item: h } of todayHabits) {
    if (!h.reminder || !h.time || covered.has(h.id) || done.has(h.id)) continue
    const s = toMin(h.time)!; items.push({ key: h.id, name: h.name, emoji: h.emoji || '🌱', start: s, end: s + 60, wake: false })
  }
  for (const it of items) {
    const inStart = now.min >= it.start && now.min < it.start + 10
    const inNag = now.min >= it.end + 15 && now.min < it.end + 25
    if (inStart && (!quiet || it.wake) && await once(user, it.key, now.day, 'start')) {
      const [t, b] = pick(tone === 'sweet' ? START_SWEET : START)(it.name, it.emoji)
      sent += await sendTo(subs, t, b)
    } else if (inNag && prefs.followUp && !quiet && await once(user, it.key, now.day, 'nag')) {
      const [t, b] = pick(tone === 'sweet' ? NAG_SWEET : NAG)(it.name, it.emoji); sent += await sendTo(subs, t, b)
    }
  }
  // Domingo às 19:00: a semana em resumo (o relatório fica em Progress)
  if (prefs.weekly && now.wd === 0 && now.min >= 19 * 60 && now.min < 19 * 60 + 10 && await once(user, 'weekly-report', now.day, 'start')) {
    sent += await sendTo(subs, 'Your week in Miri 🌸', 'Your weekly report is ready. Open Progress to see how it went 💖')
  }
  return sent
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    webpush.setVapidDetails('https://miri-app.pages.dev', await secret('miri_vapid_public'), await secret('miri_vapid_private'))
    const body = await req.json().catch(() => ({}))

    if (body.test) {
      const token = (req.headers.get('authorization') || '').replace('Bearer ', '')
      const { data: u } = await sb.auth.getUser(token)
      if (!u.user) return json({ error: 'unauthorized' }, 401)
      const { data: subs } = await sb.from('miri_push_subscriptions').select('*').eq('user_id', u.user.id)
      const sent = await sendTo(subs || [], 'Hi from Miri! 💖', pick(['Reminders are ON. I’ll be watching 👀', 'It works! Now go check something off 😤', 'Testing, testing… you look great today 🌸']))
      return json({ sent, subscriptions: subs?.length || 0 })
    }

    if (req.headers.get('x-cron-secret') !== await secret('miri_cron_secret')) return json({ error: 'unauthorized' }, 401)
    const now = london()
    const { data: links } = await sb.from('miri_integrations').select('user_id').eq('enabled', true)
    for (const l of links || []) { try { await bridgeFraseAFrase(l.user_id, now) } catch (e) { console.warn('bridge failed', (e as Error).message) } }
    const { data: subs } = await sb.from('miri_push_subscriptions').select('*')
    const byUser = new Map<string, Sub[]>()
    for (const s of subs || []) { if (!byUser.has(s.user_id)) byUser.set(s.user_id, []); byUser.get(s.user_id)!.push(s) }
    let sent = 0
    for (const [user, list] of byUser) sent += await runForUser(user, list, now)
    return json({ ok: true, users: byUser.size, sent })
  } catch (e) {
    console.error('miri-push error', (e as Error).message)
    return json({ error: 'internal' }, 500)
  }
})
