-- Produtor dono de cada gleba (pedido de 08/12/2026).
--
-- STATUS: JÁ APLICADA em nlohzfcaybxxtcdknevm em 2026-12-08 (aprovação do Victor),
-- registrada como versão 20261208110819, nome produtores_glebas.
-- NÃO REAPLICAR. Mudanças vão em migration nova. O conteúdo aplicado é este
-- arquivo sem os comentários (escrita em 2026-12-08 como 20261208120000_…).
-- O bloco DESFAZER no fim continua valendo; rodar só com aprovação.
-- Os dados (os 6 produtores e o produtor de cada gleba) foram em SQL separado,
-- também APLICADO em 2026-12-08:
-- entregas/2026-12-08-produtores-estoque/preenchimento-produtores.sql.
--
-- Regra do cliente: o número do código da gleba define o produtor (32A, 32B e
-- 32.C são da mesma pessoa). Exceção: Santa Rita 3 (3.A–3.C, Milho Verão 26/27)
-- é do Ronivaldo. O vínculo fica na gleba e é editável na tela de Produção.
--
-- A tela também funciona sem esta migration: sem a tabela, a consulta de
-- produtores volta com erro e a tela segue sem a coluna Produtor e sem o filtro.
--
-- Nota: `vw_producao_glebas` usa `g.*`, que o Postgres expande ao criar a view.
-- A coluna nova NÃO entra na view; a API lê `producao_glebas.produtor_id` à parte.
-- A view fica como está, de propósito (recriar mexe em quem depende dela).

-- 1. Produtores ------------------------------------------------------------

create table if not exists public.produtores (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  -- matrícula do produtor na CAPAL: liga compras e posições do coletor
  matricula_capal text unique check (matricula_capal ~ '^[0-9]{1,10}$'),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.produtores is
  'Produtores donos das glebas. matricula_capal liga as compras da CAPAL (capal_contas.matricula).';

drop trigger if exists set_updated_at on public.produtores;
create trigger set_updated_at before update on public.produtores
  for each row execute function public.tg_set_updated_at();

-- RLS: só usuário logado com perfil ativo (regra do AGENTS.md, padrão da 20261207150207)
alter table public.produtores enable row level security;
revoke all on public.produtores from anon, public;
grant select, insert, update, delete on public.produtores to authenticated;
grant all on public.produtores to service_role;

drop policy if exists produtores_ativo on public.produtores;
create policy produtores_ativo on public.produtores
  for all to authenticated
  using ((select public.usuario_ativo()))
  with check ((select public.usuario_ativo()));

-- 2. Produtor da gleba -----------------------------------------------------
-- Opcional: gleba sem produtor continua valendo (aparece em "Sem produtor").
-- Apagar um produtor solta as glebas dele, não apaga a gleba.

alter table public.producao_glebas
  add column if not exists produtor_id uuid references public.produtores(id) on delete set null;

create index if not exists producao_glebas_produtor_idx on public.producao_glebas (produtor_id);

comment on column public.producao_glebas.produtor_id is
  'Dono da gleba. Regra: o número do código define o produtor (exceção: Santa Rita 3 é do Ronivaldo).';

-- DESFAZER (na ordem; apaga o vínculo das glebas e o cadastro de produtores):
-- drop index if exists public.producao_glebas_produtor_idx;
-- alter table public.producao_glebas drop column if exists produtor_id;
-- drop table if exists public.produtores;
