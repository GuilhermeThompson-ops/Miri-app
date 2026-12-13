import { describe, expect, it } from 'vitest'
import { isQuiet, NOTIFY_DEFAULTS, readPrefs } from './notify'

describe('notify prefs', () => {
  it('fills defaults and rejects bad values', () => {
    expect(readPrefs(null)).toEqual(NOTIFY_DEFAULTS)
    expect(readPrefs({ quietFrom: '25:00', tone: 'loud', followUp: false }).quietFrom).toBe('21:30')
    expect(readPrefs({ tone: 'sweet', followUp: false })).toMatchObject({ tone: 'sweet', followUp: false })
  })
  it('quiet hours across midnight', () => {
    const p = NOTIFY_DEFAULTS
    expect(isQuiet(p, 22 * 60)).toBe(true)
    expect(isQuiet(p, 3 * 60)).toBe(true)
    expect(isQuiet(p, 5 * 60 + 30)).toBe(false)
    expect(isQuiet(p, 12 * 60)).toBe(false)
  })
  it('quiet hours same day and off', () => {
    expect(isQuiet({ ...NOTIFY_DEFAULTS, quietFrom: '13:00', quietTo: '14:00' }, 13 * 60 + 30)).toBe(true)
    expect(isQuiet({ ...NOTIFY_DEFAULTS, quietFrom: '13:00', quietTo: '13:00' }, 13 * 60)).toBe(false)
  })
})
