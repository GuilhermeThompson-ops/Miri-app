// Pequeno barramento de navegação: qualquer tela pode abrir a folha "You" ou trocar de aba.
import { useSyncExternalStore } from 'react'

export type Tab = 'today' | 'study' | 'progress' | 'plan'

type UiState = { tab: Tab; you: boolean }
let state: UiState = { tab: 'today', you: false }
const subs = new Set<() => void>()
const set = (patch: Partial<UiState>) => { state = { ...state, ...patch }; subs.forEach((f) => f()) }

export const uiStore = {
  get: () => state,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
}
export const useUi = () => useSyncExternalStore(uiStore.subscribe, uiStore.get)
export const goTab = (tab: Tab) => { if (tab !== state.tab) { set({ tab }); window.scrollTo({ top: 0 }) } }
export const openYou = () => set({ you: true })
export const closeYou = () => set({ you: false })
