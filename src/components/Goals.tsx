import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Sheet } from './Sheet'
import { Tick } from './Tick'
import { toast } from './Toast'
import { haptic } from '../lib/haptics'
import { remove, save, uid, type Goal, type GoalMetric } from '../lib/db'
import { loadGoals, METRICS, saveGoal } from '../lib/hub'

const PERIOD_LABEL: Record<Goal['period'], string> = { week: 'This week', month: 'This month', year: 'This year' }

export function GoalsView() {
  const list = useLiveQuery(() => loadGoals(), [])
  const [edit, setEdit] = useState<Partial<Goal> | null>(null)
  const [stepText, setStepText] = useState('')
  if (!list) return <p className="empty">…</p>
  const current = list.filter((x) => x.current)
  const past = list.filter((x) => !x.current).slice(0, 12)

  const toggleStep = async (g: Goal, id: string) => {
    haptic()
    const steps = g.steps.map((s) => (s.id === id ? { ...s, done: !s.done } : s))
    await save('goals', { ...g, steps })
    if (steps.length && steps.every((s) => s.done) && !g.steps.every((s) => s.done)) toast(`Goal done: ${g.title}! 🎉`)
  }

  return <>
    {current.length === 0 && <p className="empty">No goals yet. Pick one small thing for this week 🌱</p>}
    {current.map(({ g, value, target, ratio }) => (
      <section key={g.id} className={`card goal ${ratio >= 1 ? 'done' : ''}`}>
        <div className="goal-head">
          <button className="goal-title" onClick={() => setEdit(g)}><span aria-hidden>{g.emoji || '🎯'}</span><b>{g.title}</b></button>
          <small>{PERIOD_LABEL[g.period]}</small>
        </div>
        <i className="bar"><em style={{ width: `${ratio * 100}%` }} /></i>
        <small className="goal-num">{value} of {target} {METRICS[g.metric].unit}{ratio >= 1 ? ' · done! 🎉' : g.metric !== 'steps' ? ' · counts by itself' : ''}</small>
        {g.metric === 'steps' && <ul className="steps-list">{g.steps.map((s) => (
          <li key={s.id}><label><input type="checkbox" checked={s.done} onChange={() => toggleStep(g, s.id)} /> <span className={s.done ? 'done' : ''}>{s.title}</span></label></li>
        ))}</ul>}
      </section>
    ))}
    <button className="btn soft wide" onClick={() => { setStepText(''); setEdit({ title: '', emoji: '🎯', period: 'week', metric: 'study_hours', target: 5, steps: [] }) }}>+ New goal</button>

    {past.length > 0 && <>
      <h3 className="section-title">Before</h3>
      <ul className="list">{past.map(({ g, ratio }) => <li key={g.id}><span aria-hidden>{ratio >= 1 ? '🏅' : '🌱'}</span><div><b>{g.title}</b><small>{g.period_key} · {Math.round(ratio * 100)}%</small></div></li>)}</ul>
    </>}

    <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit goal' : 'New goal'}
      actions={<>
        {edit?.id && <button className="btn ghost danger" onClick={async () => { await remove('goals', edit.id!); haptic(); setEdit(null) }}>Delete</button>}
        <button className="btn primary" disabled={!edit?.title?.trim() || (edit?.metric === 'steps' ? !edit.steps?.length : !(Number(edit?.target) > 0))}
          onClick={async () => { await saveGoal(edit as Goal); haptic(); toast('Goal saved 🎯'); setEdit(null) }}>Save</button>
      </>}>
      {edit && <>
        <label className="field"><span>Goal</span><input value={edit.title || ''} maxLength={200} placeholder="e.g. Study 6 hours" onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></label>
        <div className="seg small">{(['week', 'month', 'year'] as Goal['period'][]).map((p) => <button key={p} className={edit.period === p ? 'on' : ''} disabled={!!edit.id} onClick={() => setEdit({ ...edit, period: p })}>{PERIOD_LABEL[p]}<Tick /></button>)}</div>
        <label className="field"><span>How it’s measured</span>
          <select value={edit.metric} onChange={(e) => setEdit({ ...edit, metric: e.target.value as GoalMetric })}>
            {(Object.keys(METRICS) as GoalMetric[]).map((m) => <option key={m} value={m}>{METRICS[m].label}{m !== 'steps' ? ' (automatic)' : ''}</option>)}
          </select>
        </label>
        {edit.metric !== 'steps'
          ? <label className="field"><span>Target ({METRICS[edit.metric!].unit})</span><input type="number" inputMode="decimal" min={1} value={edit.target ?? ''} onChange={(e) => setEdit({ ...edit, target: Number(e.target.value) || null })} /></label>
          : <div className="field"><span>Steps</span>
            <ul className="steps-list">{(edit.steps || []).map((s) => <li key={s.id}>{s.title} <button className="link small" onClick={() => setEdit({ ...edit, steps: edit.steps!.filter((x) => x.id !== s.id) })}>remove</button></li>)}</ul>
            <form className="book-add" onSubmit={(e) => { e.preventDefault(); if (!stepText.trim()) return; setEdit({ ...edit, steps: [...(edit.steps || []), { id: uid(), title: stepText.trim().slice(0, 120), done: false }] }); setStepText('') }}>
              <input value={stepText} placeholder="Add a step" maxLength={120} onChange={(e) => setStepText(e.target.value)} aria-label="New step" /><button className="btn soft">Add</button>
            </form>
          </div>}
      </>}
    </Sheet>
  </>
}
