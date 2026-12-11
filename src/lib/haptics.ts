// Vibração leve no iPhone. O Safari não tem navigator.vibrate, mas desde o iOS 18
// tocar num <input type="checkbox" switch> gera o "tick" do sistema. Usamos um escondido.
let label: HTMLLabelElement | null = null
function ensure() {
  if (label) return label
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.setAttribute('switch', '')
  input.id = 'miri-haptic'
  input.style.cssText = 'position:fixed;opacity:0;pointer-events:none;width:1px;height:1px;left:-10px;top:-10px'
  label = document.createElement('label')
  label.htmlFor = 'miri-haptic'
  label.style.cssText = 'position:fixed;opacity:0;pointer-events:none;width:1px;height:1px;left:-10px;top:-10px'
  label.setAttribute('aria-hidden', 'true')
  document.body.append(input, label)
  return label
}
// No iOS 26.5+ o tique só sai com toque físico direto num switch real. Os botões
// principais levam um <Tick /> invisível por cima; quando ele foi tocado, o tique
// já saiu pelo sistema e aqui não fazemos nada (evita tique duplo nas versões antigas).
let nativeAt = 0
export function markNativeTick() { nativeAt = Date.now() }
export function haptic(times = 1) {
  if (Date.now() - nativeAt < 700) return
  try {
    if ('vibrate' in navigator) { navigator.vibrate(times > 1 ? [12, 60, 12] : 12); return }
    const l = ensure()
    l.click()
    if (times > 1) setTimeout(() => l.click(), 90)
  } catch { /* sem vibração, tudo bem */ }
}
