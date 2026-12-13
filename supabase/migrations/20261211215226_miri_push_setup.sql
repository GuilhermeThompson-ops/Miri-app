-- Segredos do push ficam no Supabase Vault. Os valores reais NÃO entram no repositório.
-- Para recriar: gerar par VAPID e um segredo aleatório e rodar vault.create_secret à mão.
-- select vault.create_secret('<VAPID_PRIVATE>','miri_vapid_private','Miri VAPID private key');
-- select vault.create_secret('<VAPID_PUBLIC>','miri_vapid_public','Miri VAPID public key');
-- select vault.create_secret('<CRON_SECRET>','miri_cron_secret','Miri cron header secret');

-- Só o service_role (Edge Function) lê os segredos do Miri.
create or replace function public.miri_get_secret(secret_name text)
returns text language sql security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = secret_name and name like 'miri\_%';
$$;
revoke all on function public.miri_get_secret(text) from public, anon, authenticated;
grant execute on function public.miri_get_secret(text) to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net;
