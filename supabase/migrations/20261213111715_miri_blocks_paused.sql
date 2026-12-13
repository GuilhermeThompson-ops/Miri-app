alter table public.miri_routine_blocks add column if not exists paused boolean not null default false;
