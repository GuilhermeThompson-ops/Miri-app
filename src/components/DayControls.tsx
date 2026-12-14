import { useState } from 'react'
import { Sheet } from './Sheet'
import { Tick } from './Tick'
import { toast } from './Toast'
import { haptic } from '../lib/haptics'
import { addDays, shortDay, toMinutes } from '../lib/dates'
import { adjustItem, setDayState, togglePriority, type HabitItem, type TimelineItem } from '../lib/logic'
import type { Level } from '../lib/calc'

// ---------- nível do dia ----------
const LEVEL_COPY: Record<Level, { label: string; hint: string }> = {
  full: { label: 'Full', hint: 'The whole plan' },
  light: { label: 'Light', hint: 'Shorter, still counts' },
  minimum: { label: 'Minimum', hint: 'Just the essentials' },
}

export function LevelPicker({ day, level, rest, onPicked }: { day: string; level: Level; rest: boolean; onPicked?: () => void }) {
  return (
    <section className="level-picker" aria-label="How much today">
      <div className="seg level-seg" role="radiogroup">
        {(['full', 'light', 'minimum'] as Level[]).map((l) => (
          <button key={l} role="radio" aria-checked={!rest && level === l} className={!rest && level === l ? 'on' : ''}
            onClick={() => { haptic(); setDayState(day, { level: l, rest: false }); toast(l === 'full' ? 'Full day. Let’s go 🌸' : l === 'light' ? 'Light day. Small steps still grow flowers 🌿' : 'Minimum day. Showing up is the win 💖'); onPicked?.() }}>
            <b>{LEVEL_COPY[l].label}</b><small>{LEVEL_COPY[l].hint}</small><Tick />
          </button>
        ))}
      </div>
      <button className={`rest-toggle ${rest ? 'on' : ''}`} aria-pressed={rest}
        onClick={() => { haptic(); setDayState(day, { rest: !rest }); toast(rest ? 'Back to your plan 🌸' : 'Rest day saved. Your streak is safe 🌙'); onPicked?.() }}>
        🌙 {rest ? 'Resting today · tap to undo' : 'Make it a rest day'}<Tick />
      </button>
    </section>
  )
}

