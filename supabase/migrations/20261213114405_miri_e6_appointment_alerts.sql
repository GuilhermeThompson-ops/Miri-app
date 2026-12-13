-- E6: aviso de compromisso com antecedência escolhida e aviso na véspera (provas)
alter table public.miri_appointments
  add column if not exists lead_min int not null default 60,
  add column if not exists eve boolean not null default false;
alter table public.miri_appointments
  add constraint miri_appointments_lead_min_chk check (lead_min between 0 and 1440);
