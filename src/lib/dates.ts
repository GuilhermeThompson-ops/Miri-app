import { TZ } from './config'

const partsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

function parts(d: Date) {
  const o: Record<string, string> = {}
  for (const p of partsFmt.formatToParts(d)) o[p.type] = p.value
  return o
}

/** 'YYYY-MM-DD' no fuso de Londres */
export function dayKey(d = new Date()): string {
  const p = parts(d)
  return `${p.year}-${p.month}-${p.day}`
}

/** minutos desde a meia-noite em Londres */
export function nowMinutes(d = new Date()): number {
  const p = parts(d)
  return Number(p.hour) * 60 + Number(p.minute)
}

export function toMinutes(hhmm?: string | null): number | null {
  if (!hhmm) return null
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + (m || 0)
}

function utcFromKey(k: string) {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12))
}

/** 0 = Sunday ... 6 = Saturday */
export function weekdayOf(k: string): number {
  return utcFromKey(k).getUTCDay()
}

export function addDays(k: string, n: number): string {
  const d = utcFromKey(k)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function daysBetween(a: string, b: string): number {
  return Math.round((utcFromKey(b).getTime() - utcFromKey(a).getTime()) / 86400000)
}

/** segunda-feira da semana do dia */
export function weekStart(k: string): string {
  const wd = weekdayOf(k)
  return addDays(k, wd === 0 ? -6 : 1 - wd)
}

export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const WEEKDAYS_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function prettyDay(k: string): string {
  const d = utcFromKey(k)
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
}

export function shortDay(k: string): string {
  const d = utcFromKey(k)
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}

export function greeting(min = nowMinutes()): string {
  if (min < 12 * 60) return 'Good morning'
  if (min < 18 * 60) return 'Good afternoon'
  return 'Good evening'
}
