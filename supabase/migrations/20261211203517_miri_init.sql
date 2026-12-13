-- Miri app (rotina da Miriã). Tabelas com prefixo miri_, isoladas por RLS.
create table public.miri_settings (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_habits (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null, emoji text, days int[] not null default '{0,1,2,3,4,5,6}', time text,
  kind text not null default 'check', target numeric, unit text, paused boolean not null default false,
  reminder boolean not null default true, sort int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_routine_blocks (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null, emoji text, days int[] not null, start_time text not null, end_time text,
  category text, habit_id text, reminder boolean not null default true, sort int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_appointments (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null, emoji text, day date not null, start_time text, end_time text, notes text,
  reminder boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_checkins (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_type text not null, item_id text not null, day date not null, value numeric not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_study_session_types (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null, emoji text, sort int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_study_plan (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  weekday int not null, type_id text not null, minutes int not null default 30,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_study_sessions (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type_id text, day date not null, minutes numeric not null default 0, started_at timestamptz, note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_reading_logs (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null, pages int not null default 0, book text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_water_logs (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null, glasses int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_reward_types (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null, emoji text, sort int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_rewards (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type_id text, name text not null, emoji text, habit_id text, goal int not null default 5,
  period text not null default 'week', active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_reward_unlocks (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reward_id text not null, period_key text not null, state text not null default 'unlocked',
  unlocked_at timestamptz, redeemed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_push_subscriptions (
  id text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique, p256dh text not null, auth text not null, device text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

create table public.miri_notification_log (
  id text primary key, user_id uuid not null references auth.users(id) on delete cascade,
  item_key text not null, day date not null, kind text not null, sent_at timestamptz not null default now(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);

do $$
declare t text;
begin
  foreach t in array array['miri_settings','miri_habits','miri_routine_blocks','miri_appointments','miri_checkins',
    'miri_study_session_types','miri_study_plan','miri_study_sessions','miri_reading_logs','miri_water_logs',
    'miri_reward_types','miri_rewards','miri_reward_unlocks','miri_push_subscriptions','miri_notification_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('create index %I on public.%I (user_id, updated_at)', t || '_user_upd', t);
    if t = 'miri_notification_log' then
      execute format('create policy "own rows read" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    else
      execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    end if;
  end loop;
end $$;
