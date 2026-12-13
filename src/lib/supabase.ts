// Cliente enxuto: só login (auth-js) e tabelas/RPC (postgrest-js).
// O supabase-js completo trazia storage, realtime e iceberg, que o Miri não usa, e pesava na abertura.
import { AuthClient, type Session } from '@supabase/auth-js'
import { PostgrestClient } from '@supabase/postgrest-js'
import { SUPABASE_KEY, SUPABASE_URL } from './config'

export type { Session }

const auth = new AuthClient({
  url: `${SUPABASE_URL}/auth/v1`,
  headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  storageKey: 'miri-auth', // mesma chave de antes: quem já está logada continua logada
  persistSession: true,
  autoRefreshToken: true,
  detectSessionInUrl: false,
})

async function token() {
  const { data } = await auth.getSession()
  return data.session?.access_token ?? SUPABASE_KEY
}

const authedFetch: typeof fetch = async (input, init) => {
  const headers = new Headers(init?.headers)
  headers.set('apikey', SUPABASE_KEY)
  headers.set('Authorization', `Bearer ${await token()}`)
  return fetch(input, { ...init, headers })
}

const rest = new PostgrestClient(`${SUPABASE_URL}/rest/v1`, { fetch: authedFetch })

export const supabase = {
  auth,
  from: (table: string) => rest.from(table),
  rpc: (fn: string, args?: Record<string, unknown>) => rest.rpc(fn, args),
  functions: {
    async invoke<T = unknown>(name: string, opts: { body?: unknown } = {}): Promise<{ data: T | null; error: Error | null }> {
      try {
        const res = await authedFetch(`${SUPABASE_URL}/functions/v1/${name}`, {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(opts.body ?? {}),
        })
        const text = await res.text()
        const data = text ? JSON.parse(text) : null
        return res.ok ? { data, error: null } : { data: null, error: new Error(data?.error || `HTTP ${res.status}`) }
      } catch (e) {
        return { data: null, error: e as Error }
      }
    },
  },
}
