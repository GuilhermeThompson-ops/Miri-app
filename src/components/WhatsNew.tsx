import { useLiveQuery } from 'dexie-react-hooks'
import { getMeta, setMeta } from '../lib/db'
import { haptic } from '../lib/haptics'

// Novidades da versão: aparece uma vez, some com "Got it". Texto curto, para ela, sem jargão.
export const WHATS_NEW = {
  id: '0.5',
  title: 'Little upgrades 🎀',
  items: [
    'Pause a task and your past days stay exactly as they were.',
    'Changing a task’s days no longer rewrites your history.',
    'Text is easier to read, and the app opens faster.',
    'Miri can now write fresh cheers for you each day. Turn it off in Settings anytime.',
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
