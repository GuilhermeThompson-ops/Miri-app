import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { getTimer, logStudy, startTimer, stopTimer, studySummary, cancelTimer } from '../lib/goals'
import { haptic } from '../lib/haptics'
import { toast } from './Toast'
import { Sheet } from './Sheet'
import { db } from '../lib/db'

const fmt = (ms: number) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }

export function StudyCard({ day, isToday, onStudied }: { day: string; isToday: boolean; onStudied: () => void }) {
  const data = useLiveQuery(() => studySummary(day), [day])
  const fa = useLiveQuery(() => db.settings.toArray().then((r) => r.find((x) => x.id.endsWith('-fa-today'))?.data as { day?: string; reviews?: number } | undefined), [])
  const faDone = fa?.day === day
  const [timer, setTimer] = useState(getTimer())
  const [, tick] = useState(0)
  const [logOpen, setLogOpen] = useState(false)
  const [logType, setLogType] = useState('')
  const [logMin, setLogMin] = useState(20)
  useEffect(() => { if (!timer) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t) }, [timer])
  if (!data || (!data.todayPlan.length && !timer && !data.todayMin && !faDone)) return null
  const planned = data.todayPlan.reduce((a, p) => a + p.minutes, 0)
  const typeName = (id: string) => data.types.find((t) => t.id === id)
  const runningType = timer ? typeName(timer.typeId) : undefined

  return (
    <section className="study card">
      <div className="study-head">
        <b>📚 English {isToday ? 'today' : 'this day'}</b>
        <span>{data.todayMin}{planned ? `/${planned}` : ''} min</span>
      </div>
      {timer ? (
        <div className="timer">
          <span className="timer-type">{runningType?.emoji} {runningType?.name}</span>
          <span className="timer-clock">{fmt(Date.now() - timer.startedAt)}</span>
          <div className="timer-actions">
            <button className="btn ghost" onClick={() => { haptic(); cancelTimer(); setTimer(null) }}>Cancel</button>
            <button className="btn primary" onClick={async () => { haptic(2); const m = await stopTimer(); setTimer(null); if (m >= 1) { toast(`${m} min saved. Look at you studying! 📚`); onStudied() } else toast('Less than a minute… we’ll pretend that didn’t happen 🙈') }}>Stop & save</button>
          </div>
        </div>
      ) : (
        <ul className="study-rows">
          {data.todayPlan.map((p) => {
            const t = typeName(p.type_id); const doneMin = data.todayByType.get(p.type_id) || 0
            return (
              <li key={p.id}>
                <span className="st-emoji">{t?.emoji}</span>
                <div><b>{t?.name}</b><div className="bar"><i style={{ width: `${Math.min(100, (doneMin / p.minutes) * 100)}%` }} /></div><small>{doneMin}/{p.minutes} min</small></div>
                {isToday && <button className="play" aria-label={`Start ${t?.name}`} onClick={() => { haptic(); startTimer(p.type_id); setTimer(getTimer()) }}>▶</button>}
              </li>
            )
          })}
        </ul>
      )}
      {!timer && <button className="link small" onClick={() => { setLogType(data.todayPlan[0]?.type_id || data.types[0]?.id || ''); setLogOpen(true) }}>+ Log minutes by hand</button>}
      <p className={`fa-note ${faDone ? 'done' : ''}`}>{faDone ? `Done in Frase a Frase · ${fa?.reviews} reviews 💖` : 'Study in Frase a Frase. I’ll tick this for you ✨'}</p>
      <p className="study-week small muted">This week: {(data.weekMin / 60).toFixed(1)}h of {data.goalH}h</p>

      <Sheet open={logOpen} onClose={() => setLogOpen(false)} title="Log study time"
        actions={<button className="btn primary" onClick={async () => { await logStudy(logType, logMin, day); haptic(); setLogOpen(false); toast('Saved! 📚'); onStudied() }}>Save</button>}>
        <div className="chip-row">
          {data.types.map((t) => <button key={t.id} className={logType === t.id ? 'on' : ''} onClick={() => { haptic(); setLogType(t.id) }}>{t.emoji} {t.name}</button>)}
        </div>
        <div className="stepper big">
          <button onClick={() => { haptic(); setLogMin(Math.max(5, logMin - 5)) }}>−5</button>
          <b>{logMin} min</b>
          <button onClick={() => { haptic(); setLogMin(logMin + 5) }}>+5</button>
        </div>
      </Sheet>
    </section>
  )
}
