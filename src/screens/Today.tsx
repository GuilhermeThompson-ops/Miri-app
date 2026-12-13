import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Doll } from '../components/Doll'
import { Ring } from '../components/Ring'
import { Heart, Flower } from '../components/Deco'
import { AppointmentEditor, BlockEditor, HabitEditor } from '../components/Editors'
import { Sheet } from '../components/Sheet'
import { addDays, dayKey, greeting, nowMinutes, prettyDay, shortDay, toMinutes, weekStart, weekdayOf, WEEKDAYS_LETTER } from '../lib/dates'
import { currentItem, dollLine, loadDay, moodFor, overdueItems, setHabitValue, toggleHabit, toggleItem, type HabitItem, type Mood, type TimelineItem } from '../lib/logic'
import { db, type Appointment, type Block, type Habit } from '../lib/db'
import { haptic } from '../lib/haptics'
import { Tick } from '../components/Tick'
import { SyncDot } from '../components/SyncDot'
import { toast } from '../components/Toast'
import { StudyCard } from '../components/StudyCard'
import { checkUnlocks } from '../lib/goals'
import { newBadges } from '../lib/reports'
import { refreshAiLines, takeAiIntro, type AiCache } from '../lib/ai'
import { WhatsNew } from '../components/WhatsNew'
import { Procrastinating } from '../components/Procrastinating'
import { StudyHub } from '../components/StudyHub'
import { requestFocus, type FocusRequest } from '../lib/focus'
import { ItemActions, LevelPicker, NextUp, Priorities, Reorganize, RemindersNudge, RestCard, pickNext } from '../components/DayControls'

function useNow() {
  const [n, setN] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setN(Date.now()), 30_000); return () => clearInterval(t) }, [])
  return n
}

function useLongPress(onLong: () => void, onTap: () => void) {
  const t = useRef<number | undefined>(undefined)
  const fired = useRef(false)
  const moved = useRef(false)
  const start = useRef<[number, number]>([0, 0])
  return {
    onPointerDown: (e: React.PointerEvent) => {
      fired.current = false; moved.current = false; start.current = [e.clientX, e.clientY]
      t.current = window.setTimeout(() => { fired.current = true; haptic(2); onLong() }, 480)
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (Math.abs(e.clientX - start.current[0]) + Math.abs(e.clientY - start.current[1]) > 10) { moved.current = true; clearTimeout(t.current) }
    },
    onPointerUp: () => { clearTimeout(t.current); if (!fired.current && !moved.current) onTap() },
    onPointerCancel: () => clearTimeout(t.current),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  }
}

function Row({ item, onToggle, onEdit, isNow }: { item: TimelineItem; onToggle: () => void; onEdit: () => void; isNow: boolean }) {
  const lp = useLongPress(onEdit, onToggle)
  return (
    <li className={`tl-row ${item.done ? 'done' : ''} ${item.skipped ? 'skipped' : ''} ${isNow ? 'now' : ''} ${item.type}`}>
      <div className="tl-time">{item.start || ''}</div>
      <div className="tl-card press" {...lp} role="button" aria-pressed={item.done} aria-label={`${item.name}${item.done ? ', done' : ''}`}>
        <span className="tl-emoji">{item.emoji}</span>
        <div className="tl-text">
          <b>{item.name}</b>
          <small>{item.start}{item.end ? ` – ${item.end}` : ''}{item.type === 'appointment' ? ' · appointment' : ''}{item.minutes ? ` · ${item.minutes} min today` : ''}{item.skipped ? ' · skipped today' : ''}{item.from ? ` · from ${shortDay(item.from).split(' ')[0]}` : ''}{isNow && !item.done && !item.skipped ? ' · now' : ''}</small>
        </div>
        <span className={`check ${item.done ? 'on' : ''}`} aria-hidden>
          <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          {item.done && <span className="check-burst"><Heart size={10} /><Heart size={8} /><Heart size={9} /></span>}
        </span>
        <Tick />
      </div>
    </li>
  )
}

