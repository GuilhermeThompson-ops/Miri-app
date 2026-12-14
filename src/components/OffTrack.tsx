import { useState } from 'react'
import { Sheet } from './Sheet'
import { Tick } from './Tick'
import { toast } from './Toast'
import { haptic } from '../lib/haptics'
import { requestFocus, type FocusRequest } from '../lib/focus'
import { setDayState, type HabitItem, type TimelineItem } from '../lib/logic'
import { LevelPicker, PendingList } from './DayControls'
import type { Level } from '../lib/calc'

// Cada motivo: o que está acontecendo (sem culpa), uma estratégia e uma missão de 1 toque.
// Por dentro: começar pequeno (2 a 5 min), tirar a tentação do caminho, nível mínimo, nunca falhar duas vezes.
// Nada disso é gravado nem vai para a IA: é só entre ela e o app.
type Reason = { id: string; emoji: string; label: string; truth: string; mission: string; cta: string; act: (ctx: Ctx) => void | Promise<void> }
type Ctx = { day: string; next?: FocusRequest | null; openReorganize: () => void }
type Props = { open: boolean; onClose: () => void; day: string; next?: FocusRequest | null; level: Level; rest: boolean; timeline: TimelineItem[]; habits: HabitItem[]; onPickItem: (id: string) => void }

const REASONS: Reason[] = [
  { id: 'tired', emoji: '😴', label: 'I’m tired', truth: 'Tired brains say no to big things, but yes to tiny ones.',
    mission: 'Drink a glass of water, then do just 5 minutes. You can stop after that.', cta: 'Start 5 minutes',
    act: ({ next }) => requestFocus({ ...(next || {}), minutes: 5 }) },
  { id: 'phone', emoji: '📱', label: 'I keep picking up my phone', truth: 'It’s not weakness. The phone is built to win. So we move it.',
    mission: 'Put your phone face down on the other side of the room and focus for 15 minutes.', cta: 'Start 15 minutes',
    act: ({ next }) => requestFocus({ ...(next || {}), minutes: 15 }) },
  { id: 'motivation', emoji: '🫠', label: 'I have zero motivation', truth: 'Motivation shows up after you start, not before.',
    mission: 'Switch today to Minimum and do the smallest version of your next task.', cta: 'Switch to Minimum',
    act: async ({ day }) => { await setDayState(day, { level: 'minimum', rest: false }); toast('Minimum day. Showing up is the win 💖') } },
  { id: 'toomuch', emoji: '🤯', label: 'There’s too much to do', truth: 'A full list freezes anyone. Let’s make it smaller.',
    mission: 'Go Light today and pick just one thing that really matters.', cta: 'Go Light and pick one',
    act: async ({ day, openReorganize }) => { await setDayState(day, { level: 'light', rest: false }); openReorganize() } },
  { id: 'start', emoji: '🧭', label: 'I don’t know where to start', truth: 'When the first step is fuzzy, the brain waits. Make it obvious.',
    mission: 'Open your next task and do only the first 2 minutes. Literally just open it.', cta: 'Start 5 minutes',
    act: ({ next }) => requestFocus({ ...(next || {}), minutes: 5 }) },
  { id: 'failed', emoji: '🥀', label: 'I already messed up today', truth: 'One off moment isn’t a bad day. The rule is: never miss twice.',
    mission: 'Do one small thing right now so today still counts. Minimum done is a good day.', cta: 'Switch to Minimum',
    act: async ({ day }) => { await setDayState(day, { level: 'minimum', rest: false }); toast('Comeback mode on. One small thing 🌱') } },
]

/** Off track?: a única porta de socorro. Primeiro como ela está, depois mudar o plano. */
export function OffTrack({ open, onClose, day, next, level, rest, timeline, habits, onPickItem }: Props) {
  const [pick, setPick] = useState<Reason | null>(null)
  const [mode, setMode] = useState<'menu' | 'plan'>('menu')
  const close = () => { setPick(null); setMode('menu'); onClose() }
  const title = pick ? `${pick.emoji} ${pick.label}` : mode === 'plan' ? 'What changed today?' : 'What’s going on?'
  return (
    <Sheet open={open} onClose={close} title={title}>
      {pick ? (
        <div className="procr">
          <p className="procr-truth">{pick.truth}</p>
          <div className="procr-mission"><small>Your mission</small><b>{pick.mission}</b></div>
          <button className="btn primary wide" onClick={async () => { haptic(2); const p = pick; let stay = false; setPick(null); await p.act({ day, next, openReorganize: () => { stay = true; setMode('plan') } }); if (!stay) close() }}>{pick.cta}<Tick /></button>
          <button className="link small" onClick={() => setPick(null)}>Something else</button>
        </div>
      ) : mode === 'plan' ? (
        <div className="offtrack">
          <p className="small muted">Tap anything to move it, make it shorter or skip it just for today. Your weekly routine stays the same.</p>
          <PendingList timeline={timeline} habits={habits} onPick={(id) => { close(); onPickItem(id) }} />
          <button className="link small" onClick={() => setMode('menu')}>‹ Back</button>
        </div>
      ) : (
        <div className="offtrack">
          <p className="small muted">No judgment. It happens to everyone. Pick what feels true.</p>
          <p className="action-sec">How I feel</p>
          <div className="action-list">
            {REASONS.map((r) => <button key={r.id} onClick={() => { haptic(); setPick(r) }}><span aria-hidden>{r.emoji}</span> {r.label}<Tick /></button>)}
          </div>
          <p className="action-sec">Change the plan</p>
          <div className="action-list">
            <button onClick={() => { haptic(); setMode('plan') }}><span aria-hidden>🔀</span> My plans changed<small>Move, shorten or skip things today</small><Tick /></button>
          </div>
          <LevelPicker day={day} level={level} rest={rest} onPicked={close} />
        </div>
      )}
    </Sheet>
  )
}
