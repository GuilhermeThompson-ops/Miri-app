import { db, save, uid, type Appointment, type Block, type Checkin, type Habit } from './db'
import { addDays, nowMinutes, toMinutes, weekdayOf } from './dates'

export type Mood = 'happy' | 'proud' | 'nagging' | 'sad' | 'sleepy' | 'celebrating' | 'studying' | 'gym'

export interface TimelineItem {
  key: string; type: 'block' | 'appointment'; id: string; name: string; emoji: string
  start: string | null; end: string | null; category?: string | null; habitId?: string | null; done: boolean; private?: boolean
}
export interface HabitItem { habit: Habit; value: number; done: boolean }

export const checkinId = (itemId: string, day: string) => `${itemId}@${day}`
const alive = <T extends { deleted_at?: string | null }>(r: T) => !r.deleted_at

export async function loadDay(day: string) {
  const wd = weekdayOf(day)
  const [blocks, appts, checkins, habits] = await Promise.all([
    db.routine_blocks.toArray(), db.appointments.where('day').equals(day).toArray(),
    db.checkins.where('day').equals(day).toArray(), db.habits.toArray(),
  ])
  const ck = new Map<string, Checkin>()
  for (const c of checkins) if (alive(c)) ck.set(c.item_id, c)
  const todaysBlocks = blocks.filter(alive).filter((b) => b.days.includes(wd))
  const timeline: TimelineItem[] = [
    ...todaysBlocks.map((b) => ({
      key: 'b' + b.id, type: 'block' as const, id: b.id, name: b.name, emoji: b.emoji || '✨',
      start: b.start_time, end: b.end_time ?? null, category: b.category, habitId: b.habit_id, private: !!b.private, done: (ck.get(b.id)?.value ?? 0) > 0 || (!!b.habit_id && (ck.get(b.habit_id)?.value ?? 0) > 0),
    })),
    ...appts.filter(alive).map((a) => ({
      key: 'a' + a.id, type: 'appointment' as const, id: a.id, name: a.title, emoji: a.emoji || '📌',
      start: a.start_time ?? null, end: a.end_time ?? null, private: !!a.private, done: (ck.get(a.id)?.value ?? 0) > 0,
    })),
  ].sort((x, y) => (toMinutes(x.start) ?? 9999) - (toMinutes(y.start) ?? 9999))
  const covered = new Set(todaysBlocks.map((b) => b.habit_id).filter(Boolean))
  const habitItems: HabitItem[] = habits.filter(alive).filter((h) => !h.paused && h.days.includes(wd) && !covered.has(h.id))
    .sort((a, b) => a.sort - b.sort)
    .map((h) => {
      const value = ck.get(h.id)?.value ?? 0
      return { habit: h, value, done: h.kind === 'count' ? value >= (h.target || 1) : value > 0 }
    })
  const total = timeline.length + habitItems.length
  const done = timeline.filter((t) => t.done).length + habitItems.filter((h) => h.done).length
  return { timeline, habitItems, total, done, allHabits: habits.filter(alive), blocks: blocks.filter(alive) }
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
export interface DayStat { day: string; scheduled: number; done: number }

export async function habitHistory(from: string, to: string) {
  const [habits, checkins] = await Promise.all([db.habits.toArray(), db.checkins.where('day').between(from, to, true, true).toArray()])
  const live = habits.filter(alive).filter((h) => !h.paused).sort((a, b) => a.sort - b.sort)
  const doneMap = new Map<string, number>()
  for (const c of checkins) if (alive(c) && c.item_type === 'habit') doneMap.set(checkinId(c.item_id, c.day), c.value)
  const isDone = (h: Habit, day: string) => {
    const v = doneMap.get(checkinId(h.id, day)) ?? 0
    return h.kind === 'count' ? v >= (h.target || 1) : v > 0
  }
  const days: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d)
  const perDay: DayStat[] = days.map((day) => {
    const wd = weekdayOf(day)
    const sch = live.filter((h) => h.days.includes(wd))
    return { day, scheduled: sch.length, done: sch.filter((h) => isDone(h, day)).length }
  })
  return { habits: live, days, isDone, perDay }
}

export async function streaks(h: Habit, today: string) {
  const from = addDays(today, -400)
  const cks = await db.checkins.where('item_id').equals(h.id).toArray()
  const done = new Set(cks.filter((c) => alive(c) && (h.kind === 'count' ? c.value >= (h.target || 1) : c.value > 0)).map((c) => c.day))
  let best = 0, run = 0, current = 0
  for (let d = from; d <= today; d = addDays(d, 1)) {
    if (!h.days.includes(weekdayOf(d))) continue
    if (done.has(d)) { run++; best = Math.max(best, run) }
    else if (d !== today) run = 0
  }
  current = run
  return { current, best }
}

export async function addAppointment(a: Omit<Appointment, 'id' | 'updated_at' | 'reminder'> & { id?: string }) {
  return save('appointments', { reminder: true, ...a, id: a.id || uid() } as Appointment)
}

export type { Block, Habit, Appointment }
