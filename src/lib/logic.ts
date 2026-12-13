import { db, save, uid, type Appointment, type Block, type Checkin, type DayRow, type Habit } from './db'
import { broughtIn, plannedFor, scheduleOn, type Adjustment, type DayState } from './calc'
import { supabase } from './supabase'
import { addDays, nowMinutes, toMinutes, weekdayOf } from './dates'

export type Mood = 'happy' | 'proud' | 'nagging' | 'sad' | 'sleepy' | 'celebrating' | 'studying' | 'gym'

export interface TimelineItem {
  key: string; type: 'block' | 'appointment'; id: string; name: string; emoji: string
  start: string | null; end: string | null; category?: string | null; habitId?: string | null; done: boolean; private?: boolean
  /** pulada hoje (conta como não feita) */
  skipped?: boolean
  /** veio de outro dia (data de origem) */
  from?: string
  /** versão curta do dia (nível ou encurtada), em minutos */
  minutes?: number | null
}
export interface HabitItem { habit: Habit; value: number; done: boolean; skipped?: boolean; from?: string }

export const checkinId = (itemId: string, day: string) => `${itemId}@${day}`
const alive = <T extends { deleted_at?: string | null }>(r: T) => !r.deleted_at

/** id do estado do dia: estável entre aparelhos para não duplicar linhas offline */
async function dayRowId(day: string) {
  const { data } = await supabase.auth.getSession()
  return `${data.session?.user.id ?? 'local'}:${day}`
}

export async function getDayState(day: string): Promise<DayRow | undefined> {
  const rows = await db.days.where('day').equals(day).toArray()
  return rows.find(alive)
}

export async function setDayState(day: string, patch: Partial<Pick<DayRow, 'level' | 'rest' | 'adjustments' | 'priorities'>>) {
  const prev = await getDayState(day)
  const id = prev?.id ?? await dayRowId(day)
  return save('days', { level: 'full', rest: false, adjustments: {}, priorities: [], ...(prev || {}), ...patch, id, day, deleted_at: null } as DayRow)
}

/** Ajusta um item só neste dia (pular, mover, encurtar, levar para outro dia). null limpa. */
export async function adjustItem(day: string, itemId: string, adj: Adjustment | null) {
  const prev = await getDayState(day)
  const adjustments = { ...(prev?.adjustments || {}) }
  if (adj) adjustments[itemId] = { ...(adjustments[itemId] || {}), ...adj }
  else delete adjustments[itemId]
  // levar para outro dia: tira das prioridades de hoje
  const priorities = adj?.to_day ? (prev?.priorities || []).filter((x) => x !== itemId) : prev?.priorities
  return setDayState(day, { adjustments, priorities })
}

export async function togglePriority(day: string, itemId: string): Promise<'added' | 'removed' | 'full'> {
  const prev = await getDayState(day)
  const cur = prev?.priorities || []
  if (cur.includes(itemId)) { await setDayState(day, { priorities: cur.filter((x) => x !== itemId) }); return 'removed' }
  if (cur.length >= 3) return 'full'
  await setDayState(day, { priorities: [...cur, itemId] })
  return 'added'
}

