import { markNativeTick } from '../lib/haptics'

// Switch nativo invisível que cobre o botão. O toque cai nele, o iOS dá o tique,
// e o evento sobe normalmente para o botão de baixo. Não usar appearance:none.
const attrs = { switch: '' } as Record<string, string>
export function Tick() {
  return <input type="checkbox" className="tick" aria-hidden="true" tabIndex={-1} {...attrs} onPointerDown={markNativeTick} />
}
