import { describe, expect, it } from 'vitest'
import { plannedFor, scheduleOn, scoreDay, streakOf, withHistory, type SchedItem } from './calc'

// 2026-12-14 é segunda (1); 2026-12-20 é domingo (0)
const base = (o: Partial<SchedItem> = {}): SchedItem => ({ id: 'a', days: [1, 2, 3, 4, 5], created_at: '2026-12-01T10:00:00Z', ...o })

describe('scheduleOn', () => {
  it('ignora dias antes de o item existir e depois de apagado', () => {
    const it0 = base({ deleted_at: '2026-12-16T10:00:00Z' })
    expect(scheduleOn(it0, '2026-11-30')).toBeNull()
    expect(scheduleOn(it0, '2026-12-15')).not.toBeNull()
    expect(scheduleOn(it0, '2026-12-16')).toBeNull()
  })
  it('usa a versão antiga para dias anteriores à mudança', () => {
    const it0 = base({ days: [6], history: [{ until: '2026-12-16', days: [1, 2] }] })
    expect(scheduleOn(it0, '2026-12-15')!.days).toEqual([1, 2])
    expect(scheduleOn(it0, '2026-12-16')!.days).toEqual([6])
  })
})

describe('withHistory', () => {
  it('guarda a agenda anterior só quando algo da agenda muda', () => {
    const prev = base()
    expect(withHistory(prev, { ...prev, name: 'x' } as SchedItem, '2026-12-14').history).toEqual([])
    const next = withHistory(prev, { ...prev, days: [6] }, '2026-12-14')
    expect(next.history).toEqual([{ until: '2026-12-14', days: [1, 2, 3, 4, 5], paused: false, target: null, levels: {} }])
    // segunda edição no mesmo dia não cria outra versão
    expect(withHistory(next, { ...next, days: [0] }, '2026-12-14').history).toHaveLength(1)
  })
  it('pausar não apaga o passado', () => {
    const prev = base()
    const paused = withHistory(prev, { ...prev, paused: true }, '2026-12-16')
    expect(plannedFor([paused], '2026-12-15')).toHaveLength(1)
    expect(plannedFor([paused], '2026-12-16')).toHaveLength(0)
  })
  it('item criado hoje não ganha histórico', () => {
    const prev = base({ created_at: '2026-12-14T09:00:00Z' })
    expect(withHistory(prev, { ...prev, days: [6] }, '2026-12-14').history).toEqual([])
  })
})

describe('níveis e ajustes', () => {
  const items = [
    base({ id: 'study', target: null, levels: { light: { minutes: 20 }, minimum: { minutes: 5 } } }),
    base({ id: 'read', target: 10, levels: { light: { target: 5 } } }),
    base({ id: 'gym' }),
  ]
  it('Full tem tudo; Light e Minimum só o que foi marcado', () => {
    expect(plannedFor(items, '2026-12-14').map((p) => p.id)).toEqual(['study', 'read', 'gym'])
    expect(plannedFor(items, '2026-12-14', { level: 'light' }).map((p) => [p.id, p.target, p.minutes]))
      .toEqual([['study', null, 20], ['read', 5, null]])
    expect(plannedFor(items, '2026-12-14', { level: 'minimum' }).map((p) => p.id)).toEqual(['study'])
  })
  it('descanso esvazia o dia e não é falha', () => {
    const s = scoreDay(items, '2026-12-14', { rest: true }, () => false)
    expect(s).toMatchObject({ rest: true, good: true, planned: 0 })
  })
  it('levar para outro dia tira do dia; encurtar muda minutos', () => {
    const p = plannedFor(items, '2026-12-14', { adjustments: { gym: { to_day: '2026-12-15' }, study: { minutes: 30 } } })
    expect(p.map((x) => x.id)).toEqual(['study', 'read'])
    expect(p[0].minutes).toBe(30)
  })
})

describe('scoreDay', () => {
  const items = [base({ id: 'a', levels: { minimum: {} } }), base({ id: 'b' }), base({ id: 'c' }), base({ id: 'd' }), base({ id: 'e' })]
  it('dia bom a partir de 80%', () => {
    const done = new Set(['a', 'b', 'c', 'd'])
    expect(scoreDay(items, '2026-12-14', null, (id) => done.has(id))).toMatchObject({ pct: 0.8, good: true })
    const done3 = new Set(['b', 'c', 'd'])
    expect(scoreDay(items, '2026-12-14', null, (id) => done3.has(id)).good).toBe(false)
  })
  it('Minimum cumprido é dia bom mesmo abaixo de 80%', () => {
    expect(scoreDay(items, '2026-12-14', null, (id) => id === 'a')).toMatchObject({ minimumDone: true, good: true })
  })
  it('pulada conta como não feita', () => {
    const s = scoreDay(items, '2026-12-14', { adjustments: { e: { skip: true } } }, (id) => id !== 'b')
    expect(s).toMatchObject({ planned: 5, done: 3 })
  })
  it('fim de semana sem nada planejado não é dia bom nem ruim', () => {
    expect(scoreDay(items, '2026-12-20', null, () => true)).toMatchObject({ planned: 0, good: false })
  })
})

describe('streakOf', () => {
  const sc = (good: boolean, rest = false) => ({ planned: rest ? 0 : 1, done: good ? 1 : 0, pct: good ? 1 : 0, minimumDone: good, good: rest || good, rest })
  it('descanso não quebra a sequência e avisa dois dias ruins seguidos', () => {
    const r = streakOf([
      { day: '2026-12-10', score: sc(true) }, { day: '2026-12-11', score: sc(true, true) },
      { day: '2026-12-12', score: sc(true) }, { day: '2026-12-13', score: sc(false) },
    ], '2026-12-13')
    expect(r.current).toBe(2)
    expect(r.missedTwice).toBe(false)
    const r2 = streakOf([{ day: '2026-12-11', score: sc(false) }, { day: '2026-12-12', score: sc(false) }], '2026-12-13')
    expect(r2.missedTwice).toBe(true)
  })
})
