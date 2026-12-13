import { describe, expect, it } from 'vitest'
import { elapsedMs, fmtClock, remainingMs, type FocusState } from './focus'

const s = (o: Partial<FocusState>): FocusState => ({ label: 'x', emoji: '⏱️', durationMin: 25, startedAt: 0, pausedAt: null, pausedMs: 0, ...o })

describe('focus timer', () => {
  it('conta pelo relógio, então segue certo com a tela bloqueada', () => {
    expect(elapsedMs(s({}), 10 * 60000)).toBe(10 * 60000)
    expect(remainingMs(s({}), 10 * 60000)).toBe(15 * 60000)
  })
  it('desconta pausas e congela enquanto pausado', () => {
    expect(elapsedMs(s({ pausedMs: 2 * 60000 }), 10 * 60000)).toBe(8 * 60000)
    expect(elapsedMs(s({ pausedAt: 5 * 60000 }), 50 * 60000)).toBe(5 * 60000)
  })
  it('nunca fica negativo e formata m:ss', () => {
    expect(remainingMs(s({ durationMin: 5 }), 99 * 60000)).toBe(0)
    expect(fmtClock(65_000)).toBe('1:05')
  })
})
