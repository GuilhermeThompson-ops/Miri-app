import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Sheet } from './Sheet'
import { Ring } from './Ring'
import { Tick } from './Tick'
import { toast } from './Toast'
import { haptic } from '../lib/haptics'
import { clearFocus, elapsedMs, fmtClock, onFocusRequest, pauseFocus, remainingMs, resumeFocus, startFocus, useFocus, type FocusRequest, type FocusState } from '../lib/focus'
import { db } from '../lib/db'
import { dayKey, weekdayOf } from '../lib/dates'
import { logStudy } from '../lib/goals'
import { checkinId } from '../lib/logic'
import { save } from '../lib/db'

const PRESETS = [5, 15, 25, 50]

/** Mantém a tela acesa enquanto o Focus roda e o app está à vista (o iOS solta ao bloquear). */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    const get = async () => { try { if (document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen') } catch { /* sem wake lock */ } }
    get()
    const onVis = () => { if (document.visibilityState === 'visible') get() }
    document.addEventListener('visibilitychange', onVis)
    return () => { document.removeEventListener('visibilitychange', onVis); lock?.release().catch(() => {}) }
  }, [on])
}

async function markDone(s: FocusState) {
  if (!s.itemId) return
  const day = dayKey(new Date(s.startedAt))
  const set = async (type: 'block' | 'habit' | 'appointment', id: string) => {
    const cid = checkinId(id, day); const prev = await db.checkins.get(cid)
    await save('checkins', { ...(prev || {}), id: cid, item_type: type, item_id: id, day, value: Math.max(1, prev?.value || 0), deleted_at: null })
  }
  await set(s.itemType || 'block', s.itemId)
  if (s.habitId) await set('habit', s.habitId)
}

/** Grava os minutos de estudo quando o Focus é de estudo. Devolve os minutos gravados. */
async function saveStudy(s: FocusState, ms: number) {
  const min = Math.round(ms / 60000)
  if (min < 1 || !s.studyTypeId) return 0
  await logStudy(s.studyTypeId, min, dayKey(new Date(s.startedAt)), new Date(s.startedAt).toISOString())
  return min
}

