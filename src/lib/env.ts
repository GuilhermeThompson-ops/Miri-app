export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
export const isIPad = () => /iPad/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
export const iosVersion = () => {
  const m = navigator.userAgent.match(/OS (\d+)[._](\d+)/) || navigator.userAgent.match(/Version\/(\d+)\.(\d+)/)
  return m ? `${m[1]}.${m[2]}` : 'unknown'
}
