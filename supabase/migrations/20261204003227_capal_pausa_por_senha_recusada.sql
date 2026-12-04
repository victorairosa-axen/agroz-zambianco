-- Conta CAPAL pausada quando a CAPAL recusa a senha (achado 13 da revisão do ZamRev).
--
-- STATUS: JÁ APLICADA em nlohzfcaybxxtcdknevm em 2026-12-03 (aprovação do Victor),
-- registrada como versão 20261204003227, nome capal_pausa_por_senha_recusada.
-- NÃO REAPLICAR. Mudanças vão em migration nova. O conteúdo aplicado é este
-- arquivo sem os comentários (escrita em 2026-12-03 como
-- 20261203130000_capal_pausa_por_senha_recusada.sql).
--
-- Repetir a senha errada todo dia pode bloquear o acesso do cooperado na CAPAL.
-- Quando o login responde "usuário ou senha recusados", o coletor manda isso no lote;
-- o app conta a recusa e pausa a conta. O coletor pula contas pausadas (a rotina
-- avisa com código de saída 1). A pausa sai sozinha quando:
--   * a senha é digitada de novo em Ajustes (gatilho abaixo), ou
--   * o "Testar acesso" passa (rota /api/capal/coletor/teste, service role).

alter table public.capal_contas
  add column if not exists recusas_login integer not null default 0,
  add column if not exists pausada_por_login_em timestamptz;

comment on column public.capal_contas.recusas_login is
  'Recusas de senha seguidas na coleta. Zera com senha nova ou teste de acesso ok.';
comment on column public.capal_contas.pausada_por_login_em is
  'Quando a coleta pausou a conta por senha recusada. Nulo = coleta liberada.';

-- senha nova (ou removida) tira a pausa
create or replace function public.capal_contas_senha_nova()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.senha_cifrada is distinct from old.senha_cifrada then
    new.recusas_login := 0;
    new.pausada_por_login_em := null;
  end if;
  return new;
end $$;

revoke execute on function public.capal_contas_senha_nova() from public, anon, authenticated;

drop trigger if exists trg_capal_contas_senha_nova on public.capal_contas;
create trigger trg_capal_contas_senha_nova
  before update on public.capal_contas
  for each row execute function public.capal_contas_senha_nova();

-- a tela vê a pausa; só a service role grava (o grant de update do usuário não inclui as colunas)
grant select (recusas_login, pausada_por_login_em) on public.capal_contas to authenticated;

-- a view das telas ganha as duas colunas no fim (create or replace só pode acrescentar no fim)
create or replace view public.vw_capal_status
with (security_invoker = true) as
select
  c.matricula,
  c.titular,
  c.usuario,
  c.ativa,
  c.tem_senha,
  c.chave_id,
  c.conta_id,
  c.teste_solicitado_em,
  c.ultimo_teste_em,
  c.ultimo_teste_ok,
  c.ultimo_teste_erro,
  u.status          as ultima_status,
  u.iniciada_em     as ultima_iniciada_em,
  u.concluida_em    as ultima_concluida_em,
  u.erro            as ultima_erro,
  u.erros_por_tipo  as ultima_erros_por_tipo,
  u.resumo          as ultima_resumo,
  b.concluida_em    as ultima_boa_em,
  c.recusas_login,
  c.pausada_por_login_em
from public.capal_contas c
left join lateral (
  select * from public.capal_coletas z where z.matricula = c.matricula order by z.iniciada_em desc limit 1
) u on true
left join lateral (
  select z.concluida_em from public.capal_coletas z
  where z.matricula = c.matricula and z.status in ('concluida', 'parcial')
  order by z.iniciada_em desc limit 1
) b on true;

-- ---------------------------------------------------------------------------
-- DESFAZER (com aprovação; antes, voltar o código que lê estas colunas: as rotas
-- do coletor e a tela Ajustes dão erro sem elas). Devolve a view e os grants de
-- 20261203093901_capal_coleta.sql. `create or replace view` não tira colunas, por
-- isso a view é apagada e recriada.
--
-- begin;
-- drop trigger if exists trg_capal_contas_senha_nova on public.capal_contas;
-- drop function if exists public.capal_contas_senha_nova();
-- drop view if exists public.vw_capal_status;
-- create view public.vw_capal_status
-- with (security_invoker = true) as
-- select
--   c.matricula, c.titular, c.usuario, c.ativa, c.tem_senha, c.chave_id, c.conta_id,
--   c.teste_solicitado_em, c.ultimo_teste_em, c.ultimo_teste_ok, c.ultimo_teste_erro,
--   u.status          as ultima_status,
--   u.iniciada_em     as ultima_iniciada_em,
--   u.concluida_em    as ultima_concluida_em,
--   u.erro            as ultima_erro,
--   u.erros_por_tipo  as ultima_erros_por_tipo,
--   u.resumo          as ultima_resumo,
--   b.concluida_em    as ultima_boa_em
-- from public.capal_contas c
-- left join lateral (
--   select * from public.capal_coletas z where z.matricula = c.matricula order by z.iniciada_em desc limit 1
-- ) u on true
-- left join lateral (
--   select z.concluida_em from public.capal_coletas z
--   where z.matricula = c.matricula and z.status in ('concluida', 'parcial')
--   order by z.iniciada_em desc limit 1
-- ) b on true;
-- revoke all on public.vw_capal_status from anon, authenticated;
-- grant select on public.vw_capal_status to service_role, authenticated;
-- revoke select (recusas_login, pausada_por_login_em) on public.capal_contas from authenticated;
-- alter table public.capal_contas drop column if exists pausada_por_login_em,
--   drop column if exists recusas_login;
-- commit;