/** Chip pequeno no topo do Today: mostra o nível do dia e abre a troca. */
export function DayChip({ day, level, rest }: { day: string; level: Level; rest: boolean }) {
  const [open, setOpen] = useState(false)
  const label = rest ? '🌙 Rest day' : level === 'full' ? '🌸 Full day' : level === 'light' ? '🌿 Light day' : '💖 Minimum day'
  return <>
    <button className="day-chip" onClick={() => { haptic(); setOpen(true) }} aria-label={`${label}. Change how much today`}>{label} <span aria-hidden>▾</span><Tick /></button>
    <Sheet open={open} onClose={() => setOpen(false)} title="How much today?">
      <p className="small muted center">Pick what fits today. Light and Minimum still count as good days.</p>
      <LevelPicker day={day} level={level} rest={rest} onPicked={() => setOpen(false)} />
    </Sheet>
  </>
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

const range = (t: TimelineItem) => t.start ? `${t.start}${t.end ? `-${t.end}` : ''}` : 'Anytime'

/** Right now: uma coisa só em destaque. Start abre o cronômetro já com a tarefa. */
export function NextUp({ next, after, onDone, onMore, onStart }: { next: ReturnType<typeof pickNext>; after?: TimelineItem; onDone: (t: TimelineItem) => void; onMore: (t: TimelineItem) => void; onStart: (t: TimelineItem) => void }) {
  if (!next) return null
  const { item, when } = next
  const label = when === 'now' ? `Right now · ${range(item)}` : when === 'late' ? 'Still waiting for you' : `Up next · ${range(item)}`
  return (
    <section className="card next-up" aria-label="Right now">
      <p className="next-label">{label}</p>
      <div className="next-main"><span className="next-emoji" aria-hidden>{item.emoji}</span><b>{item.name}</b></div>
      {item.minutes ? <p className="next-mins">{item.minutes} min today</p> : null}
      <div className="next-actions">
        <button className="btn primary" onClick={() => { haptic(); onStart(item) }}>▶ Start<Tick /></button>
        <button className="btn soft" onClick={() => onDone(item)}>Done ✓<Tick /></button>
        <button className="btn soft more" aria-label="More options" onClick={() => { haptic(); onMore(item) }}>⋯<Tick /></button>
      </div>
      {after && <p className="next-after">Then: {after.emoji} {after.name}{after.start ? ` at ${after.start}` : ''}</p>}
    </section>
  )
}

// ---------- top 3 ----------
export function Priorities({ ids, timeline, habits, onPick }: { ids: string[]; timeline: TimelineItem[]; habits: HabitItem[]; onPick: () => void }) {
  const find = (id: string) => {
    const t = timeline.find((x) => x.id === id)
    if (t) return { id, name: t.name, emoji: t.emoji, done: t.done }
    const h = habits.find((x) => x.habit.id === id)
    return h ? { id, name: h.habit.name, emoji: h.habit.emoji || '🌱', done: h.done } : null
  }
  const items = ids.map(find).filter(Boolean) as { id: string; name: string; emoji: string; done: boolean }[]
  if (!items.length) return <button className="pick-top" onClick={() => { haptic(); onPick() }}>⭐ Pick your top 3 for today<Tick /></button>
  return (
    <section className="top3-row" aria-label="Top 3 today">
      {items.map((i) => <button key={i.id} className={i.done ? 'done' : ''} onClick={() => { haptic(); onPick() }}>
        <span aria-hidden>{i.done ? '💖' : '⭐'}</span><b>{i.name}</b>{i.done && <span className="sr-only"> (done)</span>}<Tick /></button>)}
    </section>
  )
}

// ---------- ações de um item ----------
export type Target = { id: string; name: string; emoji: string; start?: string | null; skipped?: boolean; from?: string; editable: boolean; done?: boolean; start_focus?: () => void; toggle?: () => void }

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
          {target.start_focus && !target.done && <button onClick={() => { haptic(); close(); target.start_focus!() }}>▶ Start with focus timer</button>}
          {target.toggle && <button onClick={() => { close(); target.toggle!() }}>{target.done ? '↩️ Not done yet' : '✓ Mark as done'}</button>}
          <button onClick={async () => {
            haptic(); const r = await togglePriority(day, target.id)
            toast(r === 'full' ? 'Top 3 is full. Remove one first 💭' : r === 'added' ? 'Added to your top 3 ⭐' : 'Removed from top 3'); if (r !== 'full') close()
          }}>⭐ {isTop ? 'Remove from top 3' : 'Make it a top 3'}</button>
          <p className="action-sec">Only today</p>
          {target.start !== undefined && <button onClick={() => { setTime(target.start || '12:00'); setMode('time') }}>🕐 Do it at another time</button>}
          <button onClick={() => setMode('short')}>⏳ Shorter version today</button>
          <button onClick={() => act(() => adjustItem(day, target.id, { to_day: tomorrow, skip: false }), `Moved to ${shortDay(tomorrow)} 📅`)}>📅 Move to tomorrow</button>
          {target.skipped
            ? <button onClick={() => act(() => adjustItem(day, target.id, null), 'Back on today’s list 🌷')}>↩️ Undo skip</button>
            : <button onClick={() => act(() => adjustItem(day, target.id, { skip: true }), 'Skipped for today. Tomorrow we go again 💪')}>🙈 Skip today</button>}
          {target.editable && <><p className="action-sec">Every week</p><button onClick={() => { close(); onEdit() }}>✏️ Edit in my routine</button></>}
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

/** O que ainda falta hoje: cada item abre as opções (mover, encurtar, pular). */
export function PendingList({ timeline, habits, onPick }: { timeline: TimelineItem[]; habits: HabitItem[]; onPick: (id: string) => void }) {
  const pending = [
    ...timeline.filter((t) => !t.done).map((t) => ({ id: t.id, name: t.name, emoji: t.emoji, note: t.skipped ? 'skipped' : t.start ?? '' })),
    ...habits.filter((h) => !h.done).map((h) => ({ id: h.habit.id, name: h.habit.name, emoji: h.habit.emoji || '🌱', note: h.skipped ? 'skipped' : 'anytime' })),
  ]
  if (!pending.length) return <p className="empty">Everything is done or out of the way. Look at you 🌸</p>
  return (
    <ul className="list reorg">
      {pending.map((p) => (
        <li key={p.id}><button onClick={() => { haptic(); onPick(p.id) }}>
          <span aria-hidden>{p.emoji}</span><b>{p.name}</b><small>{p.note}</small><span aria-hidden>›</span>
        </button></li>
      ))}
    </ul>
  )
}

/** Escolher o top 3: toca para pôr ou tirar a estrela. */
export function TopPicker({ open, onClose, day, ids, timeline, habits }: { open: boolean; onClose: () => void; day: string; ids: string[]; timeline: TimelineItem[]; habits: HabitItem[] }) {
  const items = [
    ...timeline.filter((t) => !t.skipped).map((t) => ({ id: t.id, name: t.name, emoji: t.emoji, note: t.start ?? '', done: t.done })),
    ...habits.filter((h) => !h.skipped).map((h) => ({ id: h.habit.id, name: h.habit.name, emoji: h.habit.emoji || '🌱', note: 'anytime', done: h.done })),
  ]
  return (
    <Sheet open={open} onClose={onClose} title="Your top 3 today">
      <p className="small muted center">The three that would make today feel like a win.</p>
      <ul className="list reorg">
        {items.map((p) => {
          const on = ids.includes(p.id)
          return (
            <li key={p.id}><button aria-pressed={on} onClick={async () => {
              haptic(); const r = await togglePriority(day, p.id)
              if (r === 'full') toast('Top 3 is full. Tap one to remove it first 💭')
              else if (r === 'added' && ids.length === 2) { toast('Top 3 set. You’ve got this ⭐'); onClose() }
            }}>
              <span aria-hidden>{p.emoji}</span><b>{p.name}</b><small>{p.note}</small><span aria-hidden className={`star ${on ? 'on' : ''}`}>{on ? '⭐' : '☆'}</span><Tick />
            </button></li>
          )
        })}
      </ul>
    </Sheet>
  )
}
