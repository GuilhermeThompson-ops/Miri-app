import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addDays, dayKey, MONTHS, shortDay, weekStart, weekdayOf, WEEKDAYS_LETTER } from '../lib/dates'
import { habitHistory, streaks } from '../lib/logic'
import { haptic } from '../lib/haptics'
import { Garden } from '../components/Garden'
import { RewardsView } from './Rewards'
import { GoalsView } from '../components/Goals'
import { allTimeBadges, report, type Summary } from '../lib/reports'
import { loadRewards } from '../lib/goals'
import { Header } from '../components/Header'
import { Sheet } from '../components/Sheet'
import { Tick } from '../components/Tick'

type Period = 'week' | 'month' | 'year'
const level = (r: number) => (r <= 0 ? 0 : r < 0.34 ? 1 : r < 0.67 ? 2 : r < 1 ? 3 : 4)

/** Progress: um seletor de período e uma página que rola. Jardim primeiro, números, metas, conquistas. */
export function History() {
  const [period, setPeriod] = useState<Period>('week')
  const [trophies, setTrophies] = useState<'badges' | 'treats' | null>(null)
  const today = dayKey()
  const ws = weekStart(today)
  const monthEnd = addDays(addDays(today.slice(0, 8) + '28', 4).slice(0, 8) + '01', -1)
  const from = period === 'week' ? ws : period === 'month' ? today.slice(0, 8) + '01' : addDays(today, -364)
  const to = period === 'week' ? addDays(ws, 6) : period === 'month' ? monthEnd : today
  const data = useLiveQuery(async () => {
    const h = await habitHistory(from, to)
    const st = period === 'week' ? await Promise.all(h.habits.map(async (hb) => ({ h: hb, ...(await streaks(hb, today)) }))) : []
    const rep = await report(from, to > today ? today : to, today)
    return { ...h, st, rep }
  }, [from, to, today, period])
  const badges = useLiveQuery(() => allTimeBadges(today), [today])
  const rewards = useLiveQuery(() => loadRewards(today), [today])
  const lastBadge = badges?.filter((b) => b.got).pop()
  const nextTreat = rewards?.filter((v) => v.state !== 'redeemed').sort((a, b) => (a.state === 'unlocked' ? -1 : b.state === 'unlocked' ? 1 : (a.r.goal - a.done) - (b.r.goal - b.done)))[0]
  return (
    <div className="history">
      <Header eyebrow="Consistency is cute" title="Progress" />
      <div className="seg period-seg" role="tablist" aria-label="Period">
        {(['week', 'month', 'year'] as Period[]).map((p) => <button key={p} role="tab" aria-selected={period === p} className={period === p ? 'on' : ''} onClick={() => { haptic(); setPeriod(p) }}>{p === 'week' ? 'Week' : p === 'month' ? 'Month' : 'Year'}<Tick /></button>)}
      </div>

      <div className="progress-cols">
        <div>
          {period !== 'year' && data && <Garden data={data} mode={period} scores={new Map(data.rep.days.map((d) => [d.day, d.score]))} today={today} monthLabel={MONTHS[Number(today.slice(5, 7)) - 1]} />}
          {period === 'year' && data && (
            <div className="card">
              <h3 className="card-title">Your last 12 months</h3>
              <div className="year">
                {Array.from({ length: (weekdayOf(from) + 6) % 7 }, (_, i) => <span key={'e' + i} className="ly" />)}
                {data.perDay.map((d) => <span key={d.day} title={shortDay(d.day)} className={`l${level(d.scheduled ? d.done / d.scheduled : 0)}`} />)}
              </div>
              <Legend />
            </div>
          )}
          {data && <ReportCard now={data.rep.now} before={data.rep.before} period={period} />}
        </div>

        <div>
          <button className="card trophies" onClick={() => { haptic(); setTrophies('badges') }}>
            <span className="tr-emoji" aria-hidden>{lastBadge?.emoji || '🏅'}</span>
            <span className="tr-text">
              <b>{lastBadge ? lastBadge.title : 'Your first badge is close'}</b>
              <small>{nextTreat ? (nextTreat.state === 'unlocked' ? `Treat ready: ${nextTreat.r.emoji} ${nextTreat.r.name} 🎉` : `Next treat: ${nextTreat.r.emoji} ${nextTreat.r.name}, ${nextTreat.r.goal - nextTreat.done} to go`) : 'Badges and treats'}</small>
            </span>
            <span className="chev" aria-hidden>›</span>
          </button>

          <h3 className="section-title">Goals</h3>
          <GoalsView />

          {period === 'week' && data && <>
            <h3 className="section-title">Habits this week</h3>
            <div className="card">
              <div className="wk-grid" style={{ gridTemplateColumns: `minmax(0,1fr) repeat(7, 26px)` }}>
                <span />
                {data.days.map((d) => <small key={d} className={d === today ? 'today-col' : ''}>{WEEKDAYS_LETTER[weekdayOf(d)]}</small>)}
                {data.habits.map((h) => (
                  <div className="contents" key={h.id}>
                    <span className="wk-name">{h.emoji} {h.name}</span>
                    {data.days.map((d) => {
                      const sch = data.isScheduled(h, d)
                      const ok = sch && data.isDone(h, d)
                      return <i key={d} className={`wk-cell ${!sch ? 'off' : ok ? 'ok' : d < today ? 'miss' : ''}`}>{ok ? '♥' : ''}</i>
                    })}
                  </div>
                ))}
              </div>
            </div>
            {data.st.some((x) => x.current > 0 || x.best > 0) && <>
              <h3 className="section-title">Streaks</h3>
              <ul className="list streaks">
                {data.st.map(({ h, current, best }) => (
                  <li key={h.id}><span className="li-emoji">{h.emoji}</span><div><b>{h.name}</b><small>best {best} {best === 1 ? 'day' : 'days'}</small></div>
                    <span className={`streak ${current > 0 ? 'hot' : ''}`}>{current > 0 ? `🔥 ${current}` : '–'}</span></li>
                ))}
              </ul>
            </>}
          </>}
        </div>
      </div>

      <Sheet open={!!trophies} onClose={() => setTrophies(null)} title="Badges & treats">
        <div className="seg small">
          <button className={trophies === 'badges' ? 'on' : ''} onClick={() => setTrophies('badges')}>Badges<Tick /></button>
          <button className={trophies === 'treats' ? 'on' : ''} onClick={() => setTrophies('treats')}>Treats<Tick /></button>
        </div>
        {trophies === 'badges' ? <Badges list={badges} /> : <RewardsView />}
      </Sheet>
    </div>
  )
}
function Legend() {
  return <div className="legend"><small>less</small>{[0, 1, 2, 3, 4].map((l) => <i key={l} className={`l${l}`} />)}<small>more</small></div>
}

