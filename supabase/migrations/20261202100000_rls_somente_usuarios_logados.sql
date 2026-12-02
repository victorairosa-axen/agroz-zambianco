-- RLS: o banco deixa de aceitar a chave pública sozinha.
--
-- STATUS: escrita em 2026-12-02, NÃO APLICADA. Aplicar só com aprovação do Victor
-- e depois de cumprir os pré-requisitos abaixo.
--
-- Hoje quase todas as tabelas têm políticas `full_access_*` "for all to anon,
-- authenticated using (true)". Como a chave pública está no app (é pública por
-- desenho), qualquer pessoa lê e grava o financeiro pela API REST do Supabase,
-- sem passar pelo app. Esta migration recria cada política que vale para
-- `anon` (ou `public`) trocando o papel por `authenticated` — mesma regra,
-- mesmo nome — e tira os privilégios de tabela do `anon`.
--
-- Pré-requisitos (nessa ordem):
--   1. Código com login publicado (tela /login, rotas /api/* exigindo sessão,
--      getSupabase usando o token do usuário quando não há service role).
--   2. Pelo menos um usuário `admin` ativo em `perfis` conseguindo entrar.
--   3. Secret SERVICE_ROLE_KEY configurado no Lovable (rotas dos coletores
--      /api/nfe/sincronizar e /api/capal/* usam a service role, porque não têm
--      usuário logado).
--   4. Conferir que nenhuma tela usa o Supabase direto do navegador com a chave
--      pública sem sessão (conferido no código em 2026-12-02: só o login usa).
--
-- O que NÃO muda: Edge Functions (usam a service role), políticas que já eram
-- só `authenticated` (perfis_admin_*, manutencao_anexos), storage.
--
-- Desfazer: as políticas originais ficam copiadas em
-- `public._backup_politicas_20261202`; o bloco no fim deste arquivo (comentado)
-- as recria como eram.

create table if not exists public._backup_politicas_20261202 as
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check, now() as copiada_em
from pg_policies
where schemaname = 'public' and ('anon' = any (roles) or 'public' = any (roles));

alter table public._backup_politicas_20261202 enable row level security;
revoke all on public._backup_politicas_20261202 from anon, authenticated;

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
-- tabelas sem RLS e as views.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

-- ---------------------------------------------------------------------------
-- DESFAZER (rodar manualmente, com aprovação):
--
-- do $$
-- declare b record;
-- begin
--   for b in select * from public._backup_politicas_20261202 loop
--     execute format('drop policy if exists %I on %I.%I', b.policyname, b.schemaname, b.tablename);
--     execute format('create policy %I on %I.%I as %s for %s to %s %s %s',
--       b.policyname, b.schemaname, b.tablename, b.permissive, b.cmd,
--       (select string_agg(quote_ident(r), ', ') from unnest(b.roles) r),
--       case when b.qual is not null then 'using (' || b.qual || ')' else '' end,
--       case when b.with_check is not null then 'with check (' || b.with_check || ')' else '' end);
--   end loop;
-- end $$;
-- grant select, insert, update, delete on all tables in schema public to anon;
