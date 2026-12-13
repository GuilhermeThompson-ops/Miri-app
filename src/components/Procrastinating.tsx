import { useState } from 'react'
import { Sheet } from './Sheet'
import { Tick } from './Tick'
import { toast } from './Toast'
import { haptic } from '../lib/haptics'
import { requestFocus, type FocusRequest } from '../lib/focus'
import { setDayState } from '../lib/logic'

// Cada motivo: o que está acontecendo (sem culpa), uma estratégia e uma missão de 1 toque.
// Por dentro: começar pequeno (2 a 5 min), tirar a tentação do caminho, nível mínimo, nunca falhar duas vezes.
// Nada disso é gravado nem vai para a IA: é só entre ela e o app.
type Reason = { id: string; emoji: string; label: string; truth: string; mission: string; cta: string; act: (ctx: Ctx) => void | Promise<void> }
type Ctx = { day: string; next?: FocusRequest | null; openReorganize: () => void }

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

export function Procrastinating({ open, onClose, day, next, openReorganize }: { open: boolean; onClose: () => void } & Ctx) {
  const [pick, setPick] = useState<Reason | null>(null)
  const close = () => { setPick(null); onClose() }
  return (
    <Sheet open={open} onClose={close} title={pick ? `${pick.emoji} ${pick.label}` : 'What’s going on?'}>
      {!pick ? (
        <div className="action-list">
          <p className="small muted">No judgment. Pick what feels true right now.</p>
          {REASONS.map((r) => <button key={r.id} onClick={() => { haptic(); setPick(r) }}><span aria-hidden>{r.emoji}</span> {r.label}<Tick /></button>)}
        </div>
      ) : (
        <div className="procr">
          <p className="procr-truth">{pick.truth}</p>
          <div className="procr-mission"><small>Your mission</small><b>{pick.mission}</b></div>
          <button className="btn primary wide" onClick={async () => { haptic(2); await pick.act({ day, next, openReorganize }); close() }}>{pick.cta}<Tick /></button>
          <button className="link small" onClick={() => setPick(null)}>Something else</button>
        </div>
      )}
    </Sheet>
  )
}
