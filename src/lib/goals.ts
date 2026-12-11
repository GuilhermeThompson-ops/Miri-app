import { db, save, uid, type Habit, type Reward, type RewardUnlock, type StudySession } from './db'
import { addDays, dayKey, weekStart, weekdayOf } from './dates'
import { checkinId } from './logic'

const alive = <T extends { deleted_at?: string | null }>(r: T) => !r.deleted_at

// ---------- estudo ----------
const TIMER_KEY = 'miri-study-timer'
export type Timer = { typeId: string; startedAt: number } | null
export const getTimer = (): Timer => { try { return JSON.parse(localStorage.getItem(TIMER_KEY) || 'null') } catch { return null } }
export const startTimer = (typeId: string) => localStorage.setItem(TIMER_KEY, JSON.stringify({ typeId, startedAt: Date.now() }))
export const cancelTimer = () => localStorage.removeItem(TIMER_KEY)

export async function logStudy(typeId: string, minutes: number, day = dayKey(), startedAt?: string) {
  if (minutes <= 0) return
  await save('study_sessions', { id: uid(), type_id: typeId, day, minutes: Math.round(minutes), started_at: startedAt ?? null } as StudySession)
  // estudar conta como o hábito "Study every day"
  const habit = (await db.habits.toArray()).find((h) => alive(h) && /study/i.test(h.name))
  if (habit) {
    const id = checkinId(habit.id, day)
    const prev = await db.checkins.get(id)
    if (!prev || prev.deleted_at || !prev.value) await save('checkins', { id, item_type: 'habit', item_id: habit.id, day, value: 1, deleted_at: null })
  }
}

export async function stopTimer() {
  const t = getTimer(); if (!t) return 0
  const min = (Date.now() - t.startedAt) / 60000
  cancelTimer()
  if (min >= 1) await logStudy(t.typeId, min, dayKey(new Date(t.startedAt)), new Date(t.startedAt).toISOString())
  return Math.round(min)
}

export async function studySummary(today = dayKey()) {
  const ws = weekStart(today)
  const [types, plan, sessions, settings] = await Promise.all([
    db.study_session_types.toArray(), db.study_plan.toArray(),
    db.study_sessions.where('day').between(ws, addDays(ws, 6), true, true).toArray(), db.settings.toArray(),
  ])
  const liveTypes = types.filter(alive).sort((a, b) => a.sort - b.sort)
  const live = sessions.filter(alive)
  const goalH = Number((settings.find((s) => s.id.endsWith('seeded-extras'))?.data as { weeklyStudyGoalHours?: number } | undefined)?.weeklyStudyGoalHours ?? 8)
  const todayPlan = plan.filter(alive).filter((p) => p.weekday === weekdayOf(today))
  const byType = new Map<string, number>()
  for (const s of live) byType.set(s.type_id || '', (byType.get(s.type_id || '') || 0) + s.minutes)
  const weekMin = live.reduce((a, s) => a + s.minutes, 0)
  const todayMin = live.filter((s) => s.day === today).reduce((a, s) => a + s.minutes, 0)
  const todayByType = new Map<string, number>()
  for (const s of live.filter((s) => s.day === today)) todayByType.set(s.type_id || '', (todayByType.get(s.type_id || '') || 0) + s.minutes)
  return { types: liveTypes, plan: plan.filter(alive), todayPlan, byType, weekMin, todayMin, todayByType, goalH }
}

// ---------- recompensas ----------
export function periodKey(r: Reward, today = dayKey()) { return r.period === 'month' ? today.slice(0, 7) : weekStart(today) }
function periodDays(r: Reward, today: string) {
  if (r.period === 'month') { const s = today.slice(0, 8) + '01'; const out = []; for (let d = s; d.slice(0, 7) === s.slice(0, 7); d = addDays(d, 1)) out.push(d); return out }
  const s = weekStart(today); return Array.from({ length: 7 }, (_, i) => addDays(s, i))
}

export type RewardView = { r: Reward; habit?: Habit; done: number; possible: number; state: 'locked' | 'unlocked' | 'redeemed'; unlock?: RewardUnlock; typeName?: string }

export async function loadRewards(today = dayKey()): Promise<RewardView[]> {
  const [rewards, habits, unlocks, types] = await Promise.all([db.rewards.toArray(), db.habits.toArray(), db.reward_unlocks.toArray(), db.reward_types.toArray()])
  const out: RewardView[] = []
  for (const r of rewards.filter(alive).filter((x) => x.active)) {
    const habit = habits.find((h) => h.id === r.habit_id && alive(h))
    const days = periodDays(r, today)
    let done = 0
    if (habit) {
      const cks = await db.checkins.where('item_id').equals(habit.id).toArray()
      const set = new Set(cks.filter((c) => alive(c) && (habit.kind === 'count' ? c.value >= (habit.target || 1) : c.value > 0)).map((c) => c.day))
      done = days.filter((d) => set.has(d)).length
    }
    const possible = habit ? days.filter((d) => habit.days.includes(weekdayOf(d))).length : 0
    const key = periodKey(r, today)
    const unlock = unlocks.find((u) => alive(u) && u.reward_id === r.id && u.period_key === key)
    const state = unlock?.state === 'redeemed' ? 'redeemed' : (unlock || done >= r.goal) ? 'unlocked' : 'locked'
    out.push({ r, habit, done, possible, state, unlock, typeName: types.find((t) => t.id === r.type_id)?.name })
  }
  return out
}

/** Cria o registro de "liberada" quando a meta é batida. Devolve as recém-liberadas para a boneca comemorar. */
export async function checkUnlocks(today = dayKey()) {
  const list = await loadRewards(today)
  const fresh: RewardView[] = []
  for (const v of list) {
    if (v.state === 'unlocked' && !v.unlock) {
      await save('reward_unlocks', { id: `${v.r.id}@${periodKey(v.r, today)}`, reward_id: v.r.id, period_key: periodKey(v.r, today), state: 'unlocked', unlocked_at: new Date().toISOString() } as RewardUnlock)
      fresh.push(v)
    }
  }
  return fresh
}

export async function redeem(v: RewardView, today = dayKey()) {
  const id = v.unlock?.id || `${v.r.id}@${periodKey(v.r, today)}`
  await save('reward_unlocks', { ...(v.unlock || {}), id, reward_id: v.r.id, period_key: periodKey(v.r, today), state: 'redeemed', unlocked_at: v.unlock?.unlocked_at || new Date().toISOString(), redeemed_at: new Date().toISOString() } as RewardUnlock)
}
