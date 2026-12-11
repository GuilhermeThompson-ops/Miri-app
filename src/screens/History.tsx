import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addDays, dayKey, MONTHS, shortDay, weekStart, weekdayOf, WEEKDAYS_LETTER } from '../lib/dates'
import { habitHistory, streaks } from '../lib/logic'
import { haptic } from '../lib/haptics'
import { Garden } from '../components/Garden'
import { RewardsView } from './Rewards'

type Range = 'garden' | 'rewards' | 'week' | 'month' | 'year'
const level = (r: number) => (r <= 0 ? 0 : r < 0.34 ? 1 : r < 0.67 ? 2 : r < 1 ? 3 : 4)

export function History() {
  const [range, setRange] = useState<Range>('garden')
  const today = dayKey()
  const ws = weekStart(today)
  const monthEnd = addDays(addDays(today.slice(0, 8) + '28', 4).slice(0, 8) + '01', -1)
  const from = range === 'week' ? ws : range === 'month' || range === 'garden' ? today.slice(0, 8) + '01' : addDays(today, -364)
  const to = range === 'week' ? addDays(ws, 6) : range === 'garden' ? monthEnd : today
  const data = useLiveQuery(async () => {
    const h = await habitHistory(from, to)
    const st = await Promise.all(h.habits.map(async (hb) => ({ h: hb, ...(await streaks(hb, today)) })))
    return { ...h, st }
  }, [from, to, today])

  const pastDays = data?.perDay.filter((d) => d.day <= today) || []
  const sched = pastDays.reduce((a, d) => a + d.scheduled, 0)
  const done = pastDays.reduce((a, d) => a + d.done, 0)
  const pct = sched ? Math.round((done / sched) * 100) : 0
  const gymDays = data ? data.days.filter((d) => d <= today && data.habits.some((h) => h.name.toLowerCase().includes('gym') && data.isDone(h, d))).length : 0

  return (
    <div className="history">
      <header className="top"><div><p className="eyebrow">Consistency is cute</p><h1>Progress</h1></div></header>
      <div className="seg">
        {(['garden', 'rewards', 'week', 'month', 'year'] as Range[]).map((r) => <button key={r} className={range === r ? 'on' : ''} onClick={() => { haptic(); setRange(r) }}>{r[0].toUpperCase() + r.slice(1)}</button>)}
      </div>

      {range === 'rewards' ? <RewardsView /> : <>
      <div className="stats">
        <div className="stat"><b>{pct}%</b><small>habits done</small></div>
        <div className="stat"><b>{gymDays}</b><small>gym days</small></div>
        <div className="stat"><b>{data ? Math.max(0, ...data.st.map((s) => s.current)) : 0}</b><small>best streak now</small></div>
      </div>

      {range === 'garden' && data && <Garden data={data} today={today} monthLabel={MONTHS[Number(today.slice(5, 7)) - 1]} />}

      {range === 'week' && data && (
        <div className="card">
          <div className="wk-grid" style={{ gridTemplateColumns: `minmax(0,1fr) repeat(7, 28px)` }}>
            <span />
            {data.days.map((d) => <small key={d} className={d === today ? 'today-col' : ''}>{WEEKDAYS_LETTER[weekdayOf(d)]}</small>)}
            {data.habits.map((h) => (
              <div className="contents" key={h.id}>
                <span className="wk-name">{h.emoji} {h.name}</span>
                {data.days.map((d) => {
                  const sch = h.days.includes(weekdayOf(d))
                  const ok = sch && data.isDone(h, d)
                  return <i key={d} className={`wk-cell ${!sch ? 'off' : ok ? 'ok' : d < today ? 'miss' : ''}`}>{ok ? '♥' : ''}</i>
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {range === 'month' && data && (
        <div className="card">
          <h3 className="card-title">{MONTHS[Number(today.slice(5, 7)) - 1]}</h3>
          <div className="cal">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => <small key={i}>{l}</small>)}
            {Array.from({ length: (weekdayOf(from) + 6) % 7 }, (_, i) => <span key={'e' + i} />)}
            {data.perDay.map((d) => (
              <span key={d.day} className={`cal-day l${d.day > today ? 'x' : level(d.scheduled ? d.done / d.scheduled : 0)} ${d.day === today ? 'is-today' : ''}`}>{Number(d.day.slice(8))}</span>
            ))}
          </div>
          <Legend />
        </div>
      )}

      {range === 'year' && data && (
        <div className="card">
          <h3 className="card-title">Last 12 months</h3>
          <div className="year">
            {Array.from({ length: (weekdayOf(from) + 6) % 7 }, (_, i) => <span key={'e' + i} className="ly" />)}
            {data.perDay.map((d) => <span key={d.day} title={shortDay(d.day)} className={`l${level(d.scheduled ? d.done / d.scheduled : 0)}`} />)}
          </div>
          <Legend />
        </div>
      )}

      </>}
      {range !== 'rewards' && <>
      <h3 className="section-title">Streaks</h3>
      <ul className="list streaks">
        {data?.st.map(({ h, current, best }) => (
          <li key={h.id}><span className="li-emoji">{h.emoji}</span><div><b>{h.name}</b><small>best {best} {best === 1 ? 'day' : 'days'}</small></div>
            <span className={`streak ${current > 0 ? 'hot' : ''}`}>{current > 0 ? `🔥 ${current}` : '–'}</span></li>
        ))}
      </ul>
      </>}
    </div>
  )
}

function Legend() {
  return <div className="legend"><small>less</small>{[0, 1, 2, 3, 4].map((l) => <i key={l} className={`l${l}`} />)}<small>more</small></div>
}
