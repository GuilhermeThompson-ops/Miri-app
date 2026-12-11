// Nome provisório do app: troque aqui e no manifest/index.html.
export const APP_NAME = 'Miri'
export const APP_VERSION = '0.5.0-ai'
export const TZ = 'Europe/London'
// Chave publicável: feita para ficar no cliente. A proteção real é o RLS no banco.
export const SUPABASE_URL = 'https://blxpwuhagjrgdjykngki.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_wEjFwR_MTTUGRZAJA7C0_Q_gIfJXmvF'
export const TABLE_PREFIX = 'miri_'
// Chave pública VAPID (a privada fica só no Vault do Supabase, lida pela Edge Function).
export const VAPID_PUBLIC_KEY = 'BDMmzWjzwaNNDIWpMfJxFAS1hd0GPOn4p-78kXP2Ml8Dla_CItQr15u7Vx6OPBFwQPcr_kDQPenA-Y-ppwrKUmM'
