import { db, getMeta, setMeta, SYNC_TABLES, type SyncTable } from './db'
import { supabase } from './supabase'
import { TABLE_PREFIX } from './config'

export type SyncState = 'synced' | 'syncing' | 'offline' | 'error'
let state: SyncState = navigator.onLine ? 'synced' : 'offline'
let lastSync: string | null = null
const subs = new Set<() => void>()
const set = (s: SyncState) => { state = s; subs.forEach((f) => f()) }
export const syncStore = {
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  get: () => state,
  lastSync: () => lastSync,
}

const LOCAL_ONLY = new Set<string>([])
function toRemote(row: Record<string, unknown>) {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row)) if (!LOCAL_ONLY.has(k)) out[k] = v
  return out
}

async function push() {
  const pending = await db.outbox.toArray()
  if (!pending.length) return
  const byTable = new Map<SyncTable, Set<string>>()
  for (const p of pending) {
    if (!byTable.has(p.table)) byTable.set(p.table, new Set())
    byTable.get(p.table)!.add(p.id)
  }
  for (const [table, ids] of byTable) {
    const rows = (await db.table(table).bulkGet([...ids])).filter(Boolean).map(toRemote)
    if (rows.length) {
      const { error } = await supabase.from(TABLE_PREFIX + table).upsert(rows, { onConflict: 'id' })
      if (error) throw error
    }
  }
  const maxSeq = Math.max(...pending.map((p) => p.seq!))
  await db.outbox.where('seq').belowOrEqual(maxSeq).delete()
}

async function pull() {
  for (const table of SYNC_TABLES) {
    const since = await getMeta<string>('pull:' + table, '1970-01-01T00:00:00Z')
    let newest = since
    let from = 0
    for (;;) {
      const { data, error } = await supabase.from(TABLE_PREFIX + table).select('*')
        .gt('updated_at', since).order('updated_at').range(from, from + 999)
      if (error) throw error
      if (!data?.length) break
      await db.transaction('rw', db.table(table), async () => {
        for (const r of data) {
          const { user_id: _u, ...row } = r as Record<string, unknown> & { id: string; updated_at: string }
          const local = await db.table(table).get(row.id)
          if (!local || new Date(row.updated_at) >= new Date(local.updated_at)) await db.table(table).put(row)
          if (row.updated_at > newest) newest = row.updated_at
        }
      })
      if (data.length < 1000) break
      from += 1000
    }
    await setMeta('pull:' + table, newest)
  }
}

let running: Promise<void> | null = null
export function syncNow(): Promise<void> {
  if (running) return running
  if (!navigator.onLine) { set('offline'); return Promise.resolve() }
  running = (async () => {
    const { data } = await supabase.auth.getSession()
    if (!data.session) return
    set('syncing')
    try {
      await push()
      await pull()
      lastSync = new Date().toISOString()
      await setMeta('lastSync', lastSync)
      set('synced')
    } catch (e) {
      console.warn('sync failed', e)
      set(navigator.onLine ? 'error' : 'offline')
    }
  })().finally(() => { running = null })
  return running
}

let timer: number | undefined
export function scheduleSync(delay = 800) {
  clearTimeout(timer)
  timer = window.setTimeout(() => { syncNow() }, delay)
}

export function startSyncLoop() {
  getMeta<string | null>('lastSync', null).then((v) => { lastSync = v })
  window.addEventListener('online', () => syncNow())
  window.addEventListener('offline', () => set('offline'))
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow() })
  window.setInterval(() => { if (document.visibilityState === 'visible') syncNow() }, 60_000)
}

export async function pendingCount() { return db.outbox.count() }
