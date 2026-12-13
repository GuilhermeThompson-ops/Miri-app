import Dexie, { type Table } from 'dexie'
import type { Adjustment, Level, LevelMap, ScheduleVersion } from './calc'

export interface Base { id: string; updated_at: string; created_at?: string; deleted_at?: string | null }
export interface Habit extends Base {
  name: string; emoji?: string | null; days: number[]; time?: string | null
  kind: 'check' | 'count'; target?: number | null; unit?: string | null
  paused: boolean; reminder: boolean; sort: number; private?: boolean
  levels?: LevelMap; history?: ScheduleVersion[]
}
export interface Block extends Base {
  name: string; emoji?: string | null; days: number[]; start_time: string; end_time?: string | null
  category?: string | null; habit_id?: string | null; reminder: boolean; sort: number; private?: boolean
  paused?: boolean; levels?: LevelMap; history?: ScheduleVersion[]
}
export interface Appointment extends Base {
  title: string; emoji?: string | null; day: string; start_time?: string | null; end_time?: string | null
  notes?: string | null; reminder: boolean; private?: boolean
  /** minutos de antecedência do aviso (padrão 60) e aviso na véspera às 19:00 */
  lead_min?: number; eve?: boolean
}
export interface Checkin extends Base { item_type: 'block' | 'habit' | 'appointment'; item_id: string; day: string; value: number }
export interface Setting extends Base { data: Record<string, unknown> }
export interface StudyType extends Base { name: string; emoji?: string | null; sort: number; grp?: string | null }
export interface StudyPlan extends Base { weekday: number; type_id: string; minutes: number }
export interface StudySession extends Base { type_id?: string | null; day: string; minutes: number; started_at?: string | null; note?: string | null }
export interface RewardType extends Base { name: string; emoji?: string | null; sort: number }
export interface Reward extends Base { type_id?: string | null; name: string; emoji?: string | null; habit_id?: string | null; goal: number; period: 'week' | 'month'; active: boolean }
export interface RewardUnlock extends Base { reward_id: string; period_key: string; state: 'unlocked' | 'redeemed'; unlocked_at?: string | null; redeemed_at?: string | null }
/** Estado do dia: nível, descanso e ajustes. id = '<user_id>:<YYYY-MM-DD>' */
export interface DayRow extends Base { day: string; level: Level; rest: boolean; adjustments: Record<string, Adjustment>; priorities?: string[] }
export interface Book extends Base { title: string; started_on?: string | null; finished_on?: string | null }
export type GoalMetric = 'steps' | 'study_hours' | 'study_days' | 'gym_days' | 'read_days' | 'good_days' | 'books'
export interface GoalStep { id: string; title: string; done: boolean }
export interface Goal extends Base { title: string; emoji?: string | null; period: 'week' | 'month' | 'year'; period_key: string; metric: GoalMetric; target?: number | null; steps: GoalStep[] }
export interface Outbox { seq?: number; table: SyncTable; id: string }
export interface Meta { key: string; value: unknown }

export const SYNC_TABLES = ['habits', 'routine_blocks', 'appointments', 'checkins', 'settings', 'study_session_types', 'study_plan', 'study_sessions', 'reward_types', 'rewards', 'reward_unlocks', 'days', 'books', 'goals'] as const
export type SyncTable = typeof SYNC_TABLES[number]

class MiriDB extends Dexie {
  habits!: Table<Habit, string>
  routine_blocks!: Table<Block, string>
  appointments!: Table<Appointment, string>
  checkins!: Table<Checkin, string>
  settings!: Table<Setting, string>
  study_session_types!: Table<StudyType, string>
  study_plan!: Table<StudyPlan, string>
  study_sessions!: Table<StudySession, string>
  reward_types!: Table<RewardType, string>
  rewards!: Table<Reward, string>
  reward_unlocks!: Table<RewardUnlock, string>
  days!: Table<DayRow, string>
  books!: Table<Book, string>
  goals!: Table<Goal, string>
  outbox!: Table<Outbox, number>
  meta!: Table<Meta, string>
  constructor() {
    super('miri')
    this.version(1).stores({
      habits: 'id, updated_at',
      routine_blocks: 'id, updated_at',
      appointments: 'id, day, updated_at',
      checkins: 'id, day, item_id, updated_at',
      settings: 'id, updated_at',
      outbox: '++seq, table, id',
      meta: 'key',
    })
    this.version(2).stores({
      study_session_types: 'id, updated_at',
      study_plan: 'id, weekday, updated_at',
      study_sessions: 'id, day, updated_at',
      reward_types: 'id, updated_at',
      rewards: 'id, updated_at',
      reward_unlocks: 'id, reward_id, updated_at',
    })
    this.version(3).stores({ days: 'id, day, updated_at' })
    this.version(4).stores({ books: 'id, updated_at', goals: 'id, period_key, updated_at' })
  }
}

export const db = new MiriDB()

export const uid = () => crypto.randomUUID()
const nowIso = () => new Date().toISOString()

type RowOf<T extends SyncTable> =
  T extends 'habits' ? Habit : T extends 'routine_blocks' ? Block : T extends 'appointments' ? Appointment :
  T extends 'checkins' ? Checkin : T extends 'study_session_types' ? StudyType : T extends 'study_plan' ? StudyPlan :
  T extends 'study_sessions' ? StudySession : T extends 'reward_types' ? RewardType : T extends 'rewards' ? Reward :
  T extends 'reward_unlocks' ? RewardUnlock : T extends 'days' ? DayRow : T extends 'books' ? Book : T extends 'goals' ? Goal : Setting

/** grava local, marca updated_at e põe na fila de sincronização */
export async function save<T extends SyncTable>(table: T, row: Omit<RowOf<T>, 'updated_at'> & { updated_at?: string }) {
  const full = { ...row, updated_at: nowIso() } as RowOf<T>
  if (!full.created_at) full.created_at = full.updated_at
  await db.transaction('rw', db.table(table), db.outbox, async () => {
    await db.table(table).put(full)
    await db.outbox.add({ table, id: full.id })
  })
  notifyChange()
  return full
}

export async function remove(table: SyncTable, id: string) {
  const row = await db.table(table).get(id)
  if (!row) return
  await save(table, { ...row, deleted_at: nowIso() })
}

const listeners = new Set<() => void>()
export function onLocalChange(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } }
function notifyChange() { listeners.forEach((f) => f()) }

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const m = await db.meta.get(key)
  return (m?.value as T) ?? fallback
}
export async function setMeta(key: string, value: unknown) { await db.meta.put({ key, value }) }

export async function wipeLocal() {
  await Promise.all(db.tables.map((t) => t.clear()))
}
