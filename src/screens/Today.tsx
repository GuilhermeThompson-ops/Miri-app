import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Doll } from '../components/Doll'
import { Ring } from '../components/Ring'
import { Heart } from '../components/Deco'
import { AppointmentEditor, BlockEditor, HabitEditor } from '../components/Editors'
import { dayKey, greeting, nowMinutes, prettyDay, toMinutes, weekdayOf } from '../lib/dates'
import { currentItem, dollLine, loadDay, moodFor, overdueItems, setHabitValue, toggleHabit, toggleItem, type HabitItem, type Mood, type TimelineItem } from '../lib/logic'
import { db, type Appointment, type Block, type Habit } from '../lib/db'
import { haptic } from '../lib/haptics'
import { Tick } from '../components/Tick'
import { toast } from '../components/Toast'
import { checkUnlocks } from '../lib/goals'
import { newBadges } from '../lib/reports'
import { refreshAiLines, takeAiIntro, type AiCache } from '../lib/ai'
import { OffTrack } from '../components/OffTrack'
import { Notices } from '../components/Notices'
import { Header } from '../components/Header'
import { requestFocus, type FocusRequest } from '../lib/focus'
import { DayChip, ItemActions, NextUp, Priorities, RestCard, TopPicker, pickNext, type Target } from '../components/DayControls'

function useNow() {
  const [n, setN] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setN(Date.now()), 30_000); return () => clearInterval(t) }, [])
  return n
}

/** Segurar continua abrindo as opções, como atalho. Tocar no nome também abre. */
function useLongPress(onLong: () => void) {
  const t = useRef<number | undefined>(undefined)
  const fired = useRef(false)
  return {
    onPointerDown: () => { fired.current = false; t.current = window.setTimeout(() => { fired.current = true; haptic(2); onLong() }, 480) },
    onPointerMove: () => clearTimeout(t.current),
    onPointerUp: () => clearTimeout(t.current),
    onPointerCancel: () => clearTimeout(t.current),
    onClickCapture: (e: React.MouseEvent) => { if (fired.current) { e.stopPropagation(); e.preventDefault() } },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  }
}

/** Planta do dia: cresce com o que ela termina e floresce no dia bom (80%). */
const flowerFor = (pct: number) => (pct >= 0.8 ? '🌸' : pct >= 0.6 ? '🌷' : pct >= 0.34 ? '🌿' : pct > 0 ? '🌱' : '🌰')

function Check({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button className={`check ${on ? 'on' : ''}`} onClick={onToggle} aria-pressed={on} aria-label={on ? `${label}, done. Tap to undo` : `Mark ${label} as done`}>
      <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      {on && <span className="check-burst" aria-hidden><Heart size={10} /><Heart size={8} /><Heart size={9} /></span>}
      <Tick />
    </button>
  )
}

function Row({ item, onToggle, onOpen, isNow }: { item: TimelineItem; onToggle: () => void; onOpen: () => void; isNow: boolean }) {
  const lp = useLongPress(onOpen)
  const note = [
    item.end ? `until ${item.end}` : '',
    item.type === 'appointment' ? 'appointment' : '',
    item.minutes ? `${item.minutes} min today` : '',
    item.skipped ? 'skipped today' : '',
    item.from ? 'moved here' : '',
  ].filter(Boolean).join(' · ')
  return (
    <li className={`tl-row ${item.done ? 'done' : ''} ${item.skipped ? 'skipped' : ''} ${isNow ? 'now' : ''} ${item.type}`}>
      <div className="tl-time">{item.start || ''}</div>
      <div className="tl-card">
        <button className="tl-open" onClick={() => { haptic(); onOpen() }} {...lp} aria-label={`${item.name}. Options`}>
          <span className="tl-emoji" aria-hidden>{item.emoji}</span>
          <span className="tl-text"><b>{item.name}</b>{note && <small>{note}</small>}</span>
          <Tick />
        </button>
        <Check on={item.done} label={item.name} onToggle={onToggle} />
      </div>
    </li>
  )
}

