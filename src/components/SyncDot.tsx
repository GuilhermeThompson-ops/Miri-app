import { useSyncExternalStore } from 'react'
import { syncNow, syncStore } from '../lib/sync'

const LABEL = { synced: 'Synced', syncing: 'Syncing…', offline: 'Offline', error: 'Not synced' } as const
export function SyncDot() {
  const s = useSyncExternalStore(syncStore.subscribe, syncStore.get)
  return (
    <button className={`sync sync-${s}`} onClick={() => syncNow()} aria-label={LABEL[s]}>
      <i /> <span>{LABEL[s]}</span>
    </button>
  )
}
