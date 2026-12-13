create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

-- 1) Lista de quem pode usar o Miri (o Auth é compartilhado com o frase a frase)
create table if not exists private.miri_allowed (user_id uuid primary key references auth.users(id) on delete cascade);
revoke all on private.miri_allowed from public, anon, authenticated;
-- A conta da Miriã é inserida à mão (não versionar ids de usuária aqui):
-- insert into private.miri_allowed values ('<user_id>') on conflict do nothing;

create or replace function private.is_miri_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.miri_allowed a where a.user_id = (select auth.uid()));
$$;
revoke all on function private.is_miri_user() from public, anon;
grant execute on function private.is_miri_user() to authenticated;

-- RPC pública só para o app saber se a conta é do Miri
create or replace function public.miri_is_allowed() returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_miri_user(); $$;
revoke all on function public.miri_is_allowed() from public, anon;
grant execute on function public.miri_is_allowed() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['miri_settings','miri_habits','miri_routine_blocks','miri_appointments','miri_checkins',
    'miri_study_session_types','miri_study_plan','miri_study_sessions','miri_reading_logs','miri_water_logs',
    'miri_reward_types','miri_rewards','miri_reward_unlocks','miri_push_subscriptions','miri_notification_log'] loop
    execute format('create policy "only miri users" on public.%I as restrictive for all to authenticated using ((select private.is_miri_user())) with check ((select private.is_miri_user()))', t);
  end loop;
end $$;

-- 2) Ponte com o frase a frase (só o servidor lê; RLS sem policy)
create table if not exists public.miri_integrations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  fa_user_id uuid not null references auth.users(id) on delete cascade,
  habit_id text not null,
  min_reviews int,
  enabled boolean not null default true,
  created_at timestamptz not null default now());
alter table public.miri_integrations enable row level security;
revoke all on public.miri_integrations from anon, authenticated;
-- Vínculo inserido à mão (ids das contas ficam fora do repositório).

-- Devolve só contagens, nada do conteúdo dos cartões.
create or replace function private.fa_study_status(p_fa_user uuid, p_tz text default 'Europe/London')
returns table (reviews_today int, due_left int, last_ts bigint)
language sql stable security definer set search_path = '' as $$
  with today as (
    select (now() at time zone p_tz)::date as d,
           (extract(epoch from (now() at time zone p_tz)::date) / 86400)::int as dnum
  )
  select
    (select count(*)::int from public.fa_records r, today
       where r.user_id = p_fa_user and r.kind = 'revlog' and not coalesce(r.deleted, false)
         and (to_timestamp((r.data->>'ts')::bigint / 1000.0) at time zone p_tz)::date = today.d),
    (select count(*)::int from public.fa_records r, today
       where r.user_id = p_fa_user and r.kind = 'card' and not coalesce(r.deleted, false)
         and coalesce((r.data->>'state')::int, 0) <> 0
         and not coalesce((r.data->>'suspended')::boolean, false)
         and coalesce((r.data->>'buriedDay')::int, -1) <> today.dnum
         and coalesce((r.data->>'dueDay')::int, 999999) <= today.dnum),
    (select max((r.data->>'ts')::bigint) from public.fa_records r
       where r.user_id = p_fa_user and r.kind = 'revlog' and not coalesce(r.deleted, false));
$$;
revoke all on function private.fa_study_status(uuid, text) from public, anon, authenticated;
grant execute on function private.fa_study_status(uuid, text) to service_role;

-- wrapper para o service_role chamar via RPC (schema private não é exposto na API)
create or replace function public.miri_fa_status_for(p_user uuid)
returns table (reviews_today int, due_left int, last_ts bigint, habit_id text, min_reviews int)
language sql stable security definer set search_path = '' as $$
  select s.reviews_today, s.due_left, s.last_ts, i.habit_id, i.min_reviews
  from public.miri_integrations i, lateral private.fa_study_status(i.fa_user_id, 'Europe/London') s
  where i.user_id = p_user and i.enabled;
$$;
revoke all on function public.miri_fa_status_for(uuid) from public, anon, authenticated;
grant execute on function public.miri_fa_status_for(uuid) to service_role;
