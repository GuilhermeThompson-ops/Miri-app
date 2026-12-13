-- E4 (v0.9): grupos de estudo, livros (só o nome) e metas com etapas.
alter table public.miri_study_session_types add column if not exists grp text;

create table if not exists public.miri_books (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(title) <= 200),
  started_on date,
  finished_on date,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table if not exists public.miri_goals (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(title) <= 200),
  emoji text,
  period text not null check (period in ('week', 'month', 'year')),
  period_key text not null,
  metric text not null default 'steps' check (metric in ('steps', 'study_hours', 'study_days', 'gym_days', 'read_days', 'good_days', 'books')),
  target numeric,
  steps jsonb not null default '[]'::jsonb check (pg_column_size(steps) < 32768),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

do $$
declare t text;
begin
  foreach t in array array['miri_books', 'miri_goals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('create index if not exists %I on public.%I (user_id, updated_at)', t || '_user_upd', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "only miri users" on public.%I as restrictive for all to authenticated using ((select private.is_miri_user())) with check ((select private.is_miri_user()))', t);
  end loop;
end $$;
-- Tipos de estudo dela (Functional Skills e General English) e leitura sem páginas: SQL de dados à parte.
