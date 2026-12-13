import { useLiveQuery } from 'dexie-react-hooks'
import { getMeta, setMeta } from '../lib/db'
import { haptic } from '../lib/haptics'

// Novidades da versão: aparece uma vez, some com "Got it". Texto curto, para ela, sem jargão.
export const WHATS_NEW = {
  id: '0.11',
  title: 'New: plan your day your way 🎀',
  items: [
    'Reminders your way: sweet or bossy, your own quiet time, and a Sunday recap. Find it in Settings 🔔',
    'Exams and appointments can remind you 15 minutes to 1 day before, and the night before too 📌',
    'A gentle dark look for the evenings 🌙 It follows your iPhone, or pick Light or Dark in Settings.',
    'Study Hub: Functional Skills and General English, with your own categories. Tap ▶ to focus on one.',
    'Reading is simple now: just the book’s name, a daily check, and a shelf of finished books 📚',
    'Goals for the week, month or year. Most of them fill up by themselves.',
    'Progress now has a Report: consistency, study hours, gym and reading days, compared with last week, month or year.',
    'Your garden blooms on good days (80% or your Minimum). Badges celebrate milestones, including Comeback Girl 🦋',
    'Focus timer: 5, 15, 25, 50 minutes or your own. Pause anytime, lock your phone, study minutes save themselves.',
    'Feeling stuck? Tap “I’m procrastinating” for a tiny mission that gets you moving.',
    'Choose Full, Light or Minimum each day. Minimum done still counts as a good day.',
    'Hold any task to skip it, do it later, make it shorter or move it to tomorrow.',
    'Pick your top 3, and see what’s next right at the top.',
    'Rest days don’t break your streak. Pausing a task keeps your history safe.',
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
