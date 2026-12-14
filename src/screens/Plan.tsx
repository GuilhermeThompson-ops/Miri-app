import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Appointment, type Block, type Habit } from '../lib/db'
import { addDays, dayKey, shortDay, toMinutes, weekdayOf, WEEKDAYS_LETTER, WEEKDAYS_SHORT } from '../lib/dates'
import { AppointmentEditor, BlockEditor, HabitEditor } from '../components/Editors'
import { haptic } from '../lib/haptics'
import { Header } from '../components/Header'
import { Sheet } from '../components/Sheet'
import { Tick } from '../components/Tick'
import type { LevelMap } from '../lib/calc'

const ORDER = [1, 2, 3, 4, 5, 6, 0]

/** Em quais níveis o item aparece, em palavras curtas. */
function levelsText(levels?: LevelMap | null) {
  const part = (name: string, g?: { minutes?: number | null; target?: number | null }) => g ? `${name}${g.minutes ? ` ${g.minutes} min` : g.target ? ` ${g.target}` : ''}` : ''
  const out = ['Full', part('Light', levels?.light), part('Minimum', levels?.minimum)].filter(Boolean)
  return out.length === 1 ? 'Full days only' : out.join(' · ')
}

/** Plan: a semana como ela pensa nela. Compromissos no topo, depois cada dia, depois os hábitos. */
export function Plan() {
  const today = dayKey()
  const [wd, setWd] = useState(weekdayOf(today))
  const [addOpen, setAddOpen] = useState(false)
  const [allDates, setAllDates] = useState(false)
  const habits = useLiveQuery(() => db.habits.toArray().then((r) => r.filter((h) => !h.deleted_at).sort((a, b) => a.sort - b.sort)), []) || []
  const blocks = useLiveQuery(() => db.routine_blocks.toArray().then((r) => r.filter((b) => !b.deleted_at)), []) || []
  const appts = useLiveQuery(() => db.appointments.where('day').between(today, addDays(today, 90), true, true).toArray()
    .then((r) => r.filter((a) => !a.deleted_at).sort((a, b) => (a.day + (a.start_time || '')).localeCompare(b.day + (b.start_time || '')))), [today]) || []
  const [ed, setEd] = useState<{ k: 'appt' | 'block' | 'habit' | null; row?: Appointment | Block | Habit | null }>({ k: null })

  // o próximo dia com esse dia da semana (hoje conta)
  const dateOf = (w: number) => addDays(today, (w - weekdayOf(today) + 7) % 7)
  const date = dateOf(wd)
  const dayItems = [
    ...blocks.filter((b) => b.days.includes(wd)).map((b) => ({ key: 'b' + b.id, time: b.start_time, end: b.end_time, emoji: b.emoji || '✨', name: b.name, note: b.paused ? 'paused' : levelsText(b.levels), paused: !!b.paused, open: () => setEd({ k: 'block', row: b }) })),
    ...appts.filter((a) => a.day === date).map((a) => ({ key: 'a' + a.id, time: a.start_time || '', end: a.end_time, emoji: a.emoji || '📌', name: a.title, note: 'appointment, only this day', paused: false, open: () => setEd({ k: 'appt', row: a }) })),
  ].sort((x, y) => (toMinutes(x.time) ?? 9999) - (toMinutes(y.time) ?? 9999))
  const coming = allDates ? appts : appts.slice(0, 4)
  const when = (d: string) => (d === today ? 'Today' : d === addDays(today, 1) ? 'Tomorrow' : shortDay(d))
  const add = (k: 'appt' | 'block' | 'habit') => { setAddOpen(false); setEd({ k, row: null }) }

  return (
    <div className="plan">
      <Header eyebrow="Your week, your rules" title="Plan" right={<button className="add-btn" aria-label="Add something" onClick={() => { haptic(); setAddOpen(true) }}><svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg><Tick /></button>} />

      <div className="plan-cols">
        <div>
          <div className="list-head"><h3 className="section-title">Coming up</h3>{appts.length > 4 && <button className="link small" onClick={() => setAllDates((v) => !v)}>{allDates ? 'Show less' : `See all (${appts.length})`}</button>}</div>
          {appts.length === 0 ? <button className="card empty-add" onClick={() => add('appt')}><span aria-hidden>💅</span><span><b>Nothing coming up</b><small>Nails, classes, exams… tap to add one</small></span></button> : (
            <ul className="list">
              {coming.map((a) => (
                <li key={a.id} className="press" onClick={() => setEd({ k: 'appt', row: a })}>
                  <span className="li-emoji" aria-hidden>{a.emoji}</span>
                  <div><b>{a.title}</b><small>{when(a.day)}{a.start_time ? ` · ${a.start_time}` : ''}{a.end_time ? `-${a.end_time}` : ''}</small></div>
                  <span className="chev" aria-hidden>›</span>
                </li>
              ))}
            </ul>
          )}


          <h3 className="section-title">My week</h3>
          <div className="day-pills" role="tablist" aria-label="Day of the week">
            {ORDER.map((d) => <button key={d} role="tab" aria-selected={wd === d} className={`${wd === d ? 'on' : ''} ${d === weekdayOf(today) ? 'is-today' : ''}`} onClick={() => { haptic(); setWd(d) }}>{WEEKDAYS_SHORT[d]}<Tick /></button>)}
          </div>
          <p className="small muted week-date">{date === today ? 'Today' : shortDay(date)} · tap anything to change it for every week</p>
          <ul className="list">
            {dayItems.map((it) => (
              <li key={it.key} className={`press ${it.paused ? 'paused' : ''}`} onClick={it.open}>
                <span className="li-time">{it.time || '·'}</span>
                <span className="li-emoji" aria-hidden>{it.emoji}</span>
                <div><b>{it.name}</b><small>{it.end ? `until ${it.end} · ` : ''}{it.note}</small></div>
                <span className="chev" aria-hidden>›</span>
              </li>
            ))}
            {dayItems.length === 0 && <li className="empty-li">Nothing on {WEEKDAYS_SHORT[wd]} yet</li>}
          </ul>
          <button className="btn soft wide" onClick={() => setEd({ k: 'block', row: null })}>+ Add to {WEEKDAYS_SHORT[wd]}</button>
        </div>

        <div>
          <h3 className="section-title">Habits</h3>
          <ul className="list">
            {habits.map((h) => (
              <li key={h.id} className={`press ${h.paused ? 'paused' : ''}`} onClick={() => setEd({ k: 'habit', row: h })}>
                <span className="li-emoji" aria-hidden>{h.emoji}</span>
                <div><b>{h.name}</b>
                  <small className="dots">{ORDER.map((d) => <i key={d} className={h.days.includes(d) ? 'on' : ''}>{WEEKDAYS_LETTER[d]}</i>)}
                    {h.kind === 'count' ? ` · ${h.target} ${h.unit}/day` : ''}{h.paused ? ' · paused' : ''}</small>
                </div>
                <span className="chev" aria-hidden>›</span>
              </li>
            ))}
            {habits.length === 0 && <li className="empty-li">No habits yet</li>}
          </ul>
        </div>
      </div>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Add something">
        <div className="add-grid">
          <button onClick={() => add('appt')}><span>📝</span><b>Appointment or exam</b><small>Just one day: nails, class, exam…</small></button>
          <button onClick={() => add('block')}><span>⏰</span><b>Routine</b><small>Repeats on the days you pick</small></button>
          <button onClick={() => add('habit')}><span>🌱</span><b>Habit</b><small>Something small to build, anytime</small></button>
        </div>
      </Sheet>
      <AppointmentEditor open={ed.k === 'appt'} appt={ed.row as Appointment} defaultDay={date} onClose={() => setEd({ k: null })} />
      <BlockEditor open={ed.k === 'block'} block={ed.row as Block} habits={habits} defaultDay={wd} onClose={() => setEd({ k: null })} />
      <HabitEditor open={ed.k === 'habit'} habit={ed.row as Habit} onClose={() => setEd({ k: null })} />
    </div>
  )
}
