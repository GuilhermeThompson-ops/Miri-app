import { describe, expect, it } from 'vitest'
import { goalProgress, groupTypes, periodKeyOf, periodRange } from './hub'
import type { Goal, StudyType } from './db'
import type { Summary } from './reports'

const g = (o: Partial<Goal>): Goal => ({ id: 'g', title: 't', period: 'week', period_key: '2026-12-07', metric: 'steps', steps: [], updated_at: '', ...o })
const s = { studyMin: 270, studyDays: 4, gymDays: 3, readDays: 5, goodDays: 2 } as Summary

describe('metas', () => {
  it('etapas próprias contam as marcadas', () => {
    expect(goalProgress(g({ steps: [{ id: '1', title: 'a', done: true }, { id: '2', title: 'b', done: false }] }), null, 0)).toEqual({ value: 1, target: 2, ratio: 0.5 })
  })
  it('metas ligadas andam com os registros', () => {
    expect(goalProgress(g({ metric: 'study_hours', target: 6 }), s, 0)).toMatchObject({ value: 4.5, ratio: 0.75 })
    expect(goalProgress(g({ metric: 'gym_days', target: 3 }), s, 0).ratio).toBe(1)
    expect(goalProgress(g({ metric: 'books', target: 2 }), null, 1).ratio).toBe(0.5)
  })
  it('períodos', () => {
    expect(periodKeyOf('week', '2026-12-13')).toBe('2026-12-07')
    expect(periodRange('month', '2026-02')).toEqual(['2026-02-01', '2026-02-28'])
    expect(periodRange('year', '2026')).toEqual(['2026-01-01', '2026-12-31'])
  })
})

describe('study hub', () => {
  it('agrupa por grupo e deixa sem grupo no fim', () => {
    const t = (id: string, grp: string | null, sort: number) => ({ id, name: id, sort, grp, updated_at: '' }) as StudyType
    const out = groupTypes([t('mairo', null, 0), t('shadow', 'General English', 1), t('read', 'Functional Skills English', 10)])
    expect(out.map(([k]) => k)).toEqual(['General English', 'Functional Skills English', 'Other'])
  })
})
