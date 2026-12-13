import { useMemo } from 'react'
import { addDays, shortDay, weekStart, weekdayOf } from '../lib/dates'
import type { Habit } from '../lib/db'
import { toast } from './Toast'
import { haptic } from '../lib/haptics'

const BLOOMS = ['🌸', '🌺', '🌻', '🌼', '💐', '🌷', '🪷']
const HABIT_BLOOMS = ['🌹', '🌻', '🌼', '🌺', '🪻', '🌸', '💐', '🏵️', '🌷', '🍀', '🪷', '🌵']

type Hist = { habits: Habit[]; days: string[]; isDone: (h: Habit, d: string) => boolean; isScheduled: (h: Habit, d: string) => boolean; perDay: { day: string; scheduled: number; done: number }[] }

function plant(r: number, day: string) {
  if (r <= 0) return null
  if (r < 0.34) return '🌱'
  if (r < 0.67) return '🌿'
  if (r < 1) return '🌷'
  return BLOOMS[Number(day.slice(8)) % BLOOMS.length]
}

/** Jardim do mês: cada dia vira uma plantinha que cresce com o quanto ela cumpriu. Semana perfeita de um hábito = flor especial. */
export function Garden({ data, today, monthLabel }: { data: Hist; today: string; monthLabel: string }) {
  const first = data.days[0]
  const lead = (weekdayOf(first) + 6) % 7
  const perfectDays = data.perDay.filter((d) => d.scheduled > 0 && d.done === d.scheduled).length
  const flowers = data.perDay.filter((d) => d.scheduled && d.done / d.scheduled >= 0.67).length

  const weeks = useMemo(() => {
    const out: { start: string; blooms: { h: Habit; emoji: string }[]; tree: boolean; complete: boolean }[] = []
    for (let ws = weekStart(first); ws <= data.days[data.days.length - 1] && ws <= today; ws = addDays(ws, 7)) {
      const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i))
      const past = days[6] < today
      const blooms: { h: Habit; emoji: string }[] = []
      let allPerfect = data.habits.length > 0
      data.habits.forEach((h, i) => {
        const sch = days.filter((d) => data.isScheduled(h, d))
        const ok = sch.length > 0 && sch.every((d) => d <= today && data.isDone(h, d))
        if (ok) blooms.push({ h, emoji: HABIT_BLOOMS[i % HABIT_BLOOMS.length] })
        else if (sch.length) allPerfect = false
      })
      out.push({ start: ws, blooms, tree: allPerfect && past, complete: past })
    }
    return out
  }, [data, first, today])

  return (
    <div className="garden-wrap">
      <div className="garden card">
        <div className="garden-head">
          <h3 className="card-title">{monthLabel} garden</h3>
          <span className="garden-count">🌸 {flowers} · ✨ {perfectDays}</span>
        </div>
        <div className="garden-grid">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => <small key={i}>{l}</small>)}
          {Array.from({ length: lead }, (_, i) => <span key={'e' + i} />)}
          {data.perDay.map((d, i) => {
            const future = d.day > today
            const r = d.scheduled ? d.done / d.scheduled : 0
            const p = future ? null : plant(r, d.day)
            return (
              <button key={d.day} className={`plot ${future ? 'future' : ''} ${d.day === today ? 'is-today' : ''} ${r >= 1 ? 'perfect' : ''}`}
                onClick={() => { haptic(); toast(future ? `${shortDay(d.day)}: not planted yet 🌰` : `${shortDay(d.day)}: ${d.done}/${d.scheduled} habits ${r >= 1 ? '✨' : p ? '🌱' : ''}`) }}>
                <span className="soil" />
                {p && <span className="sprout" style={{ animationDelay: `${i * 25}ms`, fontSize: r >= 1 ? 24 : r >= 0.67 ? 21 : 17 }}>{p}</span>}
                <em>{Number(d.day.slice(8))}</em>
              </button>
            )
          })}
        </div>
        {flowers >= 5 && <div className="garden-pup" aria-hidden>🐶</div>}
        <p className="small muted garden-hint">Every habit you finish waters today’s plant. 100% days bloom 🌸</p>
      </div>

      <h3 className="section-title">Weekly flower beds</h3>
      {weeks.map((w) => (
        <div className="bed card" key={w.start}>
          <div className="bed-head"><b>Week of {shortDay(w.start).replace(/^\w+ /, '')}</b>{w.tree && <span className="tree">🌳 perfect week!</span>}</div>
          {w.blooms.length ? (
            <div className="bed-row">
              {w.blooms.map(({ h, emoji }, i) => (
                <span key={h.id} className="bloom" style={{ animationDelay: `${i * 70}ms` }} title={h.name}>
                  <i>{emoji}</i><small>{h.name}</small>
                </span>
              ))}
            </div>
          ) : <p className="small muted">{w.complete ? 'No full-week habits here. This week we fight back! 💪' : 'Do a habit every scheduled day this week to grow its flower 🌱'}</p>}
        </div>
      ))}
    </div>
  )
}
