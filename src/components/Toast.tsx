import { useSyncExternalStore } from 'react'

type T = { id: number; text: string; action?: { label: string; run: () => void } }
let toasts: T[] = []
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
export function toast(text: string, action?: T['action']) {
  const t = { id: Date.now() + Math.random(), text, action }
  toasts = [t]
  emit()
  setTimeout(() => { toasts = toasts.filter((x) => x.id !== t.id); emit() }, 3200)
}
export function Toasts() {
  const list = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => toasts)
  return (
    <div className="toasts" aria-live="polite">
      {list.map((t) => (
        <div className="toast" key={t.id}>
          <span>{t.text}</span>
          {t.action && <button onClick={() => { t.action!.run(); toasts = []; emit() }}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  )
}
