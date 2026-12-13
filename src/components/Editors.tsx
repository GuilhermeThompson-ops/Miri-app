import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'
import { db, remove, save, uid, type Appointment, type Block, type Habit } from '../lib/db'
import { withHistory, type LevelMap } from '../lib/calc'
import { WEEKDAYS_LETTER, dayKey } from '../lib/dates'
import { haptic } from '../lib/haptics'
import { toast } from './Toast'

const EMOJIS = ['✨', '📚', '🏋️‍♀️', '💼', '🧹', '🧴', '💧', '📖', '🌙', '⏰', '💅', '💇‍♀️', '🩺', '🎓', '🛍️', '🍝', '🧘‍♀️', '🐶', '🌸', '💖', '📝', '🎧', '🚶‍♀️', '🛁']

export function Days({ value, onChange }: { value: number[]; onChange: (d: number[]) => void }) {
  const order = [1, 2, 3, 4, 5, 6, 0]
  return (
    <div className="days">
      {order.map((d) => (
        <button key={d} type="button" className={value.includes(d) ? 'on' : ''}
          onClick={() => { haptic(); onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort()) }}>
          {WEEKDAYS_LETTER[d]}
        </button>
      ))}
    </div>
  )
}

function EmojiRow({ value, onChange }: { value: string; onChange: (e: string) => void }) {
  return (
    <div className="emoji-row">
      {EMOJIS.map((e) => <button type="button" key={e} className={value === e ? 'on' : ''} onClick={() => { haptic(); onChange(e) }}>{e}</button>)}
    </div>
  )
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle-row">
      <span>{label}</span>
      <input type="checkbox" role="switch" {...{ switch: '' }} checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

/** Em quais níveis o item aparece e com qual meta (Full é sempre o item inteiro). */
function LevelsField({ value, onChange, unit }: { value: LevelMap; onChange: (v: LevelMap) => void; unit: 'count' | 'minutes'; }) {
  const row = (key: 'light' | 'minimum', label: string) => {
    const on = !!value[key]
    const g = value[key] || {}
    const num = unit === 'count' ? g.target : g.minutes
    return (
      <div className="level-row">
        <label className="toggle-row">
          <span>{label}</span>
          <input type="checkbox" role="switch" {...{ switch: '' }} checked={on}
            onChange={(e) => { const v = { ...value }; if (e.target.checked) v[key] = {}; else delete v[key]; onChange(v) }} />
        </label>
        {on && (
          <label className="field inline"><span>{unit === 'count' ? 'Goal that day' : 'Minutes that day'} (optional)</span>
            <input type="number" inputMode="numeric" min={1} value={num ?? ''} placeholder="same"
              onChange={(e) => { const n = Number(e.target.value) || null; onChange({ ...value, [key]: unit === 'count' ? { target: n } : { minutes: n } }) }} />
          </label>
        )}
      </div>
    )
  }
  return (
    <div className="field levels-field">
      <span>Also on lighter days</span>
      {row('light', '🌿 Light days')}
      {row('minimum', '💖 Minimum days')}
    </div>
  )
}

export function HabitEditor({ habit, open, onClose }: { habit?: Habit | null; open: boolean; onClose: () => void }) {
  const [h, setH] = useState<Partial<Habit>>({})
  useEffect(() => {
    if (open) setH(habit ?? { name: '', emoji: '✨', days: [0, 1, 2, 3, 4, 5, 6], kind: 'check', paused: false, reminder: true, sort: Date.now() % 100000, levels: { light: {} } })
  }, [open, habit])
  const ok = (h.name || '').trim().length > 0 && (h.days || []).length > 0
  return (
    <Sheet open={open} onClose={onClose} title={habit ? 'Edit habit' : 'New habit'}
      actions={<>
        {habit && <button className="btn ghost danger" onClick={async () => { await remove('habits', habit.id); haptic(); toast('Habit deleted'); onClose() }}>Delete</button>}
        <button className="btn primary" disabled={!ok} onClick={async () => {
          const next = { ...(h as Habit), id: h.id || uid(), name: h.name!.trim() }
          const prev = h.id ? await db.habits.get(h.id) : null
          await save('habits', withHistory(prev, next, dayKey())); haptic(); onClose()
        }}>Save</button>
      </>}>
      <label className="field"><span>Name</span><input value={h.name || ''} placeholder="e.g. Skin care" onChange={(e) => setH({ ...h, name: e.target.value })} /></label>
      <EmojiRow value={h.emoji || ''} onChange={(emoji) => setH({ ...h, emoji })} />
      <div className="field"><span>Days</span><Days value={h.days || []} onChange={(days) => setH({ ...h, days })} /></div>
      <label className="field"><span>Time (optional)</span><input type="time" value={h.time || ''} onChange={(e) => setH({ ...h, time: e.target.value || null })} /></label>
      <div className="seg small">
        <button className={h.kind !== 'count' ? 'on' : ''} onClick={() => setH({ ...h, kind: 'check' })}>Check off</button>
        <button className={h.kind === 'count' ? 'on' : ''} onClick={() => setH({ ...h, kind: 'count', target: h.target || 8, unit: h.unit || 'times' })}>Count</button>
      </div>
      {h.kind === 'count' && (
        <div className="row2">
          <label className="field"><span>Daily goal</span><input type="number" inputMode="numeric" min={1} value={h.target ?? 1} onChange={(e) => setH({ ...h, target: Number(e.target.value) || 1 })} /></label>
          <label className="field"><span>Unit</span><input value={h.unit || ''} onChange={(e) => setH({ ...h, unit: e.target.value })} /></label>
        </div>
      )}
      <LevelsField value={h.levels || {}} unit={h.kind === 'count' ? 'count' : 'minutes'} onChange={(levels) => setH({ ...h, levels })} />
      <Toggle label="Reminders" value={h.reminder ?? true} onChange={(reminder) => setH({ ...h, reminder })} />
      <Toggle label="Paused (your history stays safe)" value={h.paused ?? false} onChange={(paused) => setH({ ...h, paused })} />
      <Toggle label="Private (Miri’s AI never sees the name)" value={h.private ?? false} onChange={(p) => setH({ ...h, private: p })} />
    </Sheet>
  )
}

export function BlockEditor({ block, open, onClose, habits, defaultDay }: { block?: Block | null; open: boolean; onClose: () => void; habits: Habit[]; defaultDay?: number }) {
  const [b, setB] = useState<Partial<Block>>({})
  useEffect(() => {
    if (open) setB(block ?? { name: '', emoji: '✨', days: defaultDay != null ? [defaultDay] : [1, 2, 3, 4, 5], start_time: '09:00', reminder: true, sort: 0, levels: { light: {} } })
  }, [open, block, defaultDay])
  const ok = (b.name || '').trim() && b.start_time && (b.days || []).length
  return (
    <Sheet open={open} onClose={onClose} title={block ? 'Edit routine block' : 'New routine block'}
      actions={<>
        {block && <button className="btn ghost danger" onClick={async () => { await remove('routine_blocks', block.id); haptic(); toast('Block deleted'); onClose() }}>Delete</button>}
        <button className="btn primary" disabled={!ok} onClick={async () => {
          const next = { ...(b as Block), id: b.id || uid(), name: b.name!.trim() }
          const prev = b.id ? await db.routine_blocks.get(b.id) : null
          await save('routine_blocks', withHistory(prev, next, dayKey())); haptic(); onClose()
        }}>Save</button>
      </>}>
      <label className="field"><span>Name</span><input value={b.name || ''} placeholder="e.g. Study English" onChange={(e) => setB({ ...b, name: e.target.value })} /></label>
      <EmojiRow value={b.emoji || ''} onChange={(emoji) => setB({ ...b, emoji })} />
      <div className="row2">
        <label className="field"><span>Starts</span><input type="time" value={b.start_time || ''} onChange={(e) => setB({ ...b, start_time: e.target.value })} /></label>
        <label className="field"><span>Ends</span><input type="time" value={b.end_time || ''} onChange={(e) => setB({ ...b, end_time: e.target.value || null })} /></label>
      </div>
      <div className="field"><span>Days</span><Days value={b.days || []} onChange={(days) => setB({ ...b, days })} /></div>
      <label className="field"><span>Counts as habit</span>
        <select value={b.habit_id || ''} onChange={(e) => setB({ ...b, habit_id: e.target.value || null })}>
          <option value="">None</option>
          {habits.filter((h) => h.kind === 'check').map((h) => <option key={h.id} value={h.id}>{h.emoji} {h.name}</option>)}
        </select>
      </label>
      <label className="field"><span>Type</span>
        <select value={b.category || ''} onChange={(e) => setB({ ...b, category: e.target.value || null })}>
          <option value="">Other</option><option value="study">Study</option><option value="gym">Gym</option><option value="work">Work</option>
        </select>
      </label>
      <LevelsField value={b.levels || {}} unit="minutes" onChange={(levels) => setB({ ...b, levels })} />
      <Toggle label="Reminders" value={b.reminder ?? true} onChange={(reminder) => setB({ ...b, reminder })} />
      <Toggle label="Paused (your history stays safe)" value={b.paused ?? false} onChange={(paused) => setB({ ...b, paused })} />
      <Toggle label="Private (Miri’s AI never sees the name)" value={b.private ?? false} onChange={(p) => setB({ ...b, private: p })} />
    </Sheet>
  )
}

const LEADS: [number, string][] = [[15, '15 min'], [30, '30 min'], [60, '1 hour'], [120, '2 hours'], [1440, '1 day']]

export function AppointmentEditor({ appt, open, onClose, defaultDay }: { appt?: Appointment | null; open: boolean; onClose: () => void; defaultDay?: string }) {
  const [a, setA] = useState<Partial<Appointment>>({})
  useEffect(() => {
    if (open) setA(appt ?? { title: '', emoji: '💅', day: defaultDay || dayKey(), start_time: '10:00', reminder: true, lead_min: 60, eve: false })
  }, [open, appt, defaultDay])
  const ok = (a.title || '').trim() && a.day
  return (
    <Sheet open={open} onClose={onClose} title={appt ? 'Edit appointment' : 'New appointment'}
      actions={<>
        {appt && <button className="btn ghost danger" onClick={async () => { await remove('appointments', appt.id); haptic(); toast('Appointment deleted'); onClose() }}>Delete</button>}
        <button className="btn primary" disabled={!ok} onClick={async () => {
          await save('appointments', { ...(a as Appointment), id: a.id || uid(), title: a.title!.trim() }); haptic(); toast('Saved 💖'); onClose()
        }}>Save</button>
      </>}>
      <label className="field"><span>What</span><input value={a.title || ''} placeholder="Nails, eyebrows, class, exam…" onChange={(e) => setA({ ...a, title: e.target.value })} /></label>
      <EmojiRow value={a.emoji || ''} onChange={(emoji) => setA({ ...a, emoji })} />
      <label className="field"><span>Date</span><input type="date" value={a.day || ''} onChange={(e) => setA({ ...a, day: e.target.value })} /></label>
      <div className="row2">
        <label className="field"><span>Starts</span><input type="time" value={a.start_time || ''} onChange={(e) => setA({ ...a, start_time: e.target.value || null })} /></label>
        <label className="field"><span>Ends</span><input type="time" value={a.end_time || ''} onChange={(e) => setA({ ...a, end_time: e.target.value || null })} /></label>
      </div>
      <label className="field"><span>Notes</span><textarea rows={2} value={a.notes || ''} onChange={(e) => setA({ ...a, notes: e.target.value })} /></label>
      <Toggle label="Remind me" value={a.reminder ?? true} onChange={(reminder) => setA({ ...a, reminder })} />
      {(a.reminder ?? true) && a.start_time && (
        <div className="field"><span>How early</span>
          <div className="chips">{LEADS.map(([m, l]) => <button key={m} type="button" className={(a.lead_min ?? 60) === m ? 'on' : ''} onClick={() => { haptic(); setA({ ...a, lead_min: m }) }}>{l}</button>)}</div>
        </div>
      )}
      <Toggle label="Also remind me the night before 🌙" value={a.eve ?? false} onChange={(eve) => setA({ ...a, eve })} />
      <Toggle label="Private (Miri’s AI never sees the name)" value={a.private ?? false} onChange={(p) => setA({ ...a, private: p })} />
    </Sheet>
  )
}
