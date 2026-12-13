// Falas da boneca escritas por IA (Edge Function miri-doll, que chama o Claude).
// Cuidados de privacidade, combinados com o Guilherme:
// - só vão títulos de tarefas NÃO privadas e números do dia; nunca notas nem texto livre;
// - tarefa marcada como privada entra só na contagem;
// - um interruptor em Settings desliga tudo, e aí a boneca usa só as falas fixas;
// - na primeira vez a boneca avisa que usa IA.
import { db, getMeta, save, setMeta } from './db'
import { supabase } from './supabase'
import { addDays, dayKey, nowMinutes, WEEKDAYS_SHORT, weekdayOf } from './dates'
import { loadDay, type Mood } from './logic'

export type AiLines = Partial<Record<Mood, string[]>>
export interface AiCache { day: string; at: number; done: number; total: number; lines: AiLines }

const CACHE_KEY = 'ai:lines'
const REFRESH_MS = 2 * 60 * 60 * 1000

async function prefsId() {
  const { data } = await supabase.auth.getSession()
  const uid = data.session?.user.id
  return uid ? `ai-prefs-${uid}` : null
}

/** ligado por padrão; desligado só se ela desligar em Settings */
export async function aiEnabled(): Promise<boolean> {
  const id = await prefsId()
  if (!id) return false
  const row = await db.settings.get(id)
  return !row || row.deleted_at ? true : (row.data as { aiLines?: boolean }).aiLines !== false
}

export async function setAiEnabled(on: boolean) {
  const id = await prefsId()
  if (!id) return
  const row = await db.settings.get(id)
  await save('settings', { ...(row || {}), id, data: { ...(row?.data || {}), aiLines: on }, deleted_at: null })
  if (!on) await db.meta.delete(CACHE_KEY)
}

function partOfDay(min: number) {
  if (min < 5 * 60 || min >= 22 * 60) return 'night'
  if (min < 12 * 60) return 'morning'
  if (min < 17 * 60) return 'afternoon'
  return 'evening'
}

/** dias seguidos (antes de hoje) com tudo feito */
async function perfectStreak(today: string) {
  let streak = 0
  for (let i = 1; i <= 30; i++) {
    const d = await loadDay(addDays(today, -i))
    if (d.total === 0 || d.done < d.total) break
    streak++
  }
  return streak
}

let inflight: Promise<void> | null = null

/** pede falas novas quando o dia muda, quando ela termina tudo, ou a cada ~2h se algo mudou */
export function refreshAiLines(): Promise<void> {
  if (inflight) return inflight
  inflight = (async () => {
    try {
      if (!navigator.onLine || !(await aiEnabled())) return
      const today = dayKey()
      const d = await loadDay(today)
      if (d.total === 0) return
      const cache = await getMeta<AiCache | null>(CACHE_KEY, null)
      const allDone = d.done === d.total
      const fresh = cache && cache.day === today && (
        (allDone && cache.done === d.done) ||
        (!allDone && (Date.now() - cache.at < REFRESH_MS || cache.done === d.done))
      )
      if (fresh) return

      // monta o resumo: só títulos não privados, só números do resto
      const items = [
        ...d.timeline.map((t) => ({ name: t.name, done: t.done, priv: !!t.private })),
        ...d.habitItems.map((h) => ({ name: h.habit.name, done: h.done, priv: !!h.habit.private })),
      ]
      const sessions = await db.study_sessions.where('day').equals(today).toArray()
      const body = {
        partOfDay: partOfDay(nowMinutes()),
        weekday: WEEKDAYS_SHORT[weekdayOf(today)],
        doneCount: d.done,
        total: d.total,
        privateCount: items.filter((i) => i.priv).length,
        streak: await perfectStreak(today),
        studyMinutes: sessions.filter((s) => !s.deleted_at).reduce((a, s) => a + (s.minutes || 0), 0),
        done: items.filter((i) => i.done && !i.priv).map((i) => i.name),
        pending: items.filter((i) => !i.done && !i.priv).map((i) => i.name),
      }
      const { data, error } = await supabase.functions.invoke<{ lines?: AiLines }>('miri-doll', { body })
      if (error || !data?.lines) return
      await setMeta(CACHE_KEY, { day: today, at: Date.now(), done: d.done, total: d.total, lines: data.lines as AiLines } satisfies AiCache)
    } catch { /* sem IA agora, a boneca usa as falas fixas */ }
    finally { inflight = null }
  })()
  return inflight
}

/** true só na primeira vez que as falas com IA aparecem, para a boneca avisar */
export async function takeAiIntro(): Promise<boolean> {
  if (await getMeta('ai:intro', false)) return false
  await setMeta('ai:intro', true)
  return true
}
