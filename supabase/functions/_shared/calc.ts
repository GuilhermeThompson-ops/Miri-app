// Motor de cálculo do Miri. Puro, sem dependências: roda no app (Vite) e nas Edge Functions (Deno).
// Regras decididas com o Guilherme (13/12/2026):
//  - dia bom: 80% ou mais do planejado, ou todo o Minimum cumprido;
//  - pulada conta como não feita; descanso programado não é falha (dia de descanso fica fora da conta);
//  - mudar dias, pausar ou trocar meta não reescreve o passado (history).

export type Level = 'full' | 'light' | 'minimum'
export const LEVELS: Level[] = ['full', 'light', 'minimum']

export interface LevelGoal { target?: number | null; minutes?: number | null }
export type LevelMap = Partial<Record<'light' | 'minimum', LevelGoal>>

export interface Schedule {
  days: number[]
  paused?: boolean
  target?: number | null
  levels?: LevelMap
}
export interface ScheduleVersion extends Schedule { until: string }

export interface SchedItem extends Schedule {
  id: string
  created_at?: string | null
  deleted_at?: string | null
  history?: ScheduleVersion[] | null
}

export interface Adjustment {
  skip?: boolean
  /** novo horário de início, HH:MM */
  move?: string | null
  /** duração encurtada, em minutos */
  minutes?: number | null
  /** levada para outro dia (some deste) */
  to_day?: string | null
}
export interface DayState {
  level?: Level
  rest?: boolean
  adjustments?: Record<string, Adjustment>
}

// ---------- datas (chaves YYYY-MM-DD, sem fuso) ----------
function utc(k: string) {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12))
}
export function weekday(k: string): number { return utc(k).getUTCDay() }
export function plusDays(k: string, n: number): string {
  const d = utc(k); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10)
}

/** Dia (Londres) a partir de um timestamp ISO. */
export function dayOfIso(iso: string, tz = 'Europe/London'): string {
  const p: Record<string, string> = {}
  for (const x of new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(iso))) p[x.type] = x.value
  return `${p.year}-${p.month}-${p.day}`
}

// ---------- agenda por versão ----------

/** A agenda que valia naquele dia, ou null se o item não existia (criado depois ou já apagado). */
export function scheduleOn(item: SchedItem, day: string, tz?: string): Schedule | null {
  if (item.created_at && day < dayOfIso(item.created_at, tz)) return null
  if (item.deleted_at && day >= dayOfIso(item.deleted_at, tz)) return null
  const hist = [...(item.history || [])].sort((a, b) => (a.until < b.until ? -1 : 1))
  for (const v of hist) if (day < v.until) return v
  return item
}

/** Meta efetiva do item num nível; null = item fora desse nível. */
export function goalFor(s: Schedule, level: Level): LevelGoal | null {
  if (level === 'full') return { target: s.target ?? null }
  const g = s.levels?.[level]
  if (!g) return null
  return { target: g.target ?? s.target ?? null, minutes: g.minutes ?? null }
}

export interface Planned { id: string; target: number | null; minutes: number | null; moved?: string | null }

/** O que está planejado para o dia, já com nível, descanso e ajustes aplicados. */
export function plannedFor<T extends SchedItem>(items: T[], day: string, state?: DayState | null, tz?: string): (Planned & { item: T })[] {
  if (state?.rest) return []
  const level = state?.level || 'full'
  const wd = weekday(day)
  const out: (Planned & { item: T })[] = []
  for (const it of items) {
    const s = scheduleOn(it, day, tz)
    if (!s || s.paused || !s.days.includes(wd)) continue
    const g = goalFor(s, level)
    if (!g) continue
    const adj = state?.adjustments?.[it.id]
    if (adj?.to_day && adj.to_day !== day) continue
    out.push({ id: it.id, item: it, target: g.target ?? null, minutes: adj?.minutes ?? g.minutes ?? null, moved: adj?.move ?? null })
  }
  return out
}

/** Item vindo de outro dia por "levar para outro dia". */
export function broughtIn<T extends SchedItem>(items: T[], day: string, states: Record<string, DayState | undefined>): T[] {
  const ids = new Set<string>()
  for (const [from, st] of Object.entries(states)) {
    if (from === day || !st?.adjustments) continue
    for (const [id, a] of Object.entries(st.adjustments)) if (a.to_day === day) ids.add(id)
  }
  return items.filter((i) => ids.has(i.id))
}

// ---------- placar do dia ----------
export interface DayScore {
  planned: number
  done: number
  pct: number
  /** todo o Minimum do dia feito (só conta se o Minimum tiver algo) */
  minimumDone: boolean
  good: boolean
  rest: boolean
}

export function scoreDay(
  items: SchedItem[], day: string, state: DayState | null | undefined,
  isDone: (id: string, target: number | null) => boolean, tz?: string,
): DayScore {
  if (state?.rest) return { planned: 0, done: 0, pct: 0, minimumDone: false, good: true, rest: true }
  const plan = plannedFor(items, day, state, tz)
  const skipped = (id: string) => !!state?.adjustments?.[id]?.skip
  const done = plan.filter((p) => !skipped(p.id) && isDone(p.id, p.target)).length
  const pct = plan.length ? done / plan.length : 0
  const minPlan = plannedFor(items, day, { ...state, level: 'minimum' }, tz)
  const minimumDone = minPlan.length > 0 && minPlan.every((p) => !skipped(p.id) && isDone(p.id, p.target))
  return { planned: plan.length, done, pct, minimumDone, good: plan.length > 0 && (pct >= 0.8 || minimumDone), rest: false }
}

/** Grava a versão anterior quando algo da agenda muda. Mudança vale a partir de hoje. */
export function withHistory<T extends SchedItem>(prev: T | null | undefined, next: T, today: string): T {
  if (!prev) return { ...next, history: next.history || [] }
  const changed = JSON.stringify([[...prev.days].sort(), !!prev.paused, prev.target ?? null, prev.levels || {}])
    !== JSON.stringify([[...next.days].sort(), !!next.paused, next.target ?? null, next.levels || {}])
  const hist = [...(prev.history || [])]
  // se o item foi criado hoje, não há passado a preservar
  const createdToday = prev.created_at ? dayOfIso(prev.created_at) >= today : false
  if (changed && !createdToday && !hist.some((h) => h.until === today)) {
    hist.push({ until: today, days: [...prev.days], paused: !!prev.paused, target: prev.target ?? null, levels: prev.levels || {} })
  }
  return { ...next, history: hist.slice(-60) }
}

// ---------- sequência ("nunca falhar duas vezes") ----------
/** Dias bons seguidos até `today` (descanso e dia sem nada planejado não contam nem quebram).
 *  `missedTwice` = os dois últimos dias passados foram ruins: é a hora de a boneca chamar para voltar. */
export function streakOf(days: { day: string; score: DayScore }[], today: string) {
  let run = 0, best = 0
  const sorted = [...days].sort((a, b) => (a.day < b.day ? -1 : 1))
  for (const d of sorted) {
    if (d.score.rest || d.score.planned === 0) continue
    if (d.score.good) { run++; best = Math.max(best, run) }
    else if (d.day !== today) run = 0
  }
  const past = sorted.filter((d) => d.day < today && !d.score.rest && d.score.planned > 0)
  const last2 = past.slice(-2)
  const missedTwice = last2.length === 2 && last2.every((d) => !d.score.good)
  return { current: run, best, missedTwice }
}
