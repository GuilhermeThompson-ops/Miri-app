import { describe, expect, it } from 'vitest'
import { badgesFrom, buildDays, summarize, type Raw } from './reports'
import type { Block, Checkin, DayRow, Habit, StudySession } from './db'

const ts = '2026-11-01T10:00:00Z'
const habit = (o: Partial<Habit>): Habit => ({ id: 'h', name: 'Read every day', emoji: '📖', days: [0, 1, 2, 3, 4, 5, 6], kind: 'check', paused: false, reminder: true, sort: 0, created_at: ts, updated_at: ts, ...o })
const block = (o: Partial<Block>): Block => ({ id: 'b', name: 'Gym', days: [0, 1, 2, 3, 4, 5, 6], start_time: '18:00', category: 'gym', reminder: true, sort: 0, created_at: ts, updated_at: ts, ...o })
const ck = (item_id: string, day: string, value = 1): Checkin => ({ id: `${item_id}@${day}`, item_type: 'habit', item_id, day, value, updated_at: ts })
const raw = (o: Partial<Raw>): Raw => ({ habits: [], blocks: [], checkins: [], days: [], sessions: [], ...o })

describe('relatórios', () => {
  const r = raw({
    habits: [habit({ id: 'read' })],
    blocks: [block({ id: 'gym' })],
    checkins: [ck('read', '2026-12-07'), ck('gym', '2026-12-07'), ck('read', '2026-12-08'), ck('gym', '2026-12-10'), ck('read', '2026-12-10')],
    days: [{ id: 'x', day: '2026-12-09', level: 'full', rest: true, adjustments: {}, updated_at: ts } as DayRow],
    sessions: [{ id: 's', day: '2026-12-08', minutes: 50, updated_at: ts } as StudySession],
  })
  const days = buildDays(r, '2026-12-07', '2026-12-10', '2026-12-10')
  it('descanso fica fora da consistência; dia bom a partir de 80%', () => {
    const s = summarize(days, '2026-12-07', '2026-12-10')
    expect(s.restDays).toBe(1)
    expect(s.counted).toBe(3)
    expect(s.goodDays).toBe(2) // 7 e 10 com 100%; 8 com 50%
    expect(s.gymDays).toBe(2)
    expect(s.readDays).toBe(3)
    expect(s.studyMin).toBe(50)
    expect(s.studyDays).toBe(1)
  })
  it('Comeback Girl: dia bom logo depois de um ruim', () => {
    const b = badgesFrom(days, '2026-12-10')
    expect(b.find((x) => x.id === 'comeback-1')!.got).toBe(true)
    expect(b.find((x) => x.id === 'study-1')!.got).toBe(false)
  })
})
