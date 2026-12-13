// Tema: automático (segue o iPhone), claro ou escuro. Guardado neste aparelho.
export type Theme = 'auto' | 'light' | 'dark'
const KEY = 'miri-theme'
const mq = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null

export const getTheme = (): Theme => (localStorage.getItem(KEY) as Theme) || 'auto'

export function applyTheme(t: Theme = getTheme()) {
  const dark = t === 'dark' || (t === 'auto' && !!mq?.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  // no iOS 26 a cor das barras vem do fundo da página; o meta fica de reserva
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1E1219' : '#FFF0F6')
}

export function setTheme(t: Theme) { localStorage.setItem(KEY, t); applyTheme(t) }

mq?.addEventListener('change', () => { if (getTheme() === 'auto') applyTheme('auto') })
