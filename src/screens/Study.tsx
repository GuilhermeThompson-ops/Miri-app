import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, remove, save, uid, type StudyPlan } from '../lib/db'
import { studySummary } from '../lib/goals'
import { WEEKDAYS_SHORT } from '../lib/dates'
import { haptic } from '../lib/haptics'
import { Sheet } from '../components/Sheet'

export function StudyPlanView() {
  const data = useLiveQuery(() => studySummary(), [])
  const settings = useLiveQuery(() => db.settings.toArray(), [])
  const [add, setAdd] = useState<{ wd: number } | null>(null)
  const [newType, setNewType] = useState(false)
  const [form, setForm] = useState({ type: '', min: 30, name: '', emoji: '📝' })
  if (!data) return null
  const order = [1, 2, 3, 4, 5, 6, 0]
  const extras = settings?.find((s) => s.id.endsWith('seeded-extras'))
  const setGoal = async (h: number) => { if (extras) await save('settings', { ...extras, data: { ...extras.data, weeklyStudyGoalHours: Math.max(1, h) } }) }
  return (
    <>
      <div className="card study-goal">
        <div><b>Weekly goal</b><small className="muted">{(data.weekMin / 60).toFixed(1)}h done this week</small></div>
        <div className="stepper"><button onClick={() => { haptic(); setGoal(data.goalH - 1) }}>−</button><b>{data.goalH}h</b><button onClick={() => { haptic(); setGoal(data.goalH + 1) }}>+</button></div>
      </div>
      <div className="bar thick"><i style={{ width: `${Math.min(100, (data.weekMin / 60 / data.goalH) * 100)}%` }} /></div>

      <h3 className="section-title">This week by type</h3>
      <ul className="list">
        {data.types.map((t) => (
          <li key={t.id}><span className="li-emoji">{t.emoji}</span><div><b>{t.name}</b><small>{((data.byType.get(t.id) || 0) / 60).toFixed(1)}h</small></div></li>
        ))}
        <li className="press" onClick={() => { setForm({ ...form, name: '', emoji: '📝' }); setNewType(true) }}><span className="li-emoji">＋</span><div><b>New study type</b><small>e.g. Podcast, Grammar</small></div></li>
      </ul>

      <h3 className="section-title">What to study each day</h3>
      {order.map((wd) => {
        const items = data.plan.filter((p) => p.weekday === wd)
        return (
          <div key={wd} className="plan-day">
            <span className="plan-day-label">{WEEKDAYS_SHORT[wd]}</span>
            <div className="chip-row">
              {items.map((p) => {
                const t = data.types.find((x) => x.id === p.type_id)
                return <button key={p.id} className="on" onClick={async () => { haptic(); await remove('study_plan', p.id) }} aria-label={`Remove ${t?.name}`}>{t?.emoji} {p.minutes}m ✕</button>
              })}
              <button onClick={() => { setForm({ ...form, type: data.types[0]?.id || '', min: 30 }); setAdd({ wd }) }}>＋</button>
            </div>
          </div>
        )
      })}

      <Sheet open={!!add} onClose={() => setAdd(null)} title={add ? `Add to ${WEEKDAYS_SHORT[add.wd]}` : ''}
        actions={<button className="btn primary" onClick={async () => { await save('study_plan', { id: uid(), weekday: add!.wd, type_id: form.type, minutes: form.min } as StudyPlan); haptic(); setAdd(null) }}>Add</button>}>
        <div className="chip-row">{data.types.map((t) => <button key={t.id} className={form.type === t.id ? 'on' : ''} onClick={() => setForm({ ...form, type: t.id })}>{t.emoji} {t.name}</button>)}</div>
        <div className="stepper big"><button onClick={() => setForm({ ...form, min: Math.max(5, form.min - 5) })}>−5</button><b>{form.min} min</b><button onClick={() => setForm({ ...form, min: form.min + 5 })}>+5</button></div>
      </Sheet>
      <Sheet open={newType} onClose={() => setNewType(false)} title="New study type"
        actions={<button className="btn primary" disabled={!form.name.trim()} onClick={async () => { await save('study_session_types', { id: uid(), name: form.name.trim(), emoji: form.emoji, sort: data.types.length }); haptic(); setNewType(false) }}>Save</button>}>
        <label className="field"><span>Name</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Podcast, Grammar, Series…" /></label>
        <div className="chip-row">{['📝', '🎙️', '📺', '🎵', '✍️', '📖', '🧠'].map((e) => <button key={e} className={form.emoji === e ? 'on' : ''} onClick={() => setForm({ ...form, emoji: e })}>{e}</button>)}</div>
      </Sheet>
    </>
  )
}
