-- RLS: o banco só atende usuário logado COM perfil ativo.
--
-- STATUS: escrita em 2026-12-02 (como 20261202100000_…), revista em 2026-12-03
-- (2ª revisão do ZamRev: R2 e R8; depois, a decisão do Victor de 2026-12-03 que
-- tira o D8: sem papéis nos dados), NÃO APLICADA. Aplicar só
-- com aprovação do Victor, ANTES da primeira carga da CAPAL, numa transação só
-- (há begin/commit no arquivo; se a ferramenta já abre uma transação, tirar as
-- duas linhas). Ao aplicar, alinhar o nome do arquivo à versão que o banco
-- registrar. Se falhar no meio, nada muda, mas a sessão fica com a transação
-- abortada até um `rollback` (ou até fechar a sessão): rodar `rollback;` antes de
-- qualquer outro comando.
--
-- Hoje quase todas as tabelas têm políticas `full_access_*` "for all to anon,
-- authenticated using (true)". A chave pública está no app (é pública por
-- desenho), então qualquer pessoa lê e grava o financeiro pela API do Supabase.
-- E "authenticated pode tudo" também não basta: uma conta do Auth com perfil
-- desativado continuaria lendo e gravando por fora do app (R2 do ZamRev).
--
-- Esta migration:
--   1. cria `public.usuario_ativo()` (security definer, estável): há perfil ativo
--      para auth.uid()?
--   2. guarda todas as políticas do schema public, os privilégios do `anon` e do
--      PUBLIC, as tabelas em que liga o RLS e as views que passa a "invoker" (para
--      o desfazer ser exato);
--   3. liga o RLS nas tabelas que não tinham (fora as de extensão);
--   4. troca cada política "liberada" (permissiva, using/with check true ou vazio)
--      de anon, public ou authenticated por UMA política só para authenticated,
--      com o mesmo comando (all, select…), que exige perfil ativo para ler,
--      gravar, alterar e apagar: `<tabela>_ativo` (ou `<tabela>_ativo_<comando>`
--      quando a original era de um comando só). Não há papel nos dados;
--   5. políticas com regra própria ficam, só trocando anon/public por
--      authenticated (NOTICE quando eram só do anon). Exceção: as de
--      `capal_contas` por papel (gravar, alterar, remover) viram a mesma regra
--      de perfil ativo. Em `perfis`, alterar e apagar continuam só de admin
--      (perfis_admin_*, `eh_admin()`); ninguém insere (o gatilho insere como
--      dono);
--   6. views passam a `security_invoker` (senão a view lê como dona e passa por
--      cima do RLS); a da CAPAL já era;
--   7. tira do `anon` e do PUBLIC todo privilégio em tabelas, views e sequências;
--   8. confere no fim e, se algo ficou aberto, desfaz tudo (exceção).
--
-- Cobertura pedida pelo Victor (2026-12-03): tabelas CAPAL (`capal_contas`,
-- `capal_coletas`, `capal_documentos`, `capal_posicoes`, `vw_capal_status`) e
-- `perfis` (gatilho `handle_new_user`, que roda como dono e não depende disto).
-- Em `perfis`, ler exige perfil ativo (o inativo já recebe 403 do app); as
-- escritas continuam só de admin (perfis_admin_*). Em `capal_contas`, todo perfil
-- ativo grava e remove, e a senha cifrada continua ilegível: o `select` de
-- authenticated é só por coluna e não inclui `senha_cifrada` (migration
-- 20261203093901; conferido no fim).
--
-- A mesma regra está nas rotas do app (src/start.ts: perfil ativo; gestão de
-- usuários só de admin em /api/usuarios). A service role (coletores, gestão de
-- usuários) não passa por RLS.
--
-- Pré-requisitos (nessa ordem):
--   1. Cadastro público e login anônimo desligados no Supabase Auth.
--   2. Código com login publicado e conferido no ar, já com a correção do R12
--      (a limpeza interna confere que apagou, `apagarConferido`): sem ela, um
--      delete recusado pelo banco apagaria zero linhas sem erro e duplicaria
--      previsão e estoque.
--   3. Pelo menos um `admin` ativo em `perfis` conseguindo entrar.
--   4. Secret SERVICE_ROLE_KEY no Lovable (coletores CAPAL e NF-e).
--   5. Nenhum outro sistema usa este banco com a chave pública (conferir quem
--      usa as tabelas `crm_*`).
--
-- Não cobre (ler no passo 2 da ordem): storage (bucket `manutencao-anexos`),
-- funções chamáveis por RPC criadas fora do repositório, views materializadas
-- (avisadas por NOTICE).
--
-- Tabela nova criada depois disto pelo editor do Lovable costuma vir com
-- `grant … to anon` e política `full_access` para `anon`: nasce aberta. A regra
-- para não fazer isso está no AGENTS.md.