export async function loadDay(day: string) {
  const [blocks, appts, checkins, habits, dayRows] = await Promise.all([
    db.routine_blocks.toArray(), db.appointments.where('day').equals(day).toArray(),
    db.checkins.where('day').equals(day).toArray(), db.habits.toArray(),
    db.days.where('day').between(addDays(day, -14), day, true, true).toArray(),
  ])
  const dayRow = dayRows.find((r) => alive(r) && r.day === day)
  const state: DayState | null = dayRow ? { level: dayRow.level, rest: dayRow.rest, adjustments: dayRow.adjustments } : null
  // o que foi levado de um dia anterior para hoje
  const others: Record<string, DayState> = {}
  for (const r of dayRows) if (alive(r) && r.day !== day) others[r.day] = { adjustments: r.adjustments }
  const fromDay = (id: string) => Object.entries(others).find(([, st]) => st.adjustments?.[id]?.to_day === day)?.[0]
  const extraBlocks = state?.rest ? [] : broughtIn(blocks.filter(alive), day, others)
  const extraHabits = state?.rest ? [] : broughtIn(habits.filter(alive), day, others)
  const ck = new Map<string, Checkin>()
  for (const c of checkins) if (alive(c)) ck.set(c.item_id, c)
  const blockPlan = [...plannedFor(blocks, day, state), ...extraBlocks.map((b) => ({ id: b.id, item: b, target: null, minutes: null, moved: null }))]
    .filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i)
  const todaysBlocks = blockPlan.map((p) => p.item)
  const timeline: TimelineItem[] = [
    ...blockPlan.map(({ item: b, moved, minutes }) => ({
      key: 'b' + b.id, type: 'block' as const, id: b.id, name: b.name, emoji: b.emoji || '✨',
      start: moved || b.start_time, end: moved ? null : b.end_time ?? null, category: b.category, habitId: b.habit_id, private: !!b.private,
      skipped: !!state?.adjustments?.[b.id]?.skip, from: fromDay(b.id), minutes, done: (ck.get(b.id)?.value ?? 0) > 0 || (!!b.habit_id && (ck.get(b.habit_id)?.value ?? 0) > 0),
    })),
    ...appts.filter(alive).map((a) => ({
      key: 'a' + a.id, type: 'appointment' as const, id: a.id, name: a.title, emoji: a.emoji || '📌',
      start: a.start_time ?? null, end: a.end_time ?? null, private: !!a.private, done: (ck.get(a.id)?.value ?? 0) > 0,
    })),
  ].sort((x, y) => (toMinutes(x.start) ?? 9999) - (toMinutes(y.start) ?? 9999))
  const covered = new Set(todaysBlocks.map((b) => b.habit_id).filter(Boolean))
  const habitPlan = [...plannedFor(habits, day, state), ...extraHabits.map((h) => ({ id: h.id, item: h, target: h.target ?? null, minutes: null, moved: null }))]
    .filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i)
  const habitItems: HabitItem[] = habitPlan.filter((p) => !covered.has(p.id))
    .sort((a, b) => a.item.sort - b.item.sort)
    .map(({ item: h, target }) => {
      const value = ck.get(h.id)?.value ?? 0
      const goal = target || h.target || 1
      return { habit: { ...h, target: h.kind === 'count' ? goal : h.target }, value, done: h.kind === 'count' ? value >= goal : value > 0, skipped: !!state?.adjustments?.[h.id]?.skip, from: fromDay(h.id) }
    })
  const total = timeline.length + habitItems.length
  const done = timeline.filter((t) => t.done).length + habitItems.filter((h) => h.done).length
  return { timeline, habitItems, total, done, state, priorities: dayRow?.priorities || [], allHabits: habits.filter(alive), blocks: blocks.filter(alive) }
}

async function setCheck(itemType: Checkin['item_type'], itemId: string, day: string, value: number) {
  const id = checkinId(itemId, day)
  const prev = await db.checkins.get(id)
  await save('checkins', { ...(prev || {}), id, item_type: itemType, item_id: itemId, day, value, deleted_at: value > 0 ? null : new Date().toISOString() } as Checkin)
}

export async function toggleItem(item: TimelineItem, day: string) {
  const v = item.done ? 0 : 1
  await setCheck(item.type, item.id, day, v)
  if (item.habitId) await setCheck('habit', item.habitId, day, v)
}

export async function toggleHabit(h: Habit, day: string, current: number) {
  await setCheck('habit', h.id, day, current > 0 ? 0 : 1)
}

export async function setHabitValue(h: Habit, day: string, value: number) {
  await setCheck('habit', h.id, day, Math.max(0, value))
}

export function currentItem(timeline: TimelineItem[], now = nowMinutes()) {
  return timeline.find((t) => {
    const s = toMinutes(t.start); if (s == null) return false
    const e = toMinutes(t.end) ?? s + 30
    return now >= s && now < e
  })
}

export function overdueItems(timeline: TimelineItem[], now = nowMinutes()) {
  return timeline.filter((t) => {
    if (t.done) return false
    const s = toMinutes(t.start); if (s == null) return false
    const e = toMinutes(t.end) ?? s + 30
    return now > e + 10 && now - e < 180 // só cobra o que venceu nas últimas 3 horas
  }).reverse() // o mais recente primeiro
}

