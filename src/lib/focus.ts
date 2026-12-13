// Cronômetro Focus. Guarda só horários (não conta segundos), então segue certo com a tela bloqueada
// ou o app fechado: ao voltar, o tempo é recalculado a partir de startedAt e das pausas.
import { useSyncExternalStore } from 'react'

export interface FocusState {
  label: string
  emoji: string
  durationMin: number
  startedAt: number
  /** momento em que pausou (null = rodando) */
  pausedAt: number | null
  /** total já pausado, em ms */
  pausedMs: number
  itemId?: string | null
  itemType?: 'block' | 'habit' | 'appointment' | null
  habitId?: string | null
  /** tipo de estudo: ao terminar, os minutos entram no estudo da semana */
  studyTypeId?: string | null
}

const KEY = 'miri-focus'
const subs = new Set<() => void>()
let cache: FocusState | null = read()

function read(): FocusState | null {
  try { return typeof localStorage === 'undefined' ? null : JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null }
}
function write(s: FocusState | null) {
  cache = s
  if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY)
  subs.forEach((f) => f())
}

export const focusStore = {
  get: () => cache,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
}
export const useFocus = () => useSyncExternalStore(focusStore.subscribe, focusStore.get)

/** pedido de abrir a tela de escolha do Focus (de qualquer aba) */
export interface FocusRequest { label?: string; emoji?: string; minutes?: number; itemId?: string; itemType?: FocusState['itemType']; habitId?: string | null; studyTypeId?: string | null; category?: string | null }
const reqSubs = new Set<(r: FocusRequest) => void>()
export function requestFocus(r: FocusRequest = {}) { reqSubs.forEach((f) => f(r)) }
export function onFocusRequest(f: (r: FocusRequest) => void) { reqSubs.add(f); return () => { reqSubs.delete(f) } }

export function startFocus(s: Omit<FocusState, 'startedAt' | 'pausedAt' | 'pausedMs'>) {
  write({ ...s, startedAt: Date.now(), pausedAt: null, pausedMs: 0 })
}
export function pauseFocus() { const s = cache; if (s && !s.pausedAt) write({ ...s, pausedAt: Date.now() }) }
export function resumeFocus() { const s = cache; if (s?.pausedAt) write({ ...s, pausedMs: s.pausedMs + (Date.now() - s.pausedAt), pausedAt: null }) }
export function clearFocus() { write(null) }

/** ms já focados (sem as pausas) */
export function elapsedMs(s: FocusState, now = Date.now()) {
  const end = s.pausedAt ?? now
  return Math.max(0, end - s.startedAt - s.pausedMs)
}
export function remainingMs(s: FocusState, now = Date.now()) {
  return Math.max(0, s.durationMin * 60000 - elapsedMs(s, now))
}
export const fmtClock = (ms: number) => {
  const t = Math.ceil(ms / 1000); const m = Math.floor(t / 60); const sec = t % 60
  return `${m}:${String(sec).padStart(2, '0')}`
}
