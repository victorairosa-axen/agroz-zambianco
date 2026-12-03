-- RLS: o banco deixa de aceitar a chave pública sozinha.
--
-- STATUS: escrita em 2026-12-02 (como 20261202100000_…), revista em 2026-12-03,
-- NÃO APLICADA. Aplicar só com aprovação do Victor. Decisão do Victor (2026-12-03):
-- aplicar ANTES da primeira carga da CAPAL. O nome leva a data de 2026-12-03 para
-- ficar depois da migration CAPAL já aplicada (20261203093901); ao aplicar, alinhar
-- o nome do arquivo à versão que o banco registrar.
--
-- Hoje quase todas as tabelas têm políticas `full_access_*` "for all to anon,
-- authenticated using (true)". Como a chave pública está no app (é pública por
-- desenho), qualquer pessoa lê e grava o financeiro pela API REST do Supabase,
-- sem passar pelo app. Esta migration:
--   1. guarda as políticas que valem para `anon`/`public` e os privilégios de
--      tabela do `anon` (para o desfazer ser exato);
--   2. recria cada política de `anon`/`public` para `authenticated` — mesma regra,
--      mesmo nome (avisa por NOTICE as que eram só do `anon`);
--   3. tira do `anon` todo privilégio em tabelas, views e sequências do `public`;
--   4. confere, no fim, que sobrou nada para o `anon` e que as tabelas CAPAL e
--      `perfis` estão com RLS ligado; se não, a migration inteira é desfeita.
--
-- Cobertura (pedido do Victor, 2026-12-03):
--   * CAPAL (`capal_contas`, `capal_coletas`, `capal_documentos`, `capal_posicoes`,
--     `vw_capal_status`): já nasceram fechadas ao `anon`; aqui o fechamento é
--     reforçado e conferido. Os grants por coluna do `authenticated` não mudam.
--   * `perfis` (gatilho `handle_new_user`): `perfis_select` passa de
--     "anon, authenticated" para `authenticated`. O gatilho roda como dono da
--     função (security definer) e não depende do `anon`. As políticas de escrita
--     (`perfis_admin_*`) já eram só `authenticated`.
--   * `extrato_lancamentos` e `titulos_financeiros`, onde a coleta CAPAL grava.
--
-- Pré-requisitos (nessa ordem):
--   1. Código com login publicado (tela /login, rotas /api/* exigindo sessão,
--      getSupabase usando o token do usuário quando não há service role) e o
--      login conferido no ar, inclusive /API/... (achado 1 do ZamRev).
--   2. Pelo menos um usuário `admin` ativo em `perfis` conseguindo entrar.
--   3. Secret SERVICE_ROLE_KEY configurado no Lovable (rotas dos coletores
--      /api/nfe/sincronizar e /api/capal/* usam a service role, porque não têm
--      usuário logado).
--   4. Nenhuma tela usa o Supabase direto do navegador sem sessão (conferido no
--      código em 2026-12-02: só o login usa).
--   5. Nenhum outro sistema usa este banco com a chave pública (as migrations
--      `crm_*` de 2026-10-15 no banco sugerem outro sistema; conferir antes).
--
-- O que NÃO muda: Edge Functions (usam a service role: tratar à parte, ver
-- entregas\2026-12-03-correcoes-revisao), storage, funções (EXECUTE vem do
-- PUBLIC; as de autorização já não executam para o anon).
--
-- Tabela nova criada depois disto pelo editor do Lovable costuma vir com
-- `grant … to anon` e política `full_access` para `anon`: nasce aberta. A regra
-- para não fazer isso está no AGENTS.md.

create table if not exists public._backup_politicas_20261203 as
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check, now() as copiada_em
from pg_policies
where schemaname = 'public' and ('anon' = any (roles) or 'public' = any (roles));

create table if not exists public._backup_privilegios_anon_20261203 as
select c.relname as objeto, c.relkind as tipo, a.privilege_type as privilegio, now() as copiada_em
from pg_class c
join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
cross join lateral aclexplode(c.relacl) a
where a.grantee = (select oid from pg_roles where rolname = 'anon')
  and c.relkind in ('r', 'v', 'm', 'p', 'f', 'S');

alter table public._backup_politicas_20261203 enable row level security;
alter table public._backup_privilegios_anon_20261203 enable row level security;
revoke all on public._backup_politicas_20261203, public._backup_privilegios_anon_20261203
  from anon, authenticated;

do $$
declare
  p record;
  papeis text;
begin
  for p in
    select * from pg_policies
    where schemaname = 'public' and ('anon' = any (roles) or 'public' = any (roles))
  loop
    select coalesce(string_agg(quote_ident(r), ', '), 'authenticated')
      into papeis
      from unnest(p.roles) as r
     where r not in ('anon', 'public');
    if papeis not like '%authenticated%' then
      papeis := papeis || ', authenticated';
    end if;
    if not ('authenticated' = any (p.roles)) and not ('public' = any (p.roles)) then
      raise notice 'política só do anon passa a valer para authenticated: %.% (%)',
        p.tablename, p.policyname, p.cmd;
    end if;

    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    execute format(
      'create policy %I on %I.%I as %s for %s to %s %s %s',
      p.policyname, p.schemaname, p.tablename, p.permissive, p.cmd, papeis,
      case when p.qual is not null then 'using (' || p.qual || ')' else '' end,
      case when p.with_check is not null then 'with check (' || p.with_check || ')' else '' end
    );
  end loop;
end $$;

-- Sem política, o anon já não vê nada; tirar os privilégios fecha também as
-- tabelas sem RLS, as views e as sequências.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- reforço explícito nas tabelas da CAPAL e de perfis (já fechadas ao anon)
revoke all on public.capal_contas, public.capal_coletas, public.capal_documentos,
  public.capal_posicoes, public.vw_capal_status, public.perfis from anon;
alter table public.perfis enable row level security;
alter table public.capal_contas enable row level security;
alter table public.capal_coletas enable row level security;
alter table public.capal_documentos enable row level security;
alter table public.capal_posicoes enable row level security;

-- Autoconferência: se algo ficou aberto ao anon, a migration falha e nada muda.
do $$
declare
  sobra text;
begin
  select string_agg(tablename || '.' || policyname, ', ') into sobra
    from pg_policies
   where schemaname = 'public' and ('anon' = any (roles) or 'public' = any (roles));
  if sobra is not null then
    raise exception 'ainda há política para anon/public: %', sobra;
  end if;

  select string_agg(c.relname, ', ') into sobra
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    cross join lateral aclexplode(c.relacl) a
   where a.grantee = (select oid from pg_roles where rolname = 'anon')
     and c.relkind in ('r', 'v', 'm', 'p', 'f', 'S');
  if sobra is not null then
    raise exception 'o anon ainda tem privilégio em: %', sobra;
  end if;

  select string_agg(c.relname, ', ') into sobra
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
   where c.relname in ('perfis', 'capal_contas', 'capal_coletas', 'capal_documentos', 'capal_posicoes')
     and not c.relrowsecurity;
  if sobra is not null then
    raise exception 'tabela sem RLS: %', sobra;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- DESFAZER (rodar manualmente, com aprovação). Devolve ao anon exatamente as
-- políticas e os privilégios que ele tinha (as tabelas CAPAL, que nunca foram
-- do anon, continuam fechadas):
--
-- do $$
-- declare b record;
-- begin
--   for b in select * from public._backup_politicas_20261203 loop
--     execute format('drop policy if exists %I on %I.%I', b.policyname, b.schemaname, b.tablename);
--     execute format('create policy %I on %I.%I as %s for %s to %s %s %s',
--       b.policyname, b.schemaname, b.tablename, b.permissive, b.cmd,
--       (select string_agg(quote_ident(r), ', ') from unnest(b.roles) r),
--       case when b.qual is not null then 'using (' || b.qual || ')' else '' end,
--       case when b.with_check is not null then 'with check (' || b.with_check || ')' else '' end);
--   end loop;
--   for b in select * from public._backup_privilegios_anon_20261203 loop
--     execute format('grant %s on %s public.%I to anon', b.privilegio,
--       case when b.tipo = 'S' then 'sequence' else 'table' end, b.objeto);
--   end loop;
-- end $$;
-- alter default privileges in schema public grant all on tables to anon;
-- alter default privileges in schema public grant all on sequences to anon;
-- drop table public._backup_politicas_20261203, public._backup_privilegios_anon_20261203;
