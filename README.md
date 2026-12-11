# Miri

Private routine and habit PWA (iPhone/iPad). Vite + React + TypeScript, Dexie local-first with Supabase sync.

- `npm ci && npm run build` builds into `dist/` (committed so it can be deployed without building).
- Deploy: `npx wrangler pages deploy dist --project-name miri-app --branch main`
- `supabase/functions/miri-push`: reminder pushes (secrets live in Supabase Vault, never here).

No personal data lives in this repo: everything about the user comes from the database after login.
