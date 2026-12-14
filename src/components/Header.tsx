import { useSyncExternalStore, type ReactNode } from 'react'
import { syncStore } from '../lib/sync'
import { openYou } from '../lib/ui'
import { haptic } from '../lib/haptics'
import { Tick } from './Tick'

let initial = 'M'
export const setInitial = (name: string) => { if (name.trim()) initial = name.trim()[0].toUpperCase() }

/** Círculo com a inicial dela: abre a folha You. O pontinho mostra a sincronização. */
export function Avatar() {
  const s = useSyncExternalStore(syncStore.subscribe, syncStore.get)
  const label = s === 'synced' ? 'Everything saved' : s === 'syncing' ? 'Saving…' : s === 'offline' ? 'Offline, saved on this phone' : 'Not synced yet'
  return (
    <button className={`avatar sync-${s}`} onClick={() => { haptic(); openYou() }} aria-label={`You and settings. ${label}`}>
      <span aria-hidden>{initial}</span><i aria-hidden /><Tick />
    </button>
  )
}

export function Header({ eyebrow, title, right }: { eyebrow: ReactNode; title: ReactNode; right?: ReactNode }) {
  return (
    <header className="top hdr">
      <div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1></div>
      <div className="hdr-right">{right}<Avatar /></div>
    </header>
  )
}
