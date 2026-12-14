import { useLiveQuery } from 'dexie-react-hooks'
import { getMeta, setMeta } from '../lib/db'
import { haptic } from '../lib/haptics'

// Novidades da versão: aparece uma vez, some com "Got it". Texto curto, para ela, sem jargão.
export const WHATS_NEW = {
  id: '0.12',
  title: 'Miri got tidier 🎀',
  items: [
    'Today shows one thing at a time: what to do right now, with Start and Done.',
    'Feeling stuck or plans changed? Tap “Off track?” and I’ll help you fix the day.',
    'Tap any task’s name for options. Tap the circle to check it off.',
    'Study has its own tab now: timer, categories, weekly goal and your book.',
    'Plan shows your week day by day, with exams and appointments on top. Settings live in your initial, up in the corner.',
  ],
}

export function WhatsNew() {
  const seen = useLiveQuery(() => getMeta<string | null>('whats-new-seen', null), [])
  if (seen === undefined || seen === WHATS_NEW.id) return null
  return (
    <section className="card whats-new" aria-label="What’s new">
      <h3 className="card-title">{WHATS_NEW.title}</h3>
      <ul>{WHATS_NEW.items.map((t) => <li key={t}>{t}</li>)}</ul>
      <button className="btn soft" onClick={() => { haptic(); setMeta('whats-new-seen', WHATS_NEW.id) }}>Got it</button>
    </section>
  )
}
