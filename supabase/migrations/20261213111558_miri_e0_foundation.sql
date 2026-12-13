-- E0 (v0.5): histórico fiel, níveis de rotina e estado do dia.

-- 1) Hábitos e blocos ganham:
--    levels:  em quais níveis além do Full o item aparece, e com qual meta.
--             {"light": {"target": 5, "minutes": 20}, "minimum": {"target": 1}}  (chave ausente = fora do nível)
--    history: versões anteriores da agenda do item. Cada entrada vale para os dias < until.
--             [{"until": "2026-12-20", "days": [1,2,3], "paused": false, "target": 10, "levels": {...}}]
--    Assim mudar os dias, pausar ou trocar a meta não reescreve o passado.
alter table public.miri_habits
  add column if not exists levels jsonb not null default '{}'::jsonb,
  add column if not exists history jsonb not null default '[]'::jsonb;
alter table public.miri_routine_blocks
  add column if not exists levels jsonb not null default '{}'::jsonb,
  add column if not exists history jsonb not null default '[]'::jsonb;

-- 2) Estado de cada dia: nível escolhido, descanso e ajustes (pular, mover, encurtar, levar para outro dia).
--    id determinístico no cliente: '<user_id>:<day>' (dois aparelhos offline não criam linhas duplicadas).
create table if not exists public.miri_days (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  level text not null default 'full' check (level in ('full', 'light', 'minimum')),
  rest boolean not null default false,
  adjustments jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, day)
);
alter table public.miri_days enable row level security;
revoke all on public.miri_days from anon;
create index if not exists miri_days_user_upd on public.miri_days (user_id, updated_at);
create policy "own rows" on public.miri_days for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "only miri users" on public.miri_days as restrictive for all to authenticated
  using ((select private.is_miri_user())) with check ((select private.is_miri_user()));

-- 3) Limites de tamanho para o que vem do cliente (defesa contra lixo e abuso).
alter table public.miri_days add constraint miri_days_adj_size check (pg_column_size(adjustments) < 32768);
alter table public.miri_habits add constraint miri_habits_hist_size check (pg_column_size(history) < 65536);
alter table public.miri_routine_blocks add constraint miri_blocks_hist_size check (pg_column_size(history) < 65536);
