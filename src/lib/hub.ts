// Study Hub, livros e metas. As metas ligadas a registros andam sozinhas (nada para marcar duas vezes).
import { db, save, uid, type Book, type Goal, type GoalMetric, type StudyType } from './db'
import { addDays, dayKey, weekStart } from './dates'
import { buildDays, loadRaw, summarize, type Summary } from './reports'

const alive = <T extends { deleted_at?: string | null }>(r: T) => !r.deleted_at

// ---------- estudo ----------
export const NO_GROUP = 'Other'

export function groupTypes(types: StudyType[]) {
  const map = new Map<string, StudyType[]>()
  for (const t of types.filter(alive).sort((a, b) => a.sort - b.sort)) {
    const g = t.grp?.trim() || NO_GROUP
    if (!map.has(g)) map.set(g, [])
    map.get(g)!.push(t)
  }
  // grupos com nome primeiro, "Other" no fim
  return [...map.entries()].sort(([a], [b]) => (a === NO_GROUP ? 1 : b === NO_GROUP ? -1 : 0))
}

export async function saveStudyType(t: Partial<StudyType> & { name: string }) {
  return save('study_session_types', { sort: Date.now() % 100000, ...t, id: t.id || uid(), name: t.name.trim().slice(0, 60), grp: t.grp?.trim() || null } as StudyType)
}

// ---------- livros ----------
export async function addBook(title: string) {
  return save('books', { id: uid(), title: title.trim().slice(0, 200), started_on: dayKey(), finished_on: null } as Book)
}
export async function finishBook(b: Book) { return save('books', { ...b, finished_on: dayKey() }) }
export async function reopenBook(b: Book) { return save('books', { ...b, finished_on: null }) }

// ---------- metas ----------
export function periodKeyOf(period: Goal['period'], today = dayKey()) {
  return period === 'week' ? weekStart(today) : period === 'month' ? today.slice(0, 7) : today.slice(0, 4)
}
export function periodRange(period: Goal['period'], key: string): [string, string] {
  if (period === 'week') return [key, addDays(key, 6)]
  if (period === 'month') { const end = addDays(addDays(`${key}-28`, 4).slice(0, 8) + '01', -1); return [`${key}-01`, end] }
  return [`${key}-01-01`, `${key}-12-31`]
}

export const METRICS: Record<GoalMetric, { label: string; unit: string }> = {
  steps: { label: 'My own steps', unit: 'steps' },
  study_hours: { label: 'Study hours', unit: 'h' },
  study_days: { label: 'Study days', unit: 'days' },
  gym_days: { label: 'Gym days', unit: 'days' },
  read_days: { label: 'Reading days', unit: 'days' },
  good_days: { label: 'Good days', unit: 'days' },
  books: { label: 'Books finished', unit: 'books' },
}

/** Progresso de uma meta a partir do resumo do período (puro, testável). */
export function goalProgress(g: Goal, s: Summary | null, booksDone: number) {
  if (g.metric === 'steps') {
    const total = g.steps.length
    const done = g.steps.filter((x) => x.done).length
    return { value: done, target: total, ratio: total ? done / total : 0 }
  }
  const value = g.metric === 'books' ? booksDone
    : !s ? 0
    : g.metric === 'study_hours' ? Math.round((s.studyMin / 60) * 10) / 10
    : g.metric === 'study_days' ? s.studyDays
    : g.metric === 'gym_days' ? s.gymDays
    : g.metric === 'read_days' ? s.readDays
    : s.goodDays
  const target = Number(g.target) || 1
  return { value, target, ratio: Math.min(1, value / target) }
}

export async function loadGoals(today = dayKey()) {
  const [goals, books] = await Promise.all([db.goals.toArray(), db.books.toArray()])
  const live = goals.filter(alive)
  const out = []
  for (const g of live) {
    const [from, to] = periodRange(g.period, g.period_key)
    const s = g.metric === 'steps' || g.metric === 'books' ? null
      : summarize(buildDays(await loadRaw(from, to), from, to, today), from, to)
    const booksDone = books.filter((b) => alive(b) && b.finished_on && b.finished_on >= from && b.finished_on <= to).length
    out.push({ g, current: g.period_key === periodKeyOf(g.period, today), ...goalProgress(g, s, booksDone) })
  }
  const order = { week: 0, month: 1, year: 2 }
  return out.sort((a, b) => Number(b.current) - Number(a.current) || order[a.g.period] - order[b.g.period])
}

export async function saveGoal(g: Partial<Goal> & { title: string; period: Goal['period']; metric: GoalMetric }) {
  return save('goals', { steps: [], ...g, id: g.id || uid(), title: g.title.trim().slice(0, 200), period_key: g.period_key || periodKeyOf(g.period) } as Goal)
}
