import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getMeta, setMeta } from '../lib/db'
import { haptic } from '../lib/haptics'
import { addDays, dayKey, shortDay } from '../lib/dates'
import { buildDays, loadRaw } from '../lib/reports'
import { loadRewards } from '../lib/goals'
import { enablePush, pushSupported, sendTestPush } from '../lib/push'
import { requestFocus, type FocusRequest } from '../lib/focus'
import { toast } from './Toast'
import { Tick } from './Tick'
import { WHATS_NEW } from './WhatsNew'

// Um espaço só para avisos no Today: aparece um de cada vez, sempre no mesmo lugar.
// Ordem: novidades da versão, ligar lembretes, retomada (nunca falhar duas vezes), prova chegando, prêmio perto.
type Notice = { key: string; emoji: string; title: string; text?: string; cta?: string; act?: () => void | Promise<void>; dismiss: () => void; list?: string[] }

const dismissKey = (k: string) => `notice:${k}`

export function Notices({ next }: { next: FocusRequest | null }) {
  const today = dayKey()
  const [perm, setPerm] = useState(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'))
  const [busy, setBusy] = useState(false)
  const data = useLiveQuery(async () => {
    const seen = await getMeta<string | null>('whats-new-seen', null)
    const dismissed = new Set((await db.meta.where('key').startsWith('notice:').toArray()).map((m) => m.key))
    // ontem: dia fraco (não foi bom nem descanso, e tinha plano)
    const y = addDays(today, -1)
    const raw = await loadRaw(y, y)
    const yd = buildDays(raw, y, y, today)[0]
    const soft = !!yd && !yd.score.rest && yd.score.planned > 0 && !yd.score.good
    // compromissos e provas nos próximos 3 dias (hoje já aparece na lista)
    const appts = (await db.appointments.where('day').between(addDays(today, 1), addDays(today, 3), true, true).toArray())
      .filter((a) => !a.deleted_at).sort((a, b) => (a.day + (a.start_time || '')).localeCompare(b.day + (b.start_time || '')))
    // prêmio a 1 ou 2 dias de liberar
    const close = (await loadRewards(today)).filter((v) => v.state === 'locked' && v.habit && v.r.goal - v.done > 0 && v.r.goal - v.done <= 2)
      .sort((a, b) => (a.r.goal - a.done) - (b.r.goal - b.done))[0]
    return { seen, dismissed, soft, appts, close }
  }, [today])
  if (!data) return null

  const hide = (k: string) => () => { haptic(); setMeta(dismissKey(k), true) }
  const notices: Notice[] = []
  if (data.seen !== WHATS_NEW.id) notices.push({ key: 'new', emoji: '🎀', title: WHATS_NEW.title, list: WHATS_NEW.items, dismiss: () => { haptic(); setMeta('whats-new-seen', WHATS_NEW.id) } })
  if (pushSupported() && perm === 'default') notices.push({
    key: 'push', emoji: '🔔', title: 'Want me to nudge you?', text: 'Only about what’s still open, right when it matters.', cta: busy ? 'One sec…' : 'Turn on reminders',
    act: async () => {
      setBusy(true)
      try {
        const r = await enablePush()
        setPerm(r === 'granted' ? 'granted' : r === 'denied' ? 'denied' : 'default')
        if (r === 'granted') { toast('Reminders ON! I’ll be watching 👀'); await sendTestPush() }
      } catch { toast('Couldn’t turn reminders on. Try again in a moment 💭') }
      setBusy(false)
    },
    dismiss: hide('push-' + today),
  })
  if (data.soft) notices.push({
    key: 'comeback-' + today, emoji: '🦋', title: 'Comeback day', text: 'Yesterday was a soft one, and that’s okay. The rule is never miss twice: one small win today keeps you going.',
    cta: 'Start with 5 minutes', act: () => requestFocus({ ...(next || {}), minutes: 5 }), dismiss: hide('comeback-' + today),
  })
  for (const a of data.appts) {
    const k = 'appt-' + a.id
    const when = a.day === addDays(today, 1) ? 'tomorrow' : shortDay(a.day)
    notices.push({ key: k, emoji: a.emoji || '📌', title: `${a.title} ${when}`, text: a.start_time ? `At ${a.start_time}. You’ve got this 💪` : 'You’ve got this 💪', dismiss: hide(k) })
  }
  if (data.close) {
    const v = data.close, left = v.r.goal - v.done, k = `reward-${v.r.id}-${today}`
    notices.push({ key: k, emoji: v.r.emoji || '🎁', title: `${left} more ${v.habit!.name.toLowerCase()} ${left === 1 ? 'day' : 'days'} for ${v.r.name}`, text: `You’re at ${v.done} of ${v.r.goal} this ${v.r.period}. So close!`, dismiss: hide(k) })
  }
  const n = notices.find((x) => !data.dismissed.has(dismissKey(x.key)))
  if (!n) return null
  return (
    <section className="card notice" aria-label="Notice">
      <div className="notice-head">
        <span className="notice-emoji" aria-hidden>{n.emoji}</span>
        <b>{n.title}</b>
        <button className="notice-x" aria-label="Dismiss" onClick={n.dismiss}>✕<Tick /></button>
      </div>
      {n.text && <p>{n.text}</p>}
      {n.list && <ul>{n.list.map((t) => <li key={t}>{t}</li>)}</ul>}
      {n.cta && n.act && <button className="btn primary" disabled={busy} onClick={async () => { haptic(); await n.act!(); if (n.key !== 'push') n.dismiss() }}>{n.cta}<Tick /></button>}
      {n.list && <button className="btn soft" onClick={n.dismiss}>Got it<Tick /></button>}
    </section>
  )
}
