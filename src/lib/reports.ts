// Relatórios, jardim e conquistas. Tudo calculado do que ela já registra (nada para preencher de novo).
import { db, type Block, type Checkin, type DayRow, type Habit, type StudySession } from './db'
import { addDays, dayKey, daysBetween } from './dates'
import { plannedFor, streakOf, type DayScore, type DayState } from './calc'

const alive = <T extends { deleted_at?: string | null }>(r: T) => !r.deleted_at

export interface DayReport { day: string; score: DayScore; studyMin: number; studied: boolean; gym: boolean; read: boolean }

export interface Raw { habits: Habit[]; blocks: Block[]; checkins: Checkin[]; days: DayRow[]; sessions: StudySession[] }

export async function loadRaw(from: string, to: string): Promise<Raw> {
  const [habits, blocks, checkins, days, sessions] = await Promise.all([
    db.habits.toArray(), db.routine_blocks.toArray(),
    db.checkins.where('day').between(from, to, true, true).toArray(),
    db.days.where('day').between(from, to, true, true).toArray(),
    db.study_sessions.where('day').between(from, to, true, true).toArray(),
  ])
  return { habits, blocks, checkins: checkins.filter(alive), days: days.filter(alive), sessions: sessions.filter(alive) }
}

const isGym = (x: { name: string; category?: string | null }) => x.category === 'gym' || /gym|workout|treino|academia/i.test(x.name)
const isRead = (x: { name: string }) => /read|leitura|book|livro/i.test(x.name)
const isStudy = (x: { name: string; category?: string | null }) => x.category === 'study' || /study|english|estud/i.test(x.name)

/** Um dia a dia, com o mesmo placar do app (níveis, descanso, pular, agenda por versão). Pura: testável. */
export function buildDays(raw: Raw, from: string, to: string, today: string): DayReport[] {
  const ck = new Map<string, number>()
  for (const c of raw.checkins) ck.set(`${c.item_id}@${c.day}`, c.value)
  const states = new Map<string, DayState>()
  for (const d of raw.days) states.set(d.day, { level: d.level, rest: d.rest, adjustments: d.adjustments })
  const habitById = new Map(raw.habits.map((h) => [h.id, h]))
  const out: DayReport[] = []
  for (let day = from; day <= to && day <= today; day = addDays(day, 1)) {
    const st = states.get(day)
    const blocks = plannedFor(raw.blocks, day, st)
    const covered = new Set(blocks.map((b) => b.item.habit_id).filter(Boolean))
    const habits = plannedFor(raw.habits, day, st).filter((h) => !covered.has(h.id))
    const v = (id: string) => ck.get(`${id}@${day}`) ?? 0
    const blockDone = (b: Block) => v(b.id) > 0 || (!!b.habit_id && v(b.habit_id) > 0)
    const habitDone = (id: string, target: number | null) => {
      const h = habitById.get(id); if (!h) return false
      return h.kind === 'count' ? v(id) >= (target || h.target || 1) : v(id) > 0
    }
    const doneOf = (id: string, target: number | null) => {
      const b = raw.blocks.find((x) => x.id === id)
      return b ? blockDone(b) : habitDone(id, target)
    }
    // placar: reaproveita a regra do motor
    const plan = [...blocks, ...habits]
    const skipped = (id: string) => !!st?.adjustments?.[id]?.skip
    const done = plan.filter((p) => !skipped(p.id) && doneOf(p.id, p.target)).length
    const minPlan = [...plannedFor(raw.blocks, day, { ...st, level: 'minimum' }), ...plannedFor(raw.habits, day, { ...st, level: 'minimum' }).filter((h) => !covered.has(h.id))]
    const minimumDone = minPlan.length > 0 && minPlan.every((p) => !skipped(p.id) && doneOf(p.id, p.target))
    const pct = plan.length ? done / plan.length : 0
    const score: DayScore = st?.rest
      ? { planned: 0, done: 0, pct: 0, minimumDone: false, good: true, rest: true }
      : { planned: plan.length, done, pct, minimumDone, good: plan.length > 0 && (pct >= 0.8 || minimumDone), rest: false }
    const studyMin = raw.sessions.filter((s) => s.day === day).reduce((a, s) => a + Number(s.minutes || 0), 0)
    const anyDone = (pred: (x: { name: string; category?: string | null }) => boolean) =>
      raw.blocks.some((b) => pred(b) && v(b.id) > 0) || raw.habits.some((h) => pred(h) && v(h.id) > 0)
    out.push({ day, score, studyMin, studied: studyMin > 0 || anyDone(isStudy), gym: anyDone(isGym), read: anyDone(isRead) })
  }
  return out
}

export interface Summary {
  from: string; to: string
  counted: number; goodDays: number; consistency: number; avgPct: number
  studyMin: number; studyDays: number; gymDays: number; readDays: number; restDays: number
  bestStreak: number
}