function HabitChip({ it, onToggle, onSet, onEdit }: { it: HabitItem; onToggle: () => void; onSet: (v: number) => void; onEdit: () => void }) {
  const h = it.habit
  const lp = useLongPress(onEdit, onToggle)
  if (h.kind === 'count') {
    const target = h.target || 1
    const isWater = (h.unit || '').startsWith('glass')
    return (
      <div className={`habit count ${it.done ? 'done' : ''}`}>
        <div className="habit-head" onClick={onEdit}><span>{h.emoji}</span><b>{h.name}</b><small>{it.value}/{target} {h.unit}</small></div>
        {isWater ? (
          <div className="drops">
            {Array.from({ length: target }, (_, i) => (
              <button key={i} className={i < it.value ? 'on' : ''} aria-label={`${i + 1} glasses`}
                onClick={() => { haptic(); onSet(i < it.value ? i : i + 1) }}>💧<Tick /></button>
            ))}
          </div>
        ) : (
          <div className="stepper">
            <button onClick={() => { haptic(); onSet(it.value - 1) }} aria-label="minus one">−</button>
            <div className="bar"><i style={{ width: `${Math.min(100, (it.value / target) * 100)}%` }} /></div>
            <button onClick={() => { haptic(); onSet(it.value + 1) }} aria-label="plus one">+1<Tick /></button>
            <button onClick={() => { haptic(); onSet(it.value + 5) }} aria-label="plus five">+5</button>
          </div>
        )}
      </div>
    )
  }
  return (
    <div className={`habit press ${it.done ? 'done' : ''} ${it.skipped ? 'skipped' : ''}`} {...lp} role="button" aria-pressed={it.done}>
      <span className="habit-emoji">{h.emoji}</span>
      <b>{h.name}</b>
      <span className={`check small ${it.done ? 'on' : ''}`} aria-hidden><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
      <Tick />
    </div>
  )
}