function HabitRow({ it, onToggle, onSet, onOpen }: { it: HabitItem; onToggle: () => void; onSet: (v: number) => void; onOpen: () => void }) {
  const h = it.habit
  const lp = useLongPress(onOpen)
  if (h.kind === 'count') {
    const target = h.target || 1
    const isWater = (h.unit || '').startsWith('glass')
    return (
      <li className={`habit count ${it.done ? 'done' : ''}`}>
        <button className="habit-head" onClick={() => { haptic(); onOpen() }}><span aria-hidden>{h.emoji}</span><b>{h.name}</b><small>{it.value}/{target} {h.unit}</small></button>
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
      </li>
    )
  }
  return (
    <li className={`tl-row anytime ${it.done ? 'done' : ''} ${it.skipped ? 'skipped' : ''}`}>
      <div className="tl-card">
        <button className="tl-open" onClick={() => { haptic(); onOpen() }} {...lp} aria-label={`${h.name}. Options`}>
          <span className="tl-emoji" aria-hidden>{h.emoji || '🌱'}</span>
          <span className="tl-text"><b>{h.name}</b>{it.skipped && <small>skipped today</small>}</span>
          <Tick />
        </button>
        <Check on={it.done} label={h.name} onToggle={onToggle} />
      </div>
    </li>
  )
}

