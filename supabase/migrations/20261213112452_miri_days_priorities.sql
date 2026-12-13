-- Top 3 do dia (ids dos itens escolhidos por ela).
alter table public.miri_days add column if not exists priorities text[] not null default '{}';
alter table public.miri_days add constraint miri_days_prio_max check (coalesce(array_length(priorities, 1), 0) <= 3);
-- Light/Minimum da rotina dela foram pré-preenchidos por SQL à parte (dados dela não ficam no repositório).