begin;

create or replace function public.usuario_ativo()
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select exists (select 1 from public.perfis where id = auth.uid() and ativo) $$;

revoke execute on function public.usuario_ativo() from public, anon;
grant execute on function public.usuario_ativo() to authenticated;
comment on function public.usuario_ativo() is
  'RLS: há perfil ATIVO para o usuário da sessão? Desativar o perfil tira o acesso ao banco.';

-- objeto que pertence a uma extensão (ex.: PostGIS) não é mexido nem conferido
create or replace function public._de_extensao_20261203(objeto oid)
returns boolean
language sql
stable
set search_path = pg_catalog
as $$
  select exists (
    select 1 from pg_depend d
    where d.classid = 'pg_class'::regclass and d.objid = objeto and d.deptype = 'e'
  )
$$;
revoke execute on function public._de_extensao_20261203(oid) from public, anon, authenticated;

-- backups (o desfazer usa estas tabelas; "if not exists": repetir não sobrescreve)
create table if not exists public._backup_politicas_20261203 as
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check, now() as copiada_em
from pg_policies
where schemaname = 'public' and tablename not like '\_backup\_%';

create table if not exists public._backup_privilegios_anon_20261203 as
select c.relname as objeto, c.relkind as tipo, a.privilege_type as privilegio,
       case when a.grantee = 0 then 'public' else 'anon' end as papel, now() as copiada_em
from pg_class c
join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
cross join lateral aclexplode(c.relacl) a
where (a.grantee = (select oid from pg_roles where rolname = 'anon') or a.grantee = 0)
  and c.relkind in ('r', 'v', 'm', 'p', 'f', 'S')
  and not public._de_extensao_20261203(c.oid);

create table if not exists public._backup_rls_ligado_20261203 (tabela text primary key);
create table if not exists public._backup_views_invoker_20261203 (visao text primary key);

alter table public._backup_politicas_20261203 enable row level security;
alter table public._backup_privilegios_anon_20261203 enable row level security;
alter table public._backup_rls_ligado_20261203 enable row level security;
alter table public._backup_views_invoker_20261203 enable row level security;
revoke all on public._backup_politicas_20261203, public._backup_privilegios_anon_20261203,
  public._backup_rls_ligado_20261203, public._backup_views_invoker_20261203
  from anon, authenticated;

do $$
declare
  t record;
  p record;
  papeis text;
  ativo constant text := '(select public.usuario_ativo())';
  nome text;