export function summarize(days: DayReport[], from: string, to: string): Summary {
  // hoje ainda não acabou: só entra na conta quando já virou dia bom (não pune a manhã)
  const now = dayKey()
  const counted = days.filter((d) => !d.score.rest && d.score.planned > 0 && (d.day !== now || d.score.good))
  const good = counted.filter((d) => d.score.good).length
  return {
    from, to, counted: counted.length, goodDays: good,
    consistency: counted.length ? good / counted.length : 0,
    avgPct: counted.length ? counted.reduce((a, d) => a + d.score.pct, 0) / counted.length : 0,
    studyMin: days.reduce((a, d) => a + d.studyMin, 0),
    studyDays: days.filter((d) => d.studied).length,
    gymDays: days.filter((d) => d.gym).length,
    readDays: days.filter((d) => d.read).length,
    restDays: days.filter((d) => d.score.rest).length,
    bestStreak: streakOf(days, to).best,
  }
}

/** Relatório do período e do período anterior de mesmo tamanho. */
export async function report(from: string, to: string, today = dayKey()) {
  const len = daysBetween(from, to) + 1
  const pFrom = addDays(from, -len), pTo = addDays(from, -1)
  const raw = await loadRaw(pFrom, to)
  const cur = buildDays(raw, from, to, today)
  const prev = buildDays(raw, pFrom, pTo, today)
  return { days: cur, now: summarize(cur, from, to), before: summarize(prev, pFrom, pTo) }
}

// ---------- conquistas ----------
export interface Badge { id: string; emoji: string; title: string; detail: string; got: boolean; progress: number }

const steps = (id: string, emoji: string, value: number, marks: number[], title: (n: number) => string, detail: (n: number) => string): Badge[] =>
  marks.map((m) => ({ id: `${id}-${m}`, emoji, title: title(m), detail: detail(m), got: value >= m, progress: Math.min(1, value / m) }))

/** Conquistas são marcos, não pontos. */
export function badgesFrom(days: DayReport[], today: string, booksDone = 0): Badge[] {
  const studyH = days.reduce((a, d) => a + d.studyMin, 0) / 60
  const gym = days.filter((d) => d.gym).length
  const read = days.filter((d) => d.read).length
  const good = days.filter((d) => !d.score.rest && d.score.good && d.score.planned > 0).length
  const streak = streakOf(days, today).best
  // Comeback Girl: um dia bom logo depois de um ou mais dias ruins
  let comebacks = 0, wasBad = false
  for (const d of days) {
    if (d.score.rest || d.score.planned === 0) continue
    if (!d.score.good) wasBad = true
    else { if (wasBad) comebacks++; wasBad = false }
  }
  return [
    ...steps('comeback', '🦋', comebacks, [1, 5, 10], (n) => n === 1 ? 'Comeback Girl' : `Comeback Girl ×${n}`, (n) => n === 1 ? 'Had an off day and came right back' : `Came back ${n} times`),
    ...steps('streak', '🔥', streak, [3, 7, 14, 30], (n) => `${n} good days in a row`, () => 'Rest days don’t break it'),
    ...steps('good', '🌸', good, [7, 30, 100], (n) => `${n} good days`, () => '80% of the plan, or your Minimum'),
    ...steps('study', '📚', studyH, [1, 5, 10, 25, 50, 100], (n) => `${n} ${n === 1 ? 'hour' : 'hours'} of study`, () => 'From your Focus and study timers'),
    ...steps('gym', '💪', gym, [5, 10, 25, 50], (n) => `${n} gym days`, () => 'Every workout counts'),
    ...steps('read', '📖', read, [7, 30, 100], (n) => `${n} reading days`, () => 'A little every day'),
    ...steps('books', '📕', booksDone, [1, 5, 10], (n) => n === 1 ? 'First book finished' : `${n} books finished`, () => 'From your Reading list'),
  ]
}

export async function allTimeBadges(today = dayKey()) {
  const first = (await db.checkins.orderBy('day').first())?.day ?? today
  const from = first < addDays(today, -730) ? addDays(today, -730) : first
  const [raw, books] = await Promise.all([loadRaw(from, today), db.books.toArray()])
  return badgesFrom(buildDays(raw, from, today, today), today, books.filter((b) => !b.deleted_at && b.finished_on).length)
}

/** Conquistas novas desde a última olhada. Na primeira vez só memoriza (não enche de avisos). */
export async function newBadges(today = dayKey()): Promise<Badge[]> {
  const { getMeta, setMeta } = await import('./db')
  const list = (await allTimeBadges(today)).filter((b) => b.got)
  const seen = await getMeta<string[] | null>('badges-seen', null)
  await setMeta('badges-seen', list.map((b) => b.id))
  if (!seen) return []
  return list.filter((b) => !seen.includes(b.id))
}
