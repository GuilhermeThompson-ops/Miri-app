import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Folha que sobe de baixo, como no iOS. Arraste para baixo ou toque fora para fechar. */
export function Sheet({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; actions?: ReactNode }) {
  const [drag, setDrag] = useState(0)
  const start = useRef<number | null>(null)
  const [visible, setVisible] = useState(open)
  useEffect(() => {
    if (open) setVisible(true)
    else { const t = setTimeout(() => setVisible(false), 320); return () => clearTimeout(t) }
  }, [open])
  // Teclado do iPhone: a folha sobe junto e o campo em foco fica à vista (M2)
  const [kb, setKb] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!open || !vv) return
    const fit = () => setKb(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)))
    const focus = (e: FocusEvent) => {
      const el = e.target as HTMLElement
      if (el.matches('input:not([type=checkbox]):not([type=radio]), textarea, select')) setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 280)
    }
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); document.addEventListener('focusin', focus)
    fit()
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); document.removeEventListener('focusin', focus); setKb(0) }
  }, [open])
  if (!visible) return null
  return (
    <div className={`sheet-root ${open ? 'in' : 'out'}`}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className={`sheet${kb > 80 ? ' kb' : ''}`} style={{ transform: drag ? `translateY(${drag}px)` : undefined, transition: drag ? 'none' : undefined, ['--kb' as string]: `${kb}px` }}
        role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-grab"
          onTouchStart={(e) => { start.current = e.touches[0].clientY }}
          onTouchMove={(e) => { if (start.current != null) setDrag(Math.max(0, e.touches[0].clientY - start.current)) }}
          onTouchEnd={() => { if (drag > 90) onClose(); setDrag(0); start.current = null }}>
          <span />
          {title && <h2>{title}</h2>}
        </div>
        <div className="sheet-body">{children}</div>
        {actions && <div className="sheet-actions">{actions}</div>}
      </div>
    </div>
  )
}