begin
  -- 3. RLS em toda tabela do public (fora as de extensão)
  for t in
    select c2.relname
    from pg_class c2
    join pg_namespace n on n.oid = c2.relnamespace and n.nspname = 'public'
    where c2.relkind in ('r', 'p')
      and not c2.relrowsecurity
      and c2.relname not like '\_backup\_%'
      and not public._de_extensao_20261203(c2.oid)
  loop
    execute format('alter table public.%I enable row level security', t.relname);
    insert into public._backup_rls_ligado_20261203 (tabela) values (t.relname) on conflict do nothing;
    -- sem política nada passaria; recebe a regra de perfil ativo no passo 4
    execute format('create policy %I on public.%I for all to authenticated using (true) with check (true)',
      'rls_novo_' || t.relname, t.relname);
    raise notice 'RLS ligado em % (recebe a regra de perfil ativo)', t.relname;
  end loop;

  -- 4 e 5. políticas
  for p in
    select * from pg_policies
    where schemaname = 'public'
      and tablename not like '\_backup\_%'
      and (roles && array['anon', 'public', 'authenticated']::name[])
  loop
    if p.permissive = 'PERMISSIVE'
       and coalesce(p.qual, 'true') = 'true'
       and coalesce(p.with_check, 'true') = 'true' then
      -- liberada: vira UMA política de perfil ativo, com o mesmo comando
      if not ('authenticated' = any (p.roles)) and not ('public' = any (p.roles)) then
        raise notice 'política só do anon passa à regra de perfil ativo: %.% (%)', p.tablename, p.policyname, p.cmd;
      end if;
      execute format('drop policy %I on public.%I', p.policyname, p.tablename);
      nome := p.tablename || '_ativo' || case when p.cmd = 'ALL' then '' else '_' || lower(p.cmd) end;
      execute format('drop policy if exists %I on public.%I', nome, p.tablename);
      execute format('create policy %I on public.%I for %s to authenticated %s %s',
        nome, p.tablename, p.cmd,
        case when p.cmd = 'INSERT' then '' else 'using (' || ativo || ')' end,
        case when p.cmd in ('SELECT', 'DELETE') then '' else 'with check (' || ativo || ')' end);
    elsif p.roles && array['anon', 'public']::name[] then
      -- regra própria: mesma regra, só para authenticated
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
    end if;
  end loop;

  -- 5b. capal_contas: as regras por papel viram a de perfil ativo (sem papéis).
  -- O select continua por coluna, sem `senha_cifrada` (grant da 093901).
  for p in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'capal_contas'
      and cmd in ('INSERT', 'UPDATE', 'DELETE')
  loop
    execute format('drop policy %I on public.capal_contas', p.policyname);
  end loop;
  execute format('create policy capal_contas_ativo_insert on public.capal_contas for insert to authenticated with check (%s)', ativo);
  execute format('create policy capal_contas_ativo_update on public.capal_contas for update to authenticated using (%s) with check (%s)', ativo, ativo);
  execute format('create policy capal_contas_ativo_delete on public.capal_contas for delete to authenticated using (%s)', ativo);

  -- 6. views leem como quem chama (senão passam por cima do RLS)
  for t in
    select c2.relname
    from pg_class c2
    join pg_namespace n on n.oid = c2.relnamespace and n.nspname = 'public'
    where c2.relkind = 'v'
      and not exists (
        select 1 from unnest(c2.reloptions) o where o ~* '^security_invoker=(true|on|1|yes)$'
      )
      and not public._de_extensao_20261203(c2.oid)
  loop
    execute format('alter view public.%I set (security_invoker = true)', t.relname);
    insert into public._backup_views_invoker_20261203 (visao) values (t.relname) on conflict do nothing;
    raise notice 'view % passa a security_invoker', t.relname;
  end loop;

  for t in
    select c2.relname from pg_class c2
    join pg_namespace n on n.oid = c2.relnamespace and n.nspname = 'public'
    where c2.relkind = 'm'
  loop
    raise notice 'view materializada % não tem RLS: conferir quem lê', t.relname;
  end loop;
end $$;

-- 7. sem o anon e sem o PUBLIC em tabelas, views e sequências
revoke all on all tables in schema public from anon, public;
revoke all on all sequences in schema public from anon, public;
alter default privileges in schema public revoke all on tables from anon, public;
alter default privileges in schema public revoke all on sequences from anon, public;

-- reforço explícito nas tabelas da CAPAL e de perfis (já fechadas ao anon)
revoke all on public.capal_contas, public.capal_coletas, public.capal_documentos,
  public.capal_posicoes, public.vw_capal_status, public.perfis from anon;
alter table public.perfis enable row level security;
alter table public.capal_contas enable row level security;
alter table public.capal_coletas enable row level security;
alter table public.capal_documentos enable row level security;
alter table public.capal_posicoes enable row level security;