const PERIOD_WORD: Record<Period, string> = { week: 'last week', month: 'last month', year: 'the 12 months before' }

/** Diferença sem verde/vermelho: subir é rosa, cair é malva calmo, com palavras. */
function Delta({ now, before, unit = '', pct = false, period }: { now: number; before: number; unit?: string; pct?: boolean; period: Period }) {
  const d = pct ? Math.round((now - before) * 100) : Math.round((now - before) * 10) / 10
  if (!before && !now) return null
  if (d === 0) return <small className="delta same">same as {PERIOD_WORD[period]}</small>
  return <small className={`delta ${d > 0 ? 'up' : 'down'}`}>{d > 0 ? '▲' : '▼'} {Math.abs(d)}{pct ? ' pts' : unit} vs {PERIOD_WORD[period]}</small>
}

function ReportCard({ now, before, period }: { now: Summary; before: Summary; period: Period }) {
  const h = (m: number) => Math.round((m / 60) * 10) / 10
  return (
    <section className="card report" aria-label="Report">
      <div className="report-hero">
        {now.counted === 0
          ? <><b aria-hidden>🌱</b><div><span>Fresh start</span><small>Today joins the count as soon as it’s a good day</small></div></>
          : <><b>{Math.round(now.consistency * 100)}%</b><div><span>consistency</span><small>{now.goodDays} good {now.goodDays === 1 ? 'day' : 'days'} of {now.counted}</small><Delta now={now.consistency} before={before.consistency} pct period={period} /></div></>}
      </div>
      <div className="report-grid">
        <div><b>{h(now.studyMin)}h</b><span>study time</span><Delta now={h(now.studyMin)} before={h(before.studyMin)} unit="h" period={period} /></div>
        <div><b>{now.studyDays}</b><span>study days</span><Delta now={now.studyDays} before={before.studyDays} period={period} /></div>
        <div><b>{now.gymDays}</b><span>gym days</span><Delta now={now.gymDays} before={before.gymDays} period={period} /></div>
        <div><b>{now.readDays}</b><span>reading days</span><Delta now={now.readDays} before={before.readDays} period={period} /></div>
        <div><b>{now.restDays}</b><span>rest days</span><small className="delta same">rest is part of the plan</small></div>
        <div><b>{now.bestStreak}</b><span>best run of good days</span></div>
      </div>
      <p className="small muted">A good day is 80% of your plan, or your Minimum done. Rest days never count against you.</p>
    </section>
  )
}

function Badges({ list }: { list: import('../lib/reports').Badge[] | null | undefined }) {
  if (!list) return <p className="empty">…</p>
  const got = list.filter((b) => b.got)
  // por família, mostra o próximo marco ainda não conquistado
  const next = Object.values(list.filter((b) => !b.got).reduce((a, b) => { const k = b.id.split('-')[0]; if (!a[k]) a[k] = b; return a }, {} as Record<string, typeof list[number]>))
  return <>
    <h3 className="section-title">Unlocked {got.length ? `(${got.length})` : ''}</h3>
    {got.length ? <div className="badges">{got.map((b) => <div key={b.id} className="badge got"><span aria-hidden>{b.emoji}</span><b>{b.title}</b><small>{b.detail}</small></div>)}</div>
      : <p className="empty">Your first badge is close. One good day starts it all 🌱</p>}
    <h3 className="section-title">Next up</h3>
    <div className="badges">{next.map((b) => <div key={b.id} className="badge"><span aria-hidden>{b.emoji}</span><b>{b.title}</b><small>{b.detail}</small><i className="bar"><em style={{ width: `${b.progress * 100}%` }} /></i></div>)}</div>
  </>
}
