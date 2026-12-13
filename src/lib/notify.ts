import { db, save } from './db'
import { supabase } from './supabase'
import { notifyPrefsId, readPrefs, type NotifyPrefs } from '../../supabase/functions/_shared/notify'
export { NOTIFY_DEFAULTS, isQuiet, readPrefs, type NotifyPrefs, type Tone } from '../../supabase/functions/_shared/notify'

async function rowId() {
  const { data } = await supabase.auth.getSession()
  const u = data.session?.user.id
  return u ? notifyPrefsId(u) : null
}
export async function getNotifyPrefs(): Promise<NotifyPrefs> {
  const id = await rowId()
  const row = id ? await db.settings.get(id) : undefined
  return readPrefs(row && !row.deleted_at ? row.data : null)
}
export async function setNotifyPrefs(p: NotifyPrefs) {
  const id = await rowId()
  if (!id) return
  const row = await db.settings.get(id)
  await save('settings', { ...(row || {}), id, data: { ...p }, deleted_at: null })
}
