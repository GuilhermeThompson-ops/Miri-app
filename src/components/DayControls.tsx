import { useState } from 'react'
import { Sheet } from './Sheet'
import { Tick } from './Tick'
import { toast } from './Toast'
import { haptic } from '../lib/haptics'
import { addDays, shortDay, toMinutes } from '../lib/dates'
import { adjustItem, setDayState, togglePriority, type HabitItem, type TimelineItem } from '../lib/logic'
import { enablePush, pushSupported, sendTestPush } from '../lib/push'
import type { Level } from '../lib/calc'

// ---------- nível do dia ----------
const LEVEL_COPY: Record<Level, { label: string; hint: string }> = {
  full: { label: 'Full', hint: 'The whole plan' },
  light: { label: 'Light', hint: 'Shorter, still counts' },
  minimum: { label: 'Minimum', hint: 'Just the essentials' },
}

export function LevelPicker({ day, level, rest }: { day: string; level: Level; rest: boolean }) {
  return (
    <section className="level-picker" aria-label="How much today">
      <div className="seg level-seg" role="radiogroup">
        {(['full', 'light', 'minimum'] as Level[]).map((l) => (
          <button key={l} role="radio" aria-checked={!rest && level === l} className={!rest && level === l ? 'on' : ''}
            onClick={() => { haptic(); setDayState(day, { level: l, rest: false }); if (l !== 'full') toast(l === 'light' ? 'Light day. Small steps still grow flowers 🌿' : 'Minimum day. Showing up is the win 💖') }}>
            <b>{LEVEL_COPY[l].label}</b><small>{LEVEL_COPY[l].hint}</small><Tick />
          </button>
        ))}
      </div>
      <button className={`rest-toggle ${rest ? 'on' : ''}`} aria-pressed={rest}
        onClick={() => { haptic(); setDayState(day, { rest: !rest }); if (!rest) toast('Rest day saved. Your streak is safe 🌙') }}>
        🌙 {rest ? 'Resting today · tap to undo' : 'Make it a rest day'}<Tick />
      </button>
    </section>
  )
}

export function RestCard() {
  return (
    <div className="card rest-card">
      <span aria-hidden>🌙</span>
      <div><b>Resting is part of the plan.</b><p>Nothing to check off today, and it won’t count against you.</p></div>
    </div>
  )
}

// ---------- próxima tarefa ----------
export function pickNext(timeline: TimelineItem[], nowMin: number) {
  const open = timeline.filter((t) => !t.done && !t.skipped)
  const cur = open.find((t) => { const s = toMinutes(t.start); const e = toMinutes(t.end) ?? (s != null ? s + 30 : null); return s != null && e != null && nowMin >= s && nowMin < e })
  if (cur) return { item: cur, when: 'now' as const }
  const late = open.filter((t) => { const s = toMinutes(t.start); return s != null && s < nowMin }).pop()
  const next = open.find((t) => { const s = toMinutes(t.start); return s == null || s >= nowMin })
  if (next) return { item: next, when: 'next' as const, late }
  if (late) return { item: late, when: 'late' as const }
  return null
}

export function NextUp({ next, onDone, onMore, onStart }: { next: ReturnType<typeof pickNext>; onDone: (t: TimelineItem) => void; onMore: (t: TimelineItem) => void; onStart: (t: TimelineItem) => void }) {
  if (!next) return null
  const { item, when } = next
  const label = when === 'now' ? 'Right now' : when === 'late' ? 'Still waiting' : `Next · ${item.start ?? 'anytime'}`
  return (
    <section className="card next-up" aria-label="Next up">
      <p className="next-label">{label}</p>
      <div className="next-main"><span className="next-emoji" aria-hidden>{item.emoji}</span><b>{item.name}</b></div>
      <div className="next-actions">
        <button className="btn primary" onClick={() => { haptic(); onStart(item) }}>▶ Start<Tick /></button>
        <button className="btn soft" onClick={() => onDone(item)}>Done ✓<Tick /></button>
      </div>
      <button className="link small next-later" onClick={() => { haptic(); onMore(item) }}>Not now</button>
    </section>
  )
}

// ---------- top 3 ----------
export function Priorities({ ids, timeline, habits, onPick }: { ids: string[]; timeline: TimelineItem[]; habits: HabitItem[]; onPick: () => void }) {
  const find = (id: string) => {
    const t = timeline.find((x) => x.id === id)
    if (t) return { name: t.name, emoji: t.emoji, done: t.done }
    const h = habits.find((x) => x.habit.id === id)
    return h ? { name: h.habit.name, emoji: h.habit.emoji || '🌱', done: h.done } : null
  }
  const items = ids.map(find).filter(Boolean) as { name: string; emoji: string; done: boolean }[]
  if (!items.length) return <button className="link small pick-top" onClick={onPick}>⭐ Pick your top 3 for today</button>
  return (
    <section className="card top3" aria-label="Top 3 today">
      <div className="top3-head"><h3 className="card-title">Top 3 today</h3><button className="link small" onClick={onPick}>Change</button></div>
      <ol>{items.map((i) => <li key={i.name} className={i.done ? 'done' : ''}><span aria-hidden>{i.emoji}</span>{i.name}{i.done && <span className="sr-only"> (done)</span>}</li>)}</ol>
    </section>
  )
}

// ---------- ações de um item ----------
type Target = { id: string; name: string; emoji: string; start?: string | null; skipped?: boolean; from?: string; editable: boolean }