-- 8. autoconferência: se algo ficou aberto, a migration falha e nada muda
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

  select string_agg(tablename || '.' || policyname, ', ') into sobra
    from pg_policies
   where schemaname = 'public'
     and tablename not like '\_backup\_%'
     and permissive = 'PERMISSIVE'
     and coalesce(qual, 'true') = 'true'
     and coalesce(with_check, 'true') = 'true';
  if sobra is not null then
    raise exception 'ainda há política liberada, sem perfil ativo: %', sobra;
  end if;

  -- sem papéis nos dados: só `perfis` (gestão de usuários) olha o papel
  select string_agg(tablename || '.' || policyname, ', ') into sobra
    from pg_policies
   where schemaname = 'public'
     and tablename not like '\_backup\_%'
     and tablename <> 'perfis'
     and (coalesce(qual, '') ~ '(papel_usuario_atual|eh_admin)'
          or coalesce(with_check, '') ~ '(papel_usuario_atual|eh_admin)');
  if sobra is not null then
    raise exception 'ainda há política por papel fora de perfis: %', sobra;
  end if;

  -- perfis: ninguém insere; alterar e apagar só admin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'perfis' and cmd in ('INSERT', 'ALL')) then
    raise exception 'perfis ganhou política de inserir ou de tudo';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'perfis'
              and cmd in ('UPDATE', 'DELETE') and coalesce(qual, '') !~ 'eh_admin') then
    raise exception 'perfis: alterar ou apagar sem eh_admin()';
  end if;

  -- a senha cifrada da CAPAL continua ilegível para o usuário do app
  if has_column_privilege('authenticated', 'public.capal_contas', 'senha_cifrada', 'SELECT') then
    raise exception 'authenticated consegue ler capal_contas.senha_cifrada';
  end if;

  select string_agg(c.relname, ', ') into sobra
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    cross join lateral aclexplode(c.relacl) a
   where (a.grantee = (select oid from pg_roles where rolname = 'anon') or a.grantee = 0)
     and c.relkind in ('r', 'v', 'm', 'p', 'f', 'S')
     and not public._de_extensao_20261203(c.oid);
  if sobra is not null then
    raise exception 'o anon ou o PUBLIC ainda têm privilégio em: %', sobra;
  end if;

  select string_agg(c.relname, ', ') into sobra
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
   where c.relkind in ('r', 'p')
     and not c.relrowsecurity
     and not public._de_extensao_20261203(c.oid);
  if sobra is not null then
    raise exception 'tabela sem RLS: %', sobra;
  end if;

  select string_agg(c.relname, ', ') into sobra
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
   where c.relkind = 'v'
     and not exists (
       select 1 from unnest(c.reloptions) o where o ~* '^security_invoker=(true|on|1|yes)$'
     )
     and not public._de_extensao_20261203(c.oid);
  if sobra is not null then
    raise exception 'view sem security_invoker: %', sobra;
  end if;
end $$;

-- a função auxiliar só serve a esta migration (R21 do ZamRev)
drop function public._de_extensao_20261203(oid);

commit;

-- ---------------------------------------------------------------------------
-- DESFAZER (rodar manualmente, com aprovação). Volta ao estado guardado:
-- políticas, privilégios do anon e do PUBLIC, RLS e views. As tabelas CAPAL,
-- que nunca foram do anon, continuam fechadas.
--
-- begin;
-- do $$
-- declare b record; t text;
-- begin
--   -- tira as políticas atuais das tabelas que tinham política ou ganharam RLS
--   for b in select p.tablename, p.policyname from pg_policies p
--            where p.schemaname = 'public'
--              and (p.tablename in (select tablename from public._backup_politicas_20261203)
--                   or p.tablename in (select tabela from public._backup_rls_ligado_20261203)) loop
--     execute format('drop policy %I on public.%I', b.policyname, b.tablename);
--   end loop;
--   -- recria as políticas guardadas
--   for b in select * from public._backup_politicas_20261203 loop
--     execute format('create policy %I on %I.%I as %s for %s to %s %s %s',
--       b.policyname, b.schemaname, b.tablename, b.permissive, b.cmd,
--       (select string_agg(quote_ident(r), ', ') from unnest(b.roles) r),
--       case when b.qual is not null then 'using (' || b.qual || ')' else '' end,
--       case when b.with_check is not null then 'with check (' || b.with_check || ')' else '' end);
--   end loop;
--   for t in select tabela from public._backup_rls_ligado_20261203 loop
--     execute format('alter table public.%I disable row level security', t);
--   end loop;
--   for t in select visao from public._backup_views_invoker_20261203 loop
--     execute format('alter view public.%I reset (security_invoker)', t);
--   end loop;
--   for b in select * from public._backup_privilegios_anon_20261203 loop
--     execute format('grant %s on %s public.%I to %s', b.privilegio,
--       case when b.tipo = 'S' then 'sequence' else 'table' end, b.objeto, b.papel);
--   end loop;
-- end $$;
-- alter default privileges in schema public grant all on tables to anon;
-- alter default privileges in schema public grant all on sequences to anon;
-- drop function if exists public.usuario_ativo();
-- drop function if exists public._de_extensao_20261203(oid);
-- drop table public._backup_politicas_20261203, public._backup_privilegios_anon_20261203,
--   public._backup_rls_ligado_20261203, public._backup_views_invoker_20261203;
-- commit;
