-- Aplicada em 11/12/2026 no projeto Supabase (migration miri_ai_doll_lines).
-- Falas da boneca com IA: tarefa privada (nunca vai para a IA) e cota diária por usuária.
alter table public.miri_habits add column if not exists private boolean not null default false;
alter table public.miri_routine_blocks add column if not exists private boolean not null default false;
alter table public.miri_appointments add column if not exists private boolean not null default false;

create table if not exists private.miri_ai_usage (
  user_id uuid not null,
  day date not null,
  calls int not null default 0,
  primary key (user_id, day)
);
revoke all on private.miri_ai_usage from public, anon, authenticated;

create or replace function public.miri_ai_take_quota(p_max int default 12)
returns boolean language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_day date := (now() at time zone 'Europe/London')::date;
  v_calls int;
begin
  if v_uid is null or not private.is_miri_user() then return false; end if;
  insert into private.miri_ai_usage as u (user_id, day, calls) values (v_uid, v_day, 1)
  on conflict (user_id, day) do update set calls = u.calls + 1
  returning calls into v_calls;
  return v_calls <= least(greatest(p_max, 1), 24);
end;
$$;
revoke all on function public.miri_ai_take_quota(int) from public, anon;
grant execute on function public.miri_ai_take_quota(int) to authenticated;