export function ItemActions({ target, day, priorities, onClose, onEdit }: { target: Target | null; day: string; priorities: string[]; onClose: () => void; onEdit: () => void }) {
  const [mode, setMode] = useState<'menu' | 'time' | 'short'>('menu')
  const [time, setTime] = useState('')
  const [mins, setMins] = useState(15)
  const close = () => { setMode('menu'); onClose() }
  if (!target) return <Sheet open={false} onClose={close}><span /></Sheet>
  const isTop = priorities.includes(target.id)
  const act = async (fn: () => Promise<unknown>, msg: string) => { haptic(); await fn(); toast(msg); close() }
  const tomorrow = addDays(day, 1)
  return (
    <Sheet open={!!target} onClose={close} title={`${target.emoji} ${target.name}`}>
      {mode === 'menu' && (
        <div className="action-list">
          <button onClick={async () => {
            haptic(); const r = await togglePriority(day, target.id)
            toast(r === 'full' ? 'Top 3 is full. Remove one first 💭' : r === 'added' ? 'Added to your top 3 ⭐' : 'Removed from top 3'); if (r !== 'full') close()
          }}>⭐ {isTop ? 'Remove from top 3' : 'Make it a top 3'}</button>
          {target.start !== undefined && <button onClick={() => { setTime(target.start || '12:00'); setMode('time') }}>🕐 Do it at another time</button>}
          <button onClick={() => setMode('short')}>⏳ Shorter version today</button>
          <button onClick={() => act(() => adjustItem(day, target.id, { to_day: tomorrow, skip: false }), `Moved to ${shortDay(tomorrow)} 📅`)}>📅 Move to tomorrow</button>
          {target.skipped
            ? <button onClick={() => act(() => adjustItem(day, target.id, null), 'Back on today’s list 🌷')}>↩️ Undo skip</button>
            : <button onClick={() => act(() => adjustItem(day, target.id, { skip: true }), 'Skipped for today. Tomorrow we go again 💪')}>🙈 Skip today</button>}
          {target.editable && <button onClick={() => { close(); onEdit() }}>✏️ Edit for every week</button>}
          <p className="hint">This only changes this day. Your weekly routine stays the same.</p>
        </div>
      )}
      {mode === 'time' && (
        <div className="action-form">
          <label className="field"><span>New time today</span><input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
          <button className="btn primary" disabled={!time} onClick={() => act(() => adjustItem(day, target.id, { move: time }), `Moved to ${time} 🕐`)}>Save</button>
        </div>
      )}
      {mode === 'short' && (
        <div className="action-form">
          <p className="small muted">How many minutes can you give it today?</p>
          <div className="chips">{[5, 10, 15, 20, 30].map((m) => <button key={m} className={mins === m ? 'on' : ''} onClick={() => { haptic(); setMins(m) }}>{m} min</button>)}</div>
          <button className="btn primary" onClick={() => act(() => adjustItem(day, target.id, { minutes: mins }), `${mins} minutes it is. Small counts 💖`)}>Save</button>
        </div>
      )}
    </Sheet>
  )
}

/** Reorganizar: lista o que ainda falta, cada item abre as ações. */
export function Reorganize({ open, onClose, timeline, habits, onPick, onLevel }: {
  open: boolean; onClose: () => void; timeline: TimelineItem[]; habits: HabitItem[]
  onPick: (t: Target) => void; onLevel: () => void
}) {
  const pending = [
    ...timeline.filter((t) => !t.done).map((t) => ({ id: t.id, name: t.name, emoji: t.emoji, start: t.start, skipped: t.skipped, from: t.from, editable: true })),
    ...habits.filter((h) => !h.done).map((h) => ({ id: h.habit.id, name: h.habit.name, emoji: h.habit.emoji || '🌱', start: undefined as string | null | undefined, skipped: h.skipped, from: h.from, editable: true })),
  ]
  return (
    <Sheet open={open} onClose={onClose} title="Reorganize today">
      <button className="btn soft wide" onClick={() => { onClose(); onLevel() }}>🌿 Too much today? Switch to Light or Minimum</button>
      {pending.length === 0 ? <p className="empty">Everything is done or out of the way. Look at you 🌸</p> : (
        <ul className="list reorg">
          {pending.map((p) => (
            <li key={p.id}><button onClick={() => { haptic(); onPick(p) }}>
              <span aria-hidden>{p.emoji}</span><b>{p.name}</b><small>{p.skipped ? 'skipped' : p.start ?? ''}</small><span aria-hidden>›</span>
            </button></li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}

// ---------- lembretes ----------
/** Lembretes desligados: pede com um toque (o iOS só deixa pedir a partir de um toque). */
export function RemindersNudge() {
  const [perm, setPerm] = useState(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'))
  const [busy, setBusy] = useState(false)
  if (!pushSupported() || perm === 'granted') return null
  if (perm === 'denied') return <p className="hint">Reminders are blocked. To turn them on: iPhone Settings › Notifications › Miri.</p>
  return (
    <section className="card nudge">
      <b>Want me to nudge you? 🔔</b>
      <p>Only about what’s still open, at the right time.</p>
      <button className="btn primary" disabled={busy} onClick={async () => {
        haptic(); setBusy(true)
        try {
          const r = await enablePush()
          setPerm(r === 'granted' ? 'granted' : r === 'denied' ? 'denied' : 'unsupported')
          if (r === 'granted') { toast('Reminders ON! I’ll be watching 👀'); await sendTestPush() }
        } catch { toast('Couldn’t turn reminders on. Try again in a moment 💭') }
        setBusy(false)
      }}>Turn on reminders</button>
    </section>
  )
}
