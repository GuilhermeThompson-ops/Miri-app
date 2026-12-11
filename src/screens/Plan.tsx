import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Appointment, type Block, type Habit } from '../lib/db'
import { addDays, dayKey, shortDay, toMinutes, weekdayOf, WEEKDAYS_LETTER, WEEKDAYS_SHORT } from '../lib/dates'
import { AppointmentEditor, BlockEditor, HabitEditor } from '../components/Editors'
import { haptic } from '../lib/haptics'
import { Puppy } from '../components/Deco'
import { StudyPlanView } from './Study'

type Tab = 'appts' | 'routine' | 'habits' | 'study'

export function Plan() {
  const [tab, setTab] = useState<Tab>('routine')
  const today = dayKey()
  const [wd, setWd] = useState(weekdayOf(today))
  const habits = useLiveQuery(() => db.habits.toArray().then((r) => r.filter((h) => !h.deleted_at).sort((a, b) => a.sort - b.sort)), []) || []
  const blocks = useLiveQuery(() => db.routine_blocks.toArray().then((r) => r.filter((b) => !b.deleted_at)), []) || []
  const appts = useLiveQuery(() => db.appointments.where('day').between(today, addDays(today, 60), true, true).toArray()
    .then((r) => r.filter((a) => !a.deleted_at).sort((a, b) => (a.day + (a.start_time || '')).localeCompare(b.day + (b.start_time || '')))), [today]) || []
  const [ed, setEd] = useState<{ k: 'appt' | 'block' | 'habit' | null; row?: Appointment | Block | Habit | null }>({ k: null })
  const dayBlocks = blocks.filter((b) => b.days.includes(wd)).sort((a, b) => (toMinutes(a.start_time) ?? 0) - (toMinutes(b.start_time) ?? 0))
  const order = [1, 2, 3, 4, 5, 6, 0]
  const groups = appts.reduce<Record<string, Appointment[]>>((acc, a) => { (acc[a.day] ||= []).push(a); return acc }, {})

  return (
    <div className="plan">
      <header className="top"><div><p className="eyebrow">Your week, your rules</p><h1>Plan</h1></div></header>
      <div className="seg">
        {([['routine', 'Routine'], ['habits', 'Habits'], ['study', 'Study'], ['appts', 'Dates']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => { haptic(); setTab(k) }}>{l}</button>
        ))}
      </div>

      {tab === 'routine' && <>
        <div className="day-pills">
          {order.map((d) => <button key={d} className={wd === d ? 'on' : ''} onClick={() => { haptic(); setWd(d) }}>{WEEKDAYS_SHORT[d]}</button>)}
        </div>
        <ul className="list">
          {dayBlocks.map((b) => (
            <li key={b.id} className="press" onClick={() => setEd({ k: 'block', row: b })}>
              <span className="li-emoji">{b.emoji}</span>
              <div><b>{b.name}</b><small>{b.start_time}{b.end_time ? ` – ${b.end_time}` : ''} · {b.days.length === 7 ? 'every day' : order.filter((d) => b.days.includes(d)).map((d) => WEEKDAYS_SHORT[d]).join(' ')}</small></div>
              <span className="chev">›</span>
            </li>
          ))}
          {dayBlocks.length === 0 && <li className="empty-li">No blocks on {WEEKDAYS_SHORT[wd]} yet</li>}
        </ul>
        <button className="btn soft wide" onClick={() => setEd({ k: 'block', row: null })}>+ Add a block</button>
      </>}

      {tab === 'habits' && <>
        <ul className="list">
          {habits.map((h) => (
            <li key={h.id} className={`press ${h.paused ? 'paused' : ''}`} onClick={() => setEd({ k: 'habit', row: h })}>
              <span className="li-emoji">{h.emoji}</span>
              <div><b>{h.name}</b>
                <small className="dots">{order.map((d) => <i key={d} className={h.days.includes(d) ? 'on' : ''}>{WEEKDAYS_LETTER[d]}</i>)}
                  {h.kind === 'count' ? ` · ${h.target} ${h.unit}/day` : ''}{h.paused ? ' · paused' : ''}</small>
              </div>
              <span className="chev">›</span>
            </li>
          ))}
        </ul>
        <button className="btn soft wide" onClick={() => setEd({ k: 'habit', row: null })}>+ New habit</button>
      </>}

      {tab === 'study' && <StudyPlanView />}

      {tab === 'appts' && <>
        {appts.length === 0 && <div className="empty big"><Puppy size={64} /><p>No appointments coming up.<br />Nails, eyebrows, classes… add them here!</p></div>}
        {Object.entries(groups).map(([d, list]) => (
          <div key={d}>
            <h3 className="section-title">{d === today ? 'Today' : d === addDays(today, 1) ? 'Tomorrow' : shortDay(d)}</h3>
            <ul className="list">
              {list.map((a) => (
                <li key={a.id} className="press" onClick={() => setEd({ k: 'appt', row: a })}>
                  <span className="li-emoji">{a.emoji}</span>
                  <div><b>{a.title}</b><small>{a.start_time || 'Any time'}{a.end_time ? ` – ${a.end_time}` : ''}{a.notes ? ` · ${a.notes}` : ''}</small></div>
                  <span className="chev">›</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <button className="btn soft wide" onClick={() => setEd({ k: 'appt', row: null })}>+ New appointment</button>
      </>}

      <AppointmentEditor open={ed.k === 'appt'} appt={ed.row as Appointment} onClose={() => setEd({ k: null })} />
      <BlockEditor open={ed.k === 'block'} block={ed.row as Block} habits={habits} defaultDay={wd} onClose={() => setEd({ k: null })} />
      <HabitEditor open={ed.k === 'habit'} habit={ed.row as Habit} onClose={() => setEd({ k: null })} />
    </div>
  )
}
