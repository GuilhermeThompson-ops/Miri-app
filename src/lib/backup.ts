// Q5: "Download my data". Junta tudo que está no aparelho (já sincronizado com a conta) num JSON.
// Fica só com ela: o arquivo é gerado aqui e não passa por servidor nenhum.
import { db, SYNC_TABLES } from './db'
import { APP_VERSION } from './config'
import { dayKey } from './dates'

export async function buildExport() {
  const tables: Record<string, unknown[]> = {}
  for (const t of SYNC_TABLES) {
    const rows = await db.table(t).toArray() as { deleted_at?: string | null; user_id?: string }[]
    tables[t] = rows.filter((r) => !r.deleted_at).map(({ user_id: _u, ...r }) => r)
  }
  return { app: 'Miri', version: APP_VERSION, exported_at: new Date().toISOString(), tables }
}

export async function downloadMyData(): Promise<'saved' | 'cancelled'> {
  const data = await buildExport()
  const name = `miri-${dayKey()}.json`
  const file = new File([JSON.stringify(data, null, 2)], name, { type: 'application/json' })
  // No iPhone a folha de compartilhar deixa salvar em Arquivos; no resto, download comum.
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: name }); return 'saved' } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled' }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a'); a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  return 'saved'
}