export function moodFor(d: { timeline: TimelineItem[]; total: number; done: number }, isToday: boolean, now = nowMinutes()): Mood {
  if (d.total > 0 && d.done === d.total) return 'celebrating'
  if (!isToday) return 'happy'
  const pending = d.total - d.done
  // à noite: se ainda tem muita coisa, ela cobra (irritada, nunca triste); depois das 22h, hora de dormir
  if (now >= 22 * 60 || now < 5 * 60) return 'sleepy'
  if (now >= 21 * 60) return pending / Math.max(1, d.total) > 0.5 ? 'nagging' : 'sleepy'
  const cur = currentItem(d.timeline, now)
  if (cur && !cur.done && cur.category === 'study') return 'studying'
  if (cur && !cur.done && cur.category === 'gym') return 'gym'
  if (overdueItems(d.timeline, now).length) return 'nagging'
  return 'happy'
}

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
export function dollLine(mood: Mood, ctx: { overdue?: string; current?: string; left: number; name?: string }): string {
  switch (mood) {
    case 'celebrating': return pick(['100%! Who IS she?! 🎉', 'Every single thing done. I’m so proud of us 💖', 'Perfect day unlocked ✨ Go treat yourself!'])
    case 'proud': return pick(['Look at you go! 💖', 'Yesss! One less thing 🌸', 'That’s my girl ✨', 'Discipline looks good on you 💅'])
    case 'nagging': return ctx.overdue ? pick([
      `“${ctx.overdue}”. Now. Go go go! 😤`,
      `Excuse me?! “${ctx.overdue}” is still waiting 👀`,
      `Don’t make me come over there. “${ctx.overdue}”, chop chop! 💢`,
      `I believe in you, but I also see “${ctx.overdue}” unchecked 🙄`,
      `Two minutes. Just start “${ctx.overdue}”. GO! ⚡`]) : pick([
      `${ctx.left} things still open and it’s getting late! Quick wins, let’s go 😤`,
      'We are NOT ending the day like this. Pick one thing and do it 💢',
      'Phone down, checklist up. Go! ⚡'])
    case 'studying': return pick(['Study time! Repeat after me: “I am consistent.” 📚', 'Shadowing mode ON 🎧 Let’s go!', 'Five more minutes of English, you can do it 📖'])
    case 'gym': return pick(['Gym o’clock! Let’s get those gains 💪', 'Sneakers on, excuses off 🏋️‍♀️', 'Future you says thank you 💪'])
    case 'sleepy': return pick(['Phone down, eyes closed. Big day tomorrow 🌙', 'Bedtime, bestie. 5:30 comes fast 😴', 'Good job today. Now sleep 💤'])
    case 'sad': return pick(['Hmph. Tomorrow we come back stronger 💪', 'Not our best day… but we don’t quit 🌱'])
    default: return ctx.left > 0
      ? pick([`${ctx.left} things left today. Let’s crush them! 💪`, 'Discipline today, proud tomorrow ✨', 'Let’s make today count 🌷', 'Your garden is waiting for a new flower 🌸'])
      : 'Nothing planned yet. Add something cute? 🌸'
  }
}

// ---------- histórico ----------
export interface DayStat { day: string; scheduled: number; done: number; rest?: boolean }

export async function habitHistory(from: string, to: string) {
  const [habits, checkins, dayRows] = await Promise.all([
    db.habits.toArray(), db.checkins.where('day').between(from, to, true, true).toArray(),
    db.days.where('day').between(from, to, true, true).toArray(),
  ])
  const states = new Map<string, DayState>()
  for (const r of dayRows) if (alive(r)) states.set(r.day, { level: r.level, rest: r.rest, adjustments: r.adjustments })
  const days: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d)
  // a agenda de cada dia vem da versão que valia naquele dia (pausar ou mudar dias não reescreve o passado)
  const plans = new Map<string, Map<string, number | null>>()
  for (const day of days) plans.set(day, new Map(plannedFor(habits, day, states.get(day)).map((p) => [p.id, p.target])))
  const shown = habits.filter((h) => days.some((d) => plans.get(d)!.has(h.id)) || (alive(h) && !h.paused)).sort((a, b) => a.sort - b.sort)
  const doneMap = new Map<string, number>()
  for (const c of checkins) if (alive(c) && c.item_type === 'habit') doneMap.set(checkinId(c.item_id, c.day), c.value)
  const isScheduled = (h: Habit, day: string) => !!plans.get(day)?.has(h.id)
  const isDone = (h: Habit, day: string) => {
    const v = doneMap.get(checkinId(h.id, day)) ?? 0
    const goal = plans.get(day)?.get(h.id) ?? h.target ?? 1
    return h.kind === 'count' ? v >= (goal || 1) : v > 0
  }
  const perDay: DayStat[] = days.map((day) => {
    const sch = shown.filter((h) => isScheduled(h, day))
    return { day, scheduled: sch.length, done: sch.filter((h) => isDone(h, day)).length, rest: !!states.get(day)?.rest }
  })
  return { habits: shown, days, isDone, isScheduled, perDay }
}

export async function streaks(h: Habit, today: string) {
  const from = addDays(today, -400)
  const cks = await db.checkins.where('item_id').equals(h.id).toArray()
  const done = new Set(cks.filter((c) => alive(c) && (h.kind === 'count' ? c.value >= (h.target || 1) : c.value > 0)).map((c) => c.day))
  let best = 0, run = 0
  for (let d = from; d <= today; d = addDays(d, 1)) {
    const s = scheduleOn(h, d)
    if (!s || s.paused || !s.days.includes(weekdayOf(d))) continue
    if (done.has(d)) { run++; best = Math.max(best, run) }
    else if (d !== today) run = 0
  }
  return { current: run, best }
}

export async function addAppointment(a: Omit<Appointment, 'id' | 'updated_at' | 'reminder'> & { id?: string }) {
  return save('appointments', { reminder: true, ...a, id: a.id || uid() } as Appointment)
}

export type { Block, Habit, Appointment }
