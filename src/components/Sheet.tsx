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
  if (!visible) return null
  return (
    <div className={`sheet-root ${open ? 'in' : 'out'}`}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" style={{ transform: drag ? `translateY(${drag}px)` : undefined, transition: drag ? 'none' : undefined }}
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