export function Today({ name }: { name: string }) {
  const now = useNow()
  const day = dayKey(new Date(now))
  const data = useLiveQuery(() => loadDay(day), [day])
  const [pulse, setPulse] = useState(0)
  const [proudUntil, setProudUntil] = useState(0)
  const [celebrateUntil, setCelebrateUntil] = useState(0)
  const [lineSeed, setLineSeed] = useState(0)
  const [edit, setEdit] = useState<{ kind: 'block' | 'appt' | 'habit' | null; row?: Block | Appointment | Habit | null }>({ kind: null })
  const [action, setAction] = useState<(Target & { edit: () => void }) | null>(null)
  const [offOpen, setOffOpen] = useState(false)
  const [showDone, setShowDone] = useState(false)
  const [topOpen, setTopOpen] = useState(false)
  const nowMin = nowMinutes(new Date(now))

  const baseMood: Mood = data ? moodFor(data, true, nowMin) : 'happy'
  const mood: Mood = Date.now() < celebrateUntil ? 'celebrating' : Date.now() < proudUntil && baseMood !== 'celebrating' ? 'proud' : baseMood
  const overdue = data ? overdueItems(data.timeline, nowMin)[0] : undefined
  const cur = data ? currentItem(data.timeline, nowMin) : undefined
  // falas escritas pela IA (quando ligadas); cobrança com tarefa atrasada continua com as frases fixas, que citam a tarefa
  const aiMeta = useLiveQuery(() => db.meta.get('ai:lines'), [])
  const ai = aiMeta?.value as AiCache | undefined
  const left = data ? data.total - data.done : null
  const line = useMemo(() => {
    if (left == null) return ''
    if (data?.state?.rest) return 'Rest day! Recharge, cutie. Tomorrow we shine 🌙'
    const pool = ai && ai.day === day ? ai.lines[mood] : undefined
    if (mood !== 'nagging' && pool?.length && Math.random() < 0.8) return pool[Math.floor(Math.random() * pool.length)]
    return dollLine(mood, { overdue: overdue?.name, current: cur?.name, left })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mood, overdue?.name, lineSeed, ai?.at, left, data?.state?.rest])
  useEffect(() => {
    if (!data) return
    const t = setTimeout(() => { refreshAiLines() }, 3000)
    return () => clearTimeout(t)
  }, [data?.done, data?.total])
  useEffect(() => {
    if (ai?.day !== day) return
    takeAiIntro().then((first) => { if (first) toast('Psst! I use AI now to write my cheers 💖 Private tasks stay secret') })
  }, [ai?.day, day])

  const prevDone = useRef<number | null>(null)
  useEffect(() => {
    if (!data) return
    const wentUp = prevDone.current != null && prevDone.current < data.done
    if (wentUp && data.total > 0) {
      const pct = data.done / data.total, before = (data.done - 1) / data.total
      if (data.done === data.total) { haptic(2); toast('Everything done. Your flower is in full bloom 🌸') }
      else if (pct >= 0.8 && before < 0.8) { haptic(2); toast('Good day unlocked! Your flower bloomed 🌸') }
    }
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

  const pct = data && data.total ? data.done / data.total : 0
  const rest = !!data?.state?.rest
  const level = data?.state?.level || 'full'
  const next = data && !rest ? pickNext(data.timeline, nowMin) : null
  const after = next && data ? data.timeline.find((t) => !t.done && !t.skipped && t.id !== next.item.id && (toMinutes(t.start) ?? -1) > (toMinutes(next.item.start) ?? -1)) : undefined
  const focusFor = (t: TimelineItem): FocusRequest => ({
    label: t.name, emoji: t.emoji, itemId: t.id, itemType: t.type, habitId: t.habitId, category: t.category,
    minutes: t.minutes ?? (t.category === 'study' ? 25 : 15),
  })

  async function openEdit(item: TimelineItem) {
    if (item.type === 'block') setEdit({ kind: 'block', row: await db.routine_blocks.get(item.id) })
    else setEdit({ kind: 'appt', row: await db.appointments.get(item.id) })
  }
  const openItem = (item: TimelineItem) => {
    if (item.type === 'appointment') { openEdit(item); return }
    setAction({ id: item.id, name: item.name, emoji: item.emoji, start: item.start, skipped: item.skipped, from: item.from, editable: true, done: item.done,
      start_focus: () => requestFocus(focusFor(item)), toggle: () => { cheer(item.done); toggleItem(item, day) }, edit: () => openEdit(item) })
  }
  const openHabit = (it: HabitItem) => setAction({ id: it.habit.id, name: it.habit.name, emoji: it.habit.emoji || '🌱', skipped: it.skipped, from: it.from, editable: true, done: it.done,
    start_focus: it.habit.kind === 'count' ? undefined : () => requestFocus({ label: it.habit.name, emoji: it.habit.emoji || '🌱', itemId: it.habit.id, itemType: 'habit', minutes: 15 }),
    toggle: it.habit.kind === 'count' ? undefined : () => { cheer(it.done); toggleHabit(it.habit, day, it.value) },
    edit: () => setEdit({ kind: 'habit', row: it.habit }) })
  const openById = (id: string) => {
    const t = data?.timeline.find((x) => x.id === id); if (t) return openItem(t)
    const h = data?.habitItems.find((x) => x.habit.id === id); if (h) openHabit(h)
  }

  const pending = data?.timeline.filter((t) => !t.done) || []
  const doneItems = data?.timeline.filter((t) => t.done) || []
  const isNow = (it: TimelineItem) => { const s = toMinutes(it.start); const e = toMinutes(it.end) ?? (s != null ? s + 30 : null); return s != null && e != null && nowMin >= s && nowMin < e }
  const renderRow = (it: TimelineItem) => <Row key={it.key} item={it} isNow={isNow(it)} onOpen={() => openItem(it)} onToggle={() => { cheer(it.done); toggleItem(it, day) }} />

  return (
    <div className="today">
      <Header eyebrow={`${greeting(nowMin)}${name ? `, ${name}` : ''}`} title={<>Today <span className="hdr-date">{prettyDay(day).replace(/^\w+, /, '')}</span></>} />

      <div className="today-cols">
        <div className="col-main">
          <section className="hero compact" aria-label="Your day">
            <Doll mood={mood} line={line} pulse={pulse} size={84} onTap={() => setLineSeed((s) => s + 1)} />
            <div className="hero-progress">
              <Ring value={pct} size={46} stroke={6}><b>{Math.round(pct * 100)}%</b></Ring>
              <button className="hero-count" onClick={() => { haptic(); toast(pct >= 0.8 ? 'Your flower bloomed today 🌸 A good day!' : 'Your flower grows with everything you finish. At 80% it blooms 🌸') }}>
                <b>{data ? `${data.done} of ${data.total} done` : '…'}</b><small>Today’s flower <span aria-hidden>{flowerFor(pct)}</span></small>
              </button>
              {data && <DayChip day={day} level={level} rest={rest} />}
            </div>
          </section>

          <Notices next={next ? focusFor(next.item) : null} />

          {rest ? <RestCard /> : data && <>
            <NextUp next={next} after={after} onDone={(t) => { cheer(false); toggleItem(t, day) }} onMore={openItem} onStart={(t) => requestFocus(focusFor(t))} />
            {!next && data.total > 0 && <section className="card all-done"><span aria-hidden>🌸</span><div><b>{left ? 'Nothing else on the clock' : 'All done for today!'}</b><p>{left ? 'Only anytime things left. Pick one below 💗' : 'Go enjoy your evening. You earned it 💖'}</p></div></section>}
            <Priorities ids={data.priorities} timeline={data.timeline} habits={data.habitItems} onPick={() => setTopOpen(true)} />
            <button className="offtrack-btn" onClick={() => { haptic(); setOffOpen(true) }}>🫠 Off track? Let’s fix it<Tick /></button>
          </>}
        </div>

        {!rest && data && <div className="col-list">
          <section>
            <div className="list-head">
              <h3 className="section-title">{pending.length ? 'Rest of today' : 'Today’s list'}</h3>
              {doneItems.length > 0 && <button className="link small" onClick={() => { haptic(); setShowDone((s) => !s) }} aria-expanded={showDone}>{doneItems.length} done {showDone ? '▾' : '▸'}</button>}
            </div>
            {data.timeline.length === 0 && <p className="empty">Nothing scheduled. A free day! 🌸</p>}
            {showDone && doneItems.length > 0 && <ol className="timeline done-list">{doneItems.map(renderRow)}</ol>}
            {pending.length > 0 && <ol className="timeline">{pending.map(renderRow)}</ol>}
            {pending.length === 0 && doneItems.length > 0 && !showDone && <p className="empty">Every scheduled thing is checked off 💖</p>}
          </section>

          {data.habitItems.length > 0 && <section>
            <h3 className="section-title">Anytime today</h3>
            <ul className="timeline anytime-list">
              {data.habitItems.map((it) => (
                <HabitRow key={it.habit.id} it={it}
                  onToggle={() => { cheer(it.done); toggleHabit(it.habit, day, it.value) }}
                  onSet={(v) => { const willDone = v >= (it.habit.target || 1); if (willDone && !it.done) cheer(false); setHabitValue(it.habit, day, v) }}
                  onOpen={() => openHabit(it)} />
              ))}
            </ul>
          </section>}
          <p className="hint">Tap the circle to check off · tap the name for options</p>
        </div>}
      </div>

      <OffTrack open={offOpen} onClose={() => setOffOpen(false)} day={day} next={next ? focusFor(next.item) : null} level={level} rest={rest}
        timeline={data?.timeline || []} habits={data?.habitItems || []} onPickItem={openById} />
      <TopPicker open={topOpen} onClose={() => setTopOpen(false)} day={day} ids={data?.priorities || []} timeline={data?.timeline || []} habits={data?.habitItems || []} />
      <ItemActions target={action} day={day} priorities={data?.priorities || []} onClose={() => setAction(null)} onEdit={() => action?.edit()} />
      <AppointmentEditor open={edit.kind === 'appt'} appt={edit.row as Appointment} defaultDay={day} onClose={() => setEdit({ kind: null })} />
      <BlockEditor open={edit.kind === 'block'} block={edit.row as Block} habits={data?.allHabits || []} defaultDay={weekdayOf(day)} onClose={() => setEdit({ kind: null })} />
      <HabitEditor open={edit.kind === 'habit'} habit={edit.row as Habit} onClose={() => setEdit({ kind: null })} />
    </div>
  )
}
