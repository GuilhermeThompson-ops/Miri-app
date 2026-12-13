-- Q3: teste de RLS. Rodar no SQL editor (ou execute_sql). Não grava nada: tudo dentro de uma transação desfeita.
-- 1) anon não lê nenhuma tabela miri_; 2) usuário logado que não é do Miri (ex.: aluna do frase a frase) não lê nada
--    e não consegue gravar; 3) ninguém fora do service_role lê segredos.
-- Resultado esperado: uma linha 'ok' por checagem; qualquer falha vira erro.
begin;
create temp table rls_result(check_name text, outcome text) on commit drop;
grant all on rls_result to anon, authenticated;

do $$
declare t text; n int; stranger uuid := gen_random_uuid();
begin
  -- anon
  perform set_config('role', 'anon', true);
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'miri\_%' loop
    begin
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then raise exception 'anon leu % linhas de %', n, t; end if;
    exception when insufficient_privilege then null; end;
  end loop;
  insert into rls_result values ('anon sem leitura', 'ok');

  -- usuário autenticado que não está na lista do Miri
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', stranger, 'role', 'authenticated')::text, true);
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'miri\_%' loop
    begin
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then raise exception 'estranho leu % linhas de %', n, t; end if;
    exception when insufficient_privilege then null; end;
  end loop;
  insert into rls_result values ('autenticado de fora sem leitura', 'ok');

  begin
    insert into public.miri_habits(id, name, days) values ('rls-test', 'x', '{1}');
    raise exception 'estranho conseguiu gravar em miri_habits';
  exception when insufficient_privilege or check_violation then null;
    when others then if sqlerrm like '%row-level security%' then null; else raise; end if;
  end;
  insert into rls_result values ('autenticado de fora sem escrita', 'ok');

  begin
    perform public.miri_get_secret('miri_cron_secret');
    raise exception 'autenticado leu segredo';
  exception when insufficient_privilege then null; end;
  insert into rls_result values ('segredos fechados', 'ok');

  perform set_config('role', 'postgres', true);
end $$;

select * from rls_result;
rollback;