export function FocusLayer() {
  const focus = useFocus()
  const [req, setReq] = useState<FocusRequest | null>(null)
  const [minutes, setMinutes] = useState(25)
  const [custom, setCustom] = useState('')
  const [studyType, setStudyType] = useState<string>('')
  const [, tick] = useState(0)
  const [finished, setFinished] = useState<{ s: FocusState; min: number } | null>(null)
  const finishing = useRef(false)
  // escondido: vira uma barrinha acima das abas e ela pode usar o resto do app
  const [mini, setMini] = useState(false)
  useEffect(() => { if (!focus) setMini(false) }, [focus])

  const study = useLiveQuery(async () => {
    const [types, plan] = await Promise.all([db.study_session_types.toArray(), db.study_plan.toArray()])
    const wd = weekdayOf(dayKey())
    return { types: types.filter((t) => !t.deleted_at).sort((a, b) => a.sort - b.sort), today: plan.filter((p) => !p.deleted_at && p.weekday === wd).map((p) => p.type_id) }
  }, [])

  useEffect(() => onFocusRequest((r) => {
    setReq(r); setMinutes(r.minutes ?? 25); setCustom('')
    setStudyType(r.studyTypeId ?? (r.category === 'study' ? (study?.today[0] || study?.types[0]?.id || '') : ''))
  }), [study])

  // relógio: atualiza a cada segundo só quando está rodando e à vista
  useEffect(() => {
    if (!focus || focus.pausedAt) return
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [focus])
  useWakeLock(!!focus && !focus.pausedAt)

  const done = async (s: FocusState, early: boolean) => {
    if (finishing.current) return
    finishing.current = true
    const ms = early ? elapsedMs(s) : s.durationMin * 60000
    clearFocus()
    const min = await saveStudy(s, ms)
    haptic(2)
    setFinished({ s, min: Math.round(ms / 60000) })
    if (min) toast(`${min} min of study saved 📚`)
    finishing.current = false
  }

  // terminou o tempo (inclusive enquanto a tela estava bloqueada ou o app fechado)
  useEffect(() => { if (focus && !focus.pausedAt && remainingMs(focus) <= 0) done(focus, false) })

  const start = () => {
    const mins = custom ? Math.min(180, Math.max(1, Number(custom) || 0)) : minutes
    if (!mins) return
    const t = study?.types.find((x) => x.id === studyType)
    haptic(2)
    startFocus({
      label: req?.label || (t ? t.name : 'Focus time'), emoji: req?.emoji || (t?.emoji ?? '⏱️'), durationMin: mins,
      itemId: req?.itemId ?? null, itemType: req?.itemType ?? null, habitId: req?.habitId ?? null, studyTypeId: studyType || null,
    })
    setReq(null)
  }

  return <>
    <Sheet open={!!req && !focus} onClose={() => setReq(null)} title="Focus">
      <div className="focus-pick">
        {req?.label && <p className="focus-what"><span aria-hidden>{req.emoji}</span> {req.label}</p>}
        <p className="small muted">How long? Even 5 minutes counts.</p>
        <div className="chips">
          {PRESETS.map((m) => <button key={m} className={!custom && minutes === m ? 'on' : ''} onClick={() => { haptic(); setMinutes(m); setCustom('') }}>{m} min<Tick /></button>)}
          <input className="chip-input" type="number" inputMode="numeric" min={1} max={180} placeholder="Other" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Other length in minutes" />
        </div>
        {!!study?.types.length && (
          <label className="field"><span>Counts as study?</span>
            <select value={studyType} onChange={(e) => setStudyType(e.target.value)}>
              <option value="">No, just focus</option>
              {study.types.map((t) => <option key={t.id} value={t.id}>{t.emoji} {t.name}</option>)}
            </select>
          </label>
        )}
        <button className="btn primary wide" onClick={start}>Start focus<Tick /></button>
      </div>
    </Sheet>

    {focus && mini && (
      <button className="focus-mini" onClick={() => { haptic(); setMini(false) }} aria-label="Open the focus timer">
        <span aria-hidden>{focus.pausedAt ? '⏸' : '⏱️'}</span><b>{fmtClock(remainingMs(focus))}</b><span className="fm-label">{focus.label}</span><span aria-hidden className="fm-open">⌃</span><Tick />
      </button>
    )}
    {focus && !mini && (
      <div className="focus-screen" role="dialog" aria-modal="true" aria-label="Focus running">
        <button className="focus-hide" onClick={() => { haptic(); setMini(true) }} aria-label="Hide timer, keep it running">⌄ Hide<Tick /></button>
        <p className="focus-label"><span aria-hidden>{focus.emoji}</span> {focus.label}</p>
        <Ring value={1 - remainingMs(focus) / (focus.durationMin * 60000)} size={230} stroke={14}>
          <b className="focus-clock" aria-live="off">{fmtClock(remainingMs(focus))}</b>
          <small>{focus.pausedAt ? 'paused' : `of ${focus.durationMin} min`}</small>
        </Ring>
        <p className="focus-tip">{focus.pausedAt ? 'Take a breath. Come back when you’re ready 🌷' : 'Phone down. You can lock the screen, I’ll keep the time ✨'}</p>
        <div className="focus-actions">
          {focus.pausedAt
            ? <button className="btn primary" onClick={() => { haptic(); resumeFocus() }}>Resume<Tick /></button>
            : <button className="btn soft" onClick={() => { haptic(); pauseFocus() }}>Pause<Tick /></button>}
          <button className="btn ghost" onClick={() => done(focus, true)}>Finish now</button>
        </div>
        <button className="link small" onClick={() => { haptic(); clearFocus(); toast('Focus cancelled. No worries 💭') }}>Cancel without saving</button>
      </div>
    )}

    <Sheet open={!!finished} onClose={() => setFinished(null)} title="Focus done! 🎉">
      {finished && <div className="focus-pick">
        <p className="focus-what">{finished.min < 1 ? 'Short and sweet. Starting is the hardest part, and you did it 💖' : `${finished.min} minute${finished.min === 1 ? '' : 's'} of focus. That’s a vote for the girl you’re becoming 💖`}</p>
        {finished.s.itemId
          ? <button className="btn primary wide" onClick={async () => { await markDone(finished.s); haptic(2); toast('Checked off ✨'); setFinished(null) }}>Mark “{finished.s.label}” as done<Tick /></button>
          : null}
        <button className="btn soft wide" onClick={() => setFinished(null)}>Close</button>
      </div>}
    </Sheet>
  </>
}
