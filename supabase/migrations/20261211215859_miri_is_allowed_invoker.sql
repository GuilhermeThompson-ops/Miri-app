create or replace function public.miri_is_allowed() returns boolean
language sql stable security invoker set search_path = '' as $$ select private.is_miri_user(); $$;
