import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, remove, save, uid, type Book, type StudyPlan, type StudyType } from '../lib/db'
import { cancelTimer, getTimer, logStudy, stopTimer, studySummary } from '../lib/goals'
import { addBook, finishBook, groupTypes, NO_GROUP, reopenBook, saveStudyType } from '../lib/hub'
import { checkinId, toggleHabit } from '../lib/logic'
import { dayKey, shortDay, WEEKDAYS_SHORT } from '../lib/dates'
import { startFocus, useFocus } from '../lib/focus'
import { haptic } from '../lib/haptics'
import { Header } from '../components/Header'
import { Sheet } from '../components/Sheet'
import { Tick } from '../components/Tick'
import { toast } from '../components/Toast'

const EMOJIS = ['📚', '📖', '✍️', '🗣️', '🎧', '👄', '🔤', '🧩', '🃏', '🎬', '📝', '💬']
const PRESETS = [5, 15, 25, 50]
const LAST = 'miri-study-last'
const ORDER = [1, 2, 3, 4, 5, 6, 0]
const hours = (min: number) => Math.round((min / 60) * 10) / 10
const readLast = (): { type?: string; min?: number } => { try { return JSON.parse(localStorage.getItem(LAST) || '{}') } catch { return {} } }

/** Aba Study: o cronômetro ganha casa. Meta da semana, começar em 3 toques, categorias, leitura. */
export function StudyScreen() {
  const today = dayKey()
  const focus = useFocus()
  const data = useLiveQuery(async () => {
    const [sum, books, settings, habits, cks] = await Promise.all([
      studySummary(today), db.books.toArray(), db.settings.toArray(), db.habits.toArray(), db.checkins.where('day').equals(today).toArray(),
    ])
    const readHabit = habits.find((h) => !h.deleted_at && !h.paused && /read|leitura|book|livro/i.test(h.name))
    const readCk = readHabit ? cks.find((c) => c.id === checkinId(readHabit.id, today) && !c.deleted_at) : undefined
    const fa = settings.find((x) => x.id.endsWith('-fa-today'))?.data as { day?: string; reviews?: number } | undefined
    return { sum, books: books.filter((b) => !b.deleted_at), settings, readHabit, readValue: readCk?.value ?? 0, fa }
  }, [today])
  const last = readLast()
  const [type, setType] = useState<string>(last.type || '')
  const [min, setMin] = useState<number>(last.min || 25)
  const [custom, setCustom] = useState('')
  const [logOpen, setLogOpen] = useState(false)
  const [logType, setLogType] = useState('')
  const [logMin, setLogMin] = useState(20)
  const [edit, setEdit] = useState<Partial<StudyType> | null>(null)
  const [planOpen, setPlanOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [legacy, setLegacy] = useState(getTimer())
  useEffect(() => { if (data && !data.sum.types.some((t) => t.id === type)) setType(data.sum.todayPlan[0]?.type_id || data.sum.types[0]?.id || '') }, [data?.sum.types.length])
  if (!data) return <p className="empty">…</p>

  const { sum } = data
  const weekH = hours(sum.weekMin)
  const groups = groupTypes(sum.types)
  const groupNames = groups.map(([g]) => g).filter((g) => g !== NO_GROUP)
  const extras = data.settings.find((s) => s.id.endsWith('seeded-extras'))
  const setGoal = async (h: number) => { if (extras) { haptic(); await save('settings', { ...extras, data: { ...extras.data, weeklyStudyGoalHours: Math.max(1, Math.min(60, h)) } }) } }
  const reading = data.books.filter((b) => !b.finished_on).sort((a, b) => ((a.created_at || '') < (b.created_at || '') ? 1 : -1))
  const finished = data.books.filter((b) => b.finished_on).sort((a, b) => (a.finished_on! < b.finished_on! ? 1 : -1))
  const faDone = data.fa?.day === today
  const typeOf = (id: string) => sum.types.find((t) => t.id === id)

  const go = (typeId: string, minutes: number) => {
    const t = typeOf(typeId)
    if (!t || !minutes) return
    haptic(2)
    localStorage.setItem(LAST, JSON.stringify({ type: typeId, min: minutes }))
    // se o estudo de hoje está na rotina, ao terminar o Focus oferece marcar o bloco
    startFocus({ label: t.name, emoji: t.emoji || '📚', durationMin: minutes, studyTypeId: typeId, itemId: null, itemType: null, habitId: null })
  }
  const chosenMin = custom ? Math.min(180, Math.max(1, Number(custom) || 0)) : min

  return (
    <div className="study-tab">
      <Header eyebrow="English, little by little" title="Study" />

      <section className="card study-week-card" aria-label="This week">
        <div className="sw-top">
          <div><b className="sw-num">{weekH}h</b><span> of {sum.goalH}h this week</span></div>
          <div className="sw-goal" aria-label="Weekly goal">
            <button onClick={() => setGoal(sum.goalH - 1)} aria-label="Lower weekly goal">−<Tick /></button>
            <small>goal</small>
            <button onClick={() => setGoal(sum.goalH + 1)} aria-label="Raise weekly goal">+<Tick /></button>
          </div>
        </div>
        <div className="bar thick"><i style={{ width: `${Math.min(100, (weekH / Math.max(1, sum.goalH)) * 100)}%` }} /></div>
        <p className="small muted">{weekH >= sum.goalH ? 'Goal reached. Anything more is a bonus 🌟' : sum.weekMin === 0 ? 'A fresh week. 25 minutes is a great start 🌱' : `${hours(sum.goalH * 60 - sum.weekMin)}h to go. One session at a time 💪`}</p>
      </section>

      {legacy && <section className="card notice">
        <div className="notice-head"><span className="notice-emoji" aria-hidden>⏱️</span><b>A timer is still running</b></div>
        <p>{typeOf(legacy.typeId)?.name || 'Study'} since {new Date(legacy.startedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p>
        <div className="next-actions">
          <button className="btn primary" onClick={async () => { const m = await stopTimer(); setLegacy(null); toast(m >= 1 ? `${m} min saved 📚` : 'Less than a minute, not saved') }}>Stop & save<Tick /></button>
          <button className="btn soft" onClick={() => { cancelTimer(); setLegacy(null) }}>Discard</button>
        </div>
      </section>}

      <div className="study-cols">
        <div>
          <section className="card study-start" aria-label="Start studying">
            <h3 className="card-title">What are we studying?</h3>
            {sum.types.length === 0 ? <p className="small muted">Add a category below to start.</p> : <div className="chips">
              {sum.types.map((t) => <button key={t.id} className={type === t.id ? 'on' : ''} aria-pressed={type === t.id} onClick={() => { haptic(); setType(t.id) }}>{t.emoji || '📚'} {t.name}<Tick /></button>)}
            </div>}
            <p className="small muted ss-q">For how long? Even 5 minutes counts.</p>
            <div className="chips">
              {PRESETS.map((m) => <button key={m} className={!custom && min === m ? 'on' : ''} aria-pressed={!custom && min === m} onClick={() => { haptic(); setMin(m); setCustom('') }}>{m} min<Tick /></button>)}
              <input className="chip-input" type="number" inputMode="numeric" min={1} max={180} placeholder="Other" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Other length in minutes" />
            </div>
            <button className="btn primary wide" disabled={!type || !chosenMin || !!focus} onClick={() => go(type, chosenMin)}>{focus ? 'Focus is running' : `▶ Start ${chosenMin} min`}<Tick /></button>
            <button className="link small ss-log" onClick={() => { setLogType(type || sum.types[0]?.id || ''); setLogOpen(true) }}>Log time I already did</button>
          </section>

          {sum.todayPlan.length > 0 && <section className="card">
            <h3 className="card-title">Today’s plan</h3>
            <ul className="study-rows">
              {sum.todayPlan.map((p) => {
                const t = typeOf(p.type_id); const doneMin = Math.round(sum.todayByType.get(p.type_id) || 0)
                return (
                  <li key={p.id}>
                    <span className="st-emoji" aria-hidden>{t?.emoji}</span>
                    <div><b>{t?.name}</b><div className="bar"><i style={{ width: `${Math.min(100, (doneMin / p.minutes) * 100)}%` }} /></div><small>{doneMin}/{p.minutes} min{doneMin >= p.minutes ? ' · done 💖' : ''}</small></div>
                    {doneMin < p.minutes && <button className="play" aria-label={`Start ${t?.name}`} disabled={!!focus} onClick={() => go(p.type_id, Math.max(5, p.minutes - doneMin))}>▶<Tick /></button>}
                  </li>
                )
              })}
            </ul>
          </section>}

          <p className={`fa-note ${faDone ? 'done' : ''}`}>{faDone ? `Frase a Frase done today · ${data.fa?.reviews} reviews 💖` : '🌀 Study in Frase a Frase and I’ll count it for you ✨'}</p>
        </div>

        <div>
          <div className="list-head"><h3 className="section-title">This week by type</h3><button className="link small" onClick={() => setPlanOpen(true)}>Plan by day</button></div>
          {groups.map(([g, types]) => (
            <section key={g} className="hub-group">
              {groups.length > 1 && <h4>{g}</h4>}
              <ul className="list">
                {types.map((t) => {
                  const m = Math.round(sum.byType.get(t.id) || 0)
                  return (
                    <li key={t.id} className="press" onClick={() => { haptic(); setEdit(t) }}>
                      <span className="li-emoji" aria-hidden>{t.emoji || '📚'}</span>
                      <div><b>{t.name}</b><small>{m ? `${m} min this week` : 'not yet this week'}</small></div>
                      <span className="chev" aria-hidden>›</span>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
          <button className="btn soft wide" onClick={() => setEdit({ name: '', emoji: '📚', grp: groupNames[0] || '' })}>+ Add a study category</button>

          <h3 className="section-title">📖 Reading</h3>
          {reading.map((b) => <BookRow key={b.id} b={b} read={data.readValue > 0} canCheck={!!data.readHabit}
            onRead={() => { if (data.readHabit) { haptic(); toggleHabit(data.readHabit, today, data.readValue); if (!data.readValue) toast('Reading done for today 📖💖') } }} />)}
          <form className="book-add" onSubmit={async (e) => { e.preventDefault(); if (!title.trim()) return; haptic(); await addBook(title); setTitle(''); toast('Happy reading 📖') }}>
            <input value={title} placeholder={reading.length ? 'Another book?' : 'What are you reading?'} maxLength={200} onChange={(e) => setTitle(e.target.value)} aria-label="Book title" />
            <button className="btn primary" disabled={!title.trim()}>Add</button>
          </form>
          {finished.length > 0 && <details className="shelf">
            <summary>Finished books ({finished.length}) 🎉</summary>
            <ul className="list finished">
              {finished.map((b) => <li key={b.id}><span aria-hidden>📕</span><div><b>{b.title}</b><small>Finished {shortDay(b.finished_on!)}</small></div>
                <button className="link small" onClick={() => { haptic(); reopenBook(b) }}>Reading again</button></li>)}
            </ul>
          </details>}
        </div>
      </div>

      <Sheet open={logOpen} onClose={() => setLogOpen(false)} title="Log study time"
        actions={<button className="btn primary" disabled={!logType} onClick={async () => { await logStudy(logType, logMin, today); haptic(2); setLogOpen(false); toast('Saved! Every minute counts 📚') }}>Save</button>}>
        <div className="chip-row">
          {sum.types.map((t) => <button key={t.id} className={logType === t.id ? 'on' : ''} onClick={() => { haptic(); setLogType(t.id) }}>{t.emoji} {t.name}</button>)}
        </div>
        <div className="stepper big">
          <button onClick={() => { haptic(); setLogMin(Math.max(5, logMin - 5)) }}>−5</button>
          <b>{logMin} min</b>
          <button onClick={() => { haptic(); setLogMin(logMin + 5) }}>+5</button>
        </div>
      </Sheet>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit category' : 'New study category'}
        actions={<>
          {edit?.id && <button className="btn ghost danger" onClick={async () => { await remove('study_session_types', edit.id!); haptic(); toast('Category removed. Your minutes stay in your history'); setEdit(null) }}>Delete</button>}
          <button className="btn primary" disabled={!edit?.name?.trim()} onClick={async () => { await saveStudyType(edit as StudyType); haptic(); setEdit(null) }}>Save</button>
        </>}>
        {edit && <>
          <label className="field"><span>Name</span><input value={edit.name || ''} maxLength={60} placeholder="e.g. Listening practice" onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
          <div className="emoji-row">{EMOJIS.map((em) => <button type="button" key={em} className={edit.emoji === em ? 'on' : ''} onClick={() => setEdit({ ...edit, emoji: em })}>{em}</button>)}</div>
          <label className="field"><span>Group</span>
            <input list="study-groups" value={edit.grp || ''} placeholder="e.g. General English" maxLength={60} onChange={(e) => setEdit({ ...edit, grp: e.target.value })} />
            <datalist id="study-groups">{groupNames.map((g) => <option key={g} value={g} />)}</datalist>
          </label>
        </>}
      </Sheet>

      <PlanByDay open={planOpen} onClose={() => setPlanOpen(false)} types={sum.types} plan={sum.plan} />
    </div>
  )
}

function BookRow({ b, read, canCheck, onRead }: { b: Book; read: boolean; canCheck: boolean; onRead: () => void }) {
  return (
    <div className="book card">
      <span aria-hidden>📖</span><b>{b.title}</b>
      {canCheck && <button className={`btn ${read ? 'primary' : 'soft'}`} aria-pressed={read} onClick={onRead}>{read ? 'Read today ✓' : 'Read today?'}<Tick /></button>}
      <button className="link small" onClick={async () => { haptic(2); await finishBook(b); toast(`You finished “${b.title}”! 🎉📚`) }}>Finished</button>
    </div>
  )
}

/** O que estudar em cada dia da semana (vira o "Today’s plan" do dia). */
function PlanByDay({ open, onClose, types, plan }: { open: boolean; onClose: () => void; types: StudyType[]; plan: StudyPlan[] }) {
  const [add, setAdd] = useState<number | null>(null)
  const [form, setForm] = useState({ type: '', min: 30 })
  return (
    <Sheet open={open} onClose={() => { setAdd(null); onClose() }} title={add != null ? `Add to ${WEEKDAYS_SHORT[add]}` : 'Plan by day'}
      actions={add != null ? <><button className="btn ghost" onClick={() => setAdd(null)}>Back</button><button className="btn primary" disabled={!form.type} onClick={async () => { await save('study_plan', { id: uid(), weekday: add, type_id: form.type, minutes: form.min } as StudyPlan); haptic(); setAdd(null) }}>Add</button></> : undefined}>
      {add == null ? <>
        <p className="small muted">What to study on each day. It shows up as “Today’s plan”.</p>
        {ORDER.map((wd) => {
          const items = plan.filter((p) => p.weekday === wd)
          return (
            <div key={wd} className="plan-day">
              <span className="plan-day-label">{WEEKDAYS_SHORT[wd]}</span>
              <div className="chip-row">
                {items.map((p) => {
                  const t = types.find((x) => x.id === p.type_id)
                  return <button key={p.id} className="on" onClick={async () => { haptic(); await remove('study_plan', p.id) }} aria-label={`Remove ${t?.name}`}>{t?.emoji} {p.minutes}m ✕</button>
                })}
                <button onClick={() => { setForm({ type: types[0]?.id || '', min: 30 }); setAdd(wd) }} aria-label={`Add to ${WEEKDAYS_SHORT[wd]}`}>＋</button>
              </div>
            </div>
          )
        })}
      </> : <>
        <div className="chip-row">{types.map((t) => <button key={t.id} className={form.type === t.id ? 'on' : ''} onClick={() => setForm({ ...form, type: t.id })}>{t.emoji} {t.name}</button>)}</div>
        <div className="stepper big"><button onClick={() => setForm({ ...form, min: Math.max(5, form.min - 5) })}>−5</button><b>{form.min} min</b><button onClick={() => setForm({ ...form, min: form.min + 5 })}>+5</button></div>
      </>}
    </Sheet>
  )
}
