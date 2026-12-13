// Preferências de lembretes: mesma regra no app e no miri-push.
export type Tone = 'sweet' | 'bossy'
export interface NotifyPrefs {
  /** começo e fim do silêncio, 'HH:MM' no horário de Londres */
  quietFrom: string; quietTo: string
  /** segundo aviso quando a tarefa passou e não foi marcada */
  followUp: boolean
  tone: Tone
  /** domingo 19:00: resumo da semana */
  weekly: boolean
}
export const NOTIFY_DEFAULTS: NotifyPrefs = { quietFrom: '21:30', quietTo: '05:30', followUp: true, tone: 'bossy', weekly: true }
export const notifyPrefsId = (userId: string) => `notify-prefs-${userId}`

const isHm = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
export function readPrefs(data: unknown): NotifyPrefs {
  const d = (data && typeof data === 'object' ? data : {}) as Partial<NotifyPrefs>
  return {
    quietFrom: isHm(d.quietFrom) ? d.quietFrom : NOTIFY_DEFAULTS.quietFrom,
    quietTo: isHm(d.quietTo) ? d.quietTo : NOTIFY_DEFAULTS.quietTo,
    followUp: typeof d.followUp === 'boolean' ? d.followUp : NOTIFY_DEFAULTS.followUp,
    tone: d.tone === 'sweet' || d.tone === 'bossy' ? d.tone : NOTIFY_DEFAULTS.tone,
    weekly: typeof d.weekly === 'boolean' ? d.weekly : NOTIFY_DEFAULTS.weekly,
  }
}
const hm = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
/** minuto do dia dentro do silêncio? Aceita intervalo que cruza a meia-noite. */
export function isQuiet(p: NotifyPrefs, min: number) {
  const a = hm(p.quietFrom), b = hm(p.quietTo)
  if (a === b) return false
  return a < b ? min >= a && min < b : min >= a || min < b
}