export function Today({ name, addSignal }: { name: string; addSignal: number }) {
  const now = useNow()
  const today = dayKey(new Date(now))
  const [day, setDay] = useState(today)
  const data = useLiveQuery(() => loadDay(day), [day])
  const [pulse, setPulse] = useState(0)
  const [proudUntil, setProudUntil] = useState(0)
  const [celebrateUntil, setCelebrateUntil] = useState(0)
  const [lineSeed, setLineSeed] = useState(0)
  const [edit, setEdit] = useState<{ kind: 'block' | 'appt' | 'habit' | null; row?: Block | Appointment | Habit | null }>({ kind: null })
  const [addOpen, setAddOpen] = useState(false)
  const [action, setAction] = useState<{ id: string; name: string; emoji: string; start?: string | null; skipped?: boolean; from?: string; editable: boolean; edit: () => void } | null>(null)
  const [reorgOpen, setReorgOpen] = useState(false)
  const [procOpen, setProcOpen] = useState(false)
  const [hubOpen, setHubOpen] = useState(false)
  useEffect(() => { if (addSignal) setAddOpen(true) }, [addSignal])
  const isToday = day === today
  const nowMin = nowMinutes(new Date(now))

  const baseMood: Mood = data ? moodFor(data, isToday, nowMin) : 'happy'
  const mood: Mood = Date.now() < celebrateUntil ? 'celebrating' : Date.now() < proudUntil && baseMood !== 'celebrating' ? 'proud' : baseMood
  const overdue = data ? overdueItems(data.timeline, nowMin)[0] : undefined
  const cur = data ? currentItem(data.timeline, nowMin) : undefined
  // falas escritas pela IA (quando ligadas); cobrança com tarefa atrasada continua com as frases fixas, que citam a tarefa
  const aiMeta = useLiveQuery(() => db.meta.get('ai:lines'), [])
  const ai = aiMeta?.value as AiCache | undefined
  // Só escolhe a fala depois que o dia carregou (antes disso dizia "Nothing planned yet" por engano)
  // e escolhe de novo quando muda o que falta fazer.
  const left = data ? data.total - data.done : null
  const line = useMemo(() => {
    if (left == null) return ''
    if (data?.state?.rest) return 'Rest day! Recharge, cutie. Tomorrow we shine 🌙'
    const pool = isToday && ai && ai.day === today ? ai.lines[mood] : undefined
    if (mood !== 'nagging' && pool?.length && Math.random() < 0.8) return pool[Math.floor(Math.random() * pool.length)]
    return dollLine(mood, { overdue: overdue?.name, current: cur?.name, left })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mood, overdue?.name, lineSeed, ai?.at, isToday, left, data?.state?.rest])
  useEffect(() => {
    if (!isToday || !data) return
    const t = setTimeout(() => { refreshAiLines() }, 3000)
    return () => clearTimeout(t)
  }, [isToday, data?.done, data?.total])
  useEffect(() => {
    if (ai?.day !== today) return
    takeAiIntro().then((first) => { if (first) toast('Psst! I use AI now to write my cheers 💖 Private tasks stay secret') })
  }, [ai?.day, today])

  const prevDone = useRef<number | null>(null)
  useEffect(() => {
    if (!data) return
    const wentUp = prevDone.current != null && prevDone.current < data.done
    if (wentUp && data.done === data.total && data.total > 0) { haptic(2); toast('A new flower bloomed in your garden 🌸') }
    if (wentUp || prevDone.current == null) newBadges().then((b) => { if (b.length && wentUp) { haptic(2); setPulse((p) => p + 1); setCelebrateUntil(Date.now() + 5000); toast(`Badge unlocked: ${b[0].emoji} ${b[0].title}! 🎉`) } })
    prevDone.current = data.done
    checkUnlocks().then((fresh) => {
      if (fresh.length) { haptic(2); setPulse((p) => p + 1); setProudUntil(0); setCelebrateUntil(Date.now() + 5000); toast(`Reward unlocked: ${fresh[0].r.emoji} ${fresh[0].r.name}! 🎉`) }
    })
  }, [data])

  const cheer = (wasDone: boolean) => {
    haptic()
    if (!wasDone) { setPulse((p) => p + 1); setProudUntil(Date.now() + 2600); setTimeout(() => setLineSeed((s) => s + 1), 2700) }
  }

  const week = useMemo(() => { const s = weekStart(day); return Array.from({ length: 7 }, (_, i) => addDays(s, i)) }, [day])
  const pct = data && data.total ? data.done / data.total : 0

  async function openEdit(item: TimelineItem) {
    if (item.type === 'block') setEdit({ kind: 'block', row: await db.routine_blocks.get(item.id) })
    else setEdit({ kind: 'appt', row: await db.appointments.get(item.id) })
  }
  // segurar um item abre "o que fazer com ele hoje"; editar a rotina fica dentro desse menu
  const openActions = (item: TimelineItem) => {
    if (item.type === 'appointment') { openEdit(item); return }
    setAction({ id: item.id, name: item.name, emoji: item.emoji, start: item.start, skipped: item.skipped, from: item.from, editable: true, edit: () => openEdit(item) })
  }
  const openHabitActions = (it: HabitItem) => setAction({ id: it.habit.id, name: it.habit.name, emoji: it.habit.emoji || '🌱', skipped: it.skipped, from: it.from, editable: true, edit: () => setEdit({ kind: 'habit', row: it.habit }) })
  const rest = !!data?.state?.rest
  const level = data?.state?.level || 'full'
  const next = data && isToday && !rest ? pickNext(data.timeline, nowMin) : null
  const focusFor = (t: TimelineItem): FocusRequest => ({
    label: t.name, emoji: t.emoji, itemId: t.id, itemType: t.type, habitId: t.habitId, category: t.category,
    minutes: t.minutes ?? (t.category === 'study' ? 25 : 15),
  })

  return (
    <div className="today">
      <header className="top">
        <div>
          <p className="eyebrow">{isToday ? `${greeting(nowMin)}${name ? `, ${name}` : ''}` : day < today ? 'Looking back' : 'Coming up'} <Flower size={14} /></p>
          <h1>{isToday ? 'Today' : prettyDay(day).split(',')[0]}</h1>
          {isToday && <p className="muted small">{prettyDay(day)}</p>}
        </div>
        <SyncDot />
      </header>

      <div className="week-strip" role="tablist">
        {week.map((d) => {
          const wd = weekdayOf(d)
          return (
            <button key={d} role="tab" aria-selected={d === day} className={`${d === day ? 'sel' : ''} ${d === today ? 'is-today' : ''}`}
              onClick={() => { haptic(); setDay(d) }}>
              <small>{WEEKDAYS_LETTER[wd]}</small><b>{Number(d.slice(8))}</b>
            </button>
          )
        })}
      </div>

      <section className="hero">
        <Doll mood={mood} line={line} pulse={pulse} size={124} onTap={() => setLineSeed((s) => s + 1)} />
        <div className="hero-progress">
          <Ring value={pct} size={58} stroke={7}><b>{Math.round(pct * 100)}%</b></Ring>
          <div className="hero-progress-text">
            <b>{data ? `${data.done} of ${data.total} done` : '…'}</b>
            <div className="bar"><i style={{ width: `${pct * 100}%` }} /></div>
            {!isToday && <button className="link small" onClick={() => setDay(today)}>Back to today</button>}
          </div>
        </div>
      </section>

      {isToday && <WhatsNew />}
      {isToday && <RemindersNudge />}

      {/* ordem pensada pelo uso: o que fazer agora, atalhos, depois o ajuste do dia */}
      {!rest && data && isToday && <>
        <NextUp next={next} onDone={(t) => { cheer(false); toggleItem(t, day) }} onMore={openActions} onStart={(t) => requestFocus(focusFor(t))} />
        <div className="shortcuts">
          <button className="btn soft" onClick={() => { haptic(); requestFocus(next ? focusFor(next.item) : {}) }}>⏱️ Focus</button>
          <button className="btn soft" onClick={() => { haptic(); setHubOpen(true) }}>📚 Study Hub</button>
          <button className="btn soft span2" onClick={() => { haptic(); setProcOpen(true) }}>🫠 I’m procrastinating</button>
        </div>
      </>}
      {data && <LevelPicker day={day} level={level} rest={rest} />}
      {rest ? <RestCard /> : data && <>
        <Priorities ids={data.priorities} timeline={data.timeline} habits={data.habitItems} onPick={() => setReorgOpen(true)} />
        <button className="btn soft wide reorg-btn" onClick={() => { haptic(); setReorgOpen(true) }}>🔀 Reorganize my day</button>
      </>}

      <StudyCard day={day} isToday={isToday} onStudied={() => { setPulse((p) => p + 1); setProudUntil(Date.now() + 2600) }} />

      {!rest && <>
      <div className="today-cols">
      <section className="col-timeline">
      <h3 className="section-title">Timeline</h3>
      {data && data.timeline.length === 0 && <p className="empty">Nothing scheduled. A free day! 🌸</p>}
      <ol className="timeline">
        {data?.timeline.map((it) => {
          const s = toMinutes(it.start)
          const e = toMinutes(it.end) ?? (s != null ? s + 30 : null)
          const isNow = isToday && s != null && e != null && nowMin >= s && nowMin < e
          return <Row key={it.key} item={it} isNow={isNow} onEdit={() => openActions(it)}
            onToggle={() => { cheer(it.done); toggleItem(it, day) }} />
        })}
      </ol>
      </section>

      {data && data.habitItems.length > 0 && <section className="col-habits">
        <h3 className="section-title">Habits</h3>
        <div className="habits">
          {data.habitItems.map((it) => (
            <HabitChip key={it.habit.id} it={it}
              onToggle={() => { cheer(it.done); toggleHabit(it.habit, day, it.value) }}
              onSet={(v) => { const willDone = v >= (it.habit.target || 1); if (willDone && !it.done) cheer(false); setHabitValue(it.habit, day, v) }}
              onEdit={() => openHabitActions(it)} />
          ))}
        </div>
      </section>}
      </div>
      <p className="hint">Tap to check off · hold for more</p>
      </>}

      <StudyHub open={hubOpen} onClose={() => setHubOpen(false)} />
      <Procrastinating open={procOpen} onClose={() => setProcOpen(false)} day={day} next={next ? focusFor(next.item) : null} openReorganize={() => setReorgOpen(true)} />
      <ItemActions target={action} day={day} priorities={data?.priorities || []} onClose={() => setAction(null)} onEdit={() => action?.edit()} />
      <Reorganize open={reorgOpen} onClose={() => setReorgOpen(false)} timeline={data?.timeline || []} habits={data?.habitItems || []}
        onPick={(t) => { setReorgOpen(false); const tl = data?.timeline.find((x) => x.id === t.id); if (tl) openActions(tl); else { const h = data?.habitItems.find((x) => x.habit.id === t.id); if (h) openHabitActions(h) } }}
        onLevel={() => document.querySelector('.level-picker')?.scrollIntoView({ behavior: 'smooth', block: 'center' })} />


      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Add something">
        <div className="add-grid">
          <button onClick={() => { setAddOpen(false); setEdit({ kind: 'appt', row: null }) }}><span>💅</span><b>Appointment</b><small>Nails, class, exam…</small></button>
          <button onClick={() => { setAddOpen(false); setEdit({ kind: 'block', row: null }) }}><span>⏰</span><b>Routine block</b><small>Repeats on chosen days</small></button>
          <button onClick={() => { setAddOpen(false); setEdit({ kind: 'habit', row: null }) }}><span>🌱</span><b>Habit</b><small>Something to build</small></button>
        </div>
      </Sheet>
      <AppointmentEditor open={edit.kind === 'appt'} appt={edit.row as Appointment} defaultDay={day} onClose={() => setEdit({ kind: null })} />
      <BlockEditor open={edit.kind === 'block'} block={edit.row as Block} habits={data?.allHabits || []} defaultDay={weekdayOf(day)} onClose={() => setEdit({ kind: null })} />
      <HabitEditor open={edit.kind === 'habit'} habit={edit.row as Habit} onClose={() => setEdit({ kind: null })} />
    </div>
  )
}
