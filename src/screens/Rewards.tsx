import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, remove, save, uid, type Reward } from '../lib/db'
import { checkUnlocks, loadRewards, redeem, type RewardView } from '../lib/goals'
import { haptic } from '../lib/haptics'
import { toast } from '../components/Toast'
import { Sheet } from '../components/Sheet'

export function RewardsView() {
  const list = useLiveQuery(() => loadRewards(), [])
  const habits = useLiveQuery(() => db.habits.toArray().then((h) => h.filter((x) => !x.deleted_at && !x.paused)), []) || []
  const types = useLiveQuery(() => db.reward_types.toArray().then((t) => t.filter((x) => !x.deleted_at).sort((a, b) => a.sort - b.sort)), []) || []
  const [ed, setEd] = useState<Partial<Reward> | null>(null)
  const [party, setParty] = useState('')
  useEffect(() => { checkUnlocks() }, [list?.length])

  const goalText = (v: RewardView) => `${v.habit?.emoji ?? ''} ${v.habit?.name ?? 'Pick a habit'} · ${v.done}/${v.r.goal} days this ${v.r.period}`
  return (
    <div className="rewards">
      <p className="small muted rewards-intro">Hit the goal, unlock the treat. Treats renew every week 💝</p>
      {list?.map((v) => (
        <div key={v.r.id} className={`reward card ${v.state}`} onClick={() => setEd(v.r)}>
          <span className="reward-emoji">{v.state === 'locked' ? '🔒' : v.r.emoji}</span>
          <div className="reward-body">
            <small className="reward-type">{v.typeName}</small>
            <b>{v.r.name}</b>
            <small>{goalText(v)}</small>
            <div className="bar"><i style={{ width: `${Math.min(100, (v.done / v.r.goal) * 100)}%` }} /></div>
          </div>
          {v.state === 'unlocked' && <button className="btn primary redeem" onClick={async (e) => { e.stopPropagation(); haptic(2); await redeem(v); setParty(v.r.id); setTimeout(() => setParty(''), 1600); toast('Enjoy it, you earned it! 🎉') }}>Redeem 🎁</button>}
          {v.state === 'redeemed' && <span className="badge">Enjoyed ✓</span>}
          {party === v.r.id && <span className="confetti" aria-hidden>{'🎉💖✨🌸🎊'.split('').filter((c) => c.trim()).map((c, i) => <i key={i} style={{ left: `${15 + i * 17}%`, animationDelay: `${i * 60}ms` }}>{c}</i>)}</span>}
        </div>
      ))}
      <button className="btn soft wide" onClick={() => setEd({ name: '', emoji: '🎁', goal: 5, period: 'week', active: true, type_id: types[0]?.id, habit_id: habits[0]?.id })}>+ New reward</button>
      <p className="small muted center tip">Free treats count too: a bath, a movie, a lazy morning 🛁</p>

      <Sheet open={!!ed} onClose={() => setEd(null)} title={ed?.id ? 'Edit reward' : 'New reward'}
        actions={<>
          {ed?.id && <button className="btn ghost danger" onClick={async () => { await remove('rewards', ed.id!); setEd(null) }}>Delete</button>}
          <button className="btn primary" disabled={!ed?.name?.trim() || !ed?.habit_id} onClick={async () => { await save('rewards', { ...(ed as Reward), id: ed!.id || uid(), name: ed!.name!.trim() }); haptic(); setEd(null); checkUnlocks() }}>Save</button>
        </>}>
        {ed && <>
          <label className="field"><span>Reward</span><input value={ed.name || ''} placeholder="Nice dinner, a face mask night…" onChange={(e) => setEd({ ...ed, name: e.target.value })} /></label>
          <div className="chip-row">{['🎁', '🍝', '🧋', '🍰', '🎬', '🛍️', '💅', '🛁', '📚', '🌸', '🍿', '☕'].map((e) => <button key={e} className={ed.emoji === e ? 'on' : ''} onClick={() => setEd({ ...ed, emoji: e })}>{e}</button>)}</div>
          <label className="field"><span>Type</span><select value={ed.type_id || ''} onChange={(e) => setEd({ ...ed, type_id: e.target.value })}>{types.map((t) => <option key={t.id} value={t.id}>{t.emoji} {t.name}</option>)}</select></label>
          <label className="field"><span>Goal habit</span><select value={ed.habit_id || ''} onChange={(e) => setEd({ ...ed, habit_id: e.target.value })}>{habits.map((h) => <option key={h.id} value={h.id}>{h.emoji} {h.name}</option>)}</select></label>
          <div className="row2">
            <label className="field"><span>Days needed</span><input type="number" inputMode="numeric" min={1} value={ed.goal ?? 5} onChange={(e) => setEd({ ...ed, goal: Number(e.target.value) || 1 })} /></label>
            <label className="field"><span>Every</span><select value={ed.period} onChange={(e) => setEd({ ...ed, period: e.target.value as 'week' | 'month' })}><option value="week">Week</option><option value="month">Month</option></select></label>
          </div>
          <p className="small muted">Tip: aim for most days, not all. One off day shouldn’t ruin the week 💗</p>
        </>}
      </Sheet>
    </div>
  )
}
