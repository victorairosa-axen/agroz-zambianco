-- Módulo de Produção — porte do repositório original zambianco-agro-az.
-- Já aplicada no Supabase nlohzfcaybxxtcdknevm (migrações 0005/0006 do original,
-- de 27/08/2026); versionada aqui como 0007 para manter o histórico completo.

-- =============================================================
-- ZAMBIANCO AGRO — Módulo de Produção
-- Migration 0005: safras de produção, glebas, aplicações (orçamento/preparo),
-- colheita (romaneios), frete e as views que ligam a produção ao Financeiro.
--
-- Espelha as planilhas CONTABILIDADE_<CULTURA>_SAFRA_<ANO>.xlsx:
--   RESUMO      -> producao_safras + producao_glebas
--   aba/gleba   -> producao_aplicacoes
--   COLHEITA.   -> producao_colheita
--   FRETE       -> producao_frete
-- =============================================================

-- Safra de produção -------------------------------------------
-- Uma planilha = uma safra. Culturas distintas do mesmo período
-- (milho, feijão, sorgo) são safras separadas, como o produtor já organiza.

create table if not exists public.producao_safras (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,                       -- 'SOJA 25/26', 'INVERNO 2026'
  descricao text,
  tipo text not null default 'verao' check (tipo in ('verao','inverno','safrinha')),
  cultura_principal text,
  ano_inicio integer,
  ano_fim integer,
  status text not null default 'planejamento'
    check (status in ('planejamento','em_andamento','finalizada')),
  safra_id uuid references public.safras(id),        -- ligação com o núcleo do ERP
  observacao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Gleba da safra (linha do RESUMO) ----------------------------

create table if not exists public.producao_glebas (
  id uuid primary key default gen_random_uuid(),
  producao_safra_id uuid not null references public.producao_safras(id) on delete cascade,
  codigo text not null,                              -- '1A', '26B', '6.1'
  imovel text not null,                              -- 'FAZ SANTA FÉ'
  talhao text,                                       -- '1 (REPRESA)'
  fazenda_id uuid references public.fazendas(id),
  talhao_id uuid references public.talhoes(id),
  area_ha numeric(12,4) not null default 0,
  area_alq numeric(12,4) not null default 0,
  especie text,
  cultivar text,
  proposito text check (proposito is null or proposito in ('CONSUMO','SEMENTE','COBERTURA','COMERCIAL')),
  -- custo consolidado da planilha de origem, preservado para conferência:
  -- o custo válido do sistema é o somatório das aplicações (vw_producao_glebas).
  custo_ha_planilha numeric(14,4),
  custo_alq_planilha numeric(14,4),
  custo_total_planilha numeric(16,4),
  aba_origem text,
  ordem integer not null default 0,
  observacao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (producao_safra_id, codigo)
);

-- Aplicação de insumo na gleba (orçamento, preparo e execução) --

create table if not exists public.producao_aplicacoes (
  id uuid primary key default gen_random_uuid(),
  gleba_id uuid not null references public.producao_glebas(id) on delete cascade,
  aplicacao integer,                                 -- nº da passada (1, 2, 3…)
  data_aplicacao date,
  ingrediente_ativo text,                            -- SEMENTE, ADUBO, HERBICIDA…
  nome_comercial text,
  preco numeric(14,5) not null default 0,
  unidade_medida text,
  dose_ha numeric(14,5) not null default 0,
  dose_alq numeric(14,5) not null default 0,
  preco_ha numeric(14,5) not null default 0,
  preco_alq numeric(14,5) not null default 0,
  total_ha numeric(16,4) not null default 0,         -- custo do produto na gleba
  total_alq numeric(16,4) not null default 0,
  empresa text,                                      -- fornecedor (CAPAL, ENGEDROP…)
  vencimento date,                                   -- alimenta o contas a pagar
  status text not null default 'planejado'
    check (status in ('planejado','aplicado','pago')),
  -- conciliação com o Financeiro
  lancamento_id uuid references public.lancamentos(id) on delete set null,
  extrato_id uuid references public.extrato_lancamentos(id) on delete set null,
  observacao text,
  ordem integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Colheita: um romaneio por viagem ----------------------------

create table if not exists public.producao_colheita (
  id uuid primary key default gen_random_uuid(),
  producao_safra_id uuid not null references public.producao_safras(id) on delete cascade,
  gleba_id uuid references public.producao_glebas(id) on delete set null,
  viagem integer,
  data date not null,
  cultura text,
  proposito text,
  peso_bruto numeric(14,2) not null default 0,
  peso_liquido numeric(14,2) not null default 0,
  umidade numeric(6,2),
  placa text,
  motorista text,
  gleba_codigo text,
  cultivar text,
  imovel text,
  destino text,
  romaneio text,
  matricula text,
  created_at timestamptz not null default now()
);

-- Frete consolidado por caminhão ------------------------------

create table if not exists public.producao_frete (
  id uuid primary key default gen_random_uuid(),
  producao_safra_id uuid not null references public.producao_safras(id) on delete cascade,
  placa text not null,
  motorista text,
  pesos_por_cultura jsonb not null default '{}'::jsonb,
  peso_total numeric(14,2) not null default 0,
  toneladas numeric(14,3) not null default 0,
  valor_tonelada numeric(12,2) not null default 0,
  valor_total numeric(16,2) not null default 0,
  combustivel_litros numeric(14,2),
  combustivel_total numeric(16,2),
  created_at timestamptz not null default now(),
  unique (producao_safra_id, placa)
);

-- Índices ------------------------------------------------------

create index if not exists producao_glebas_safra_idx on public.producao_glebas (producao_safra_id);
create index if not exists producao_aplicacoes_gleba_idx on public.producao_aplicacoes (gleba_id);
create index if not exists producao_aplicacoes_venc_idx on public.producao_aplicacoes (vencimento);
create index if not exists producao_aplicacoes_empresa_idx on public.producao_aplicacoes (empresa);
create index if not exists producao_colheita_safra_data_idx on public.producao_colheita (producao_safra_id, data);
create index if not exists producao_colheita_gleba_idx on public.producao_colheita (gleba_codigo);

-- updated_at automático ---------------------------------------

create trigger set_updated_at before update on public.producao_safras
  for each row execute function public.tg_set_updated_at();
create trigger set_updated_at before update on public.producao_glebas
  for each row execute function public.tg_set_updated_at();
create trigger set_updated_at before update on public.producao_aplicacoes
  for each row execute function public.tg_set_updated_at();

-- Views --------------------------------------------------------

-- Gleba com o custo recalculado a partir das aplicações. `custo_total_planilha`
-- fica ao lado para a tela apontar divergências com a planilha de origem.
create or replace view public.vw_producao_glebas
with (security_invoker = true) as
select
  g.*,
  coalesce(a.custo_total, 0) as custo_total,
  case when g.area_ha  > 0 then coalesce(a.custo_total,0) / g.area_ha  else 0 end as custo_ha,
  case when g.area_alq > 0 then coalesce(a.custo_total,0) / g.area_alq else 0 end as custo_alq,
  coalesce(a.qtd_aplicacoes, 0) as qtd_aplicacoes,
  coalesce(a.passadas, 0) as passadas,
  coalesce(a.custo_total, 0) - coalesce(g.custo_total_planilha, 0) as divergencia_planilha
from public.producao_glebas g
left join lateral (
  select sum(ap.total_ha) as custo_total,
         count(*) as qtd_aplicacoes,
         count(distinct ap.aplicacao) as passadas
  from public.producao_aplicacoes ap
  where ap.gleba_id = g.id
) a on true;

-- Produção colhida por gleba (kg, kg/há e sacas/alqueire).
create or replace view public.vw_producao_produtividade
with (security_invoker = true) as
select
  g.id as gleba_id,
  g.producao_safra_id,
  g.codigo,
  g.imovel,
  g.talhao,
  g.cultivar,
  g.area_ha,
  g.area_alq,
  coalesce(c.peso_liquido, 0) as kg_colhidos,
  coalesce(c.viagens, 0) as viagens,
  case when g.area_ha  > 0 then coalesce(c.peso_liquido,0) / g.area_ha else 0 end as kg_por_ha,
  case when g.area_alq > 0 then coalesce(c.peso_liquido,0) / g.area_alq / 60 else 0 end as sacas_por_alqueire
from public.producao_glebas g
left join lateral (
  select sum(co.peso_liquido) as peso_liquido, count(*) as viagens
  from public.producao_colheita co
  where co.producao_safra_id = g.producao_safra_id
    and (co.gleba_id = g.id or (co.gleba_id is null and co.gleba_codigo = g.codigo))
) c on true;

-- Cronograma financeiro da produção: o que cada safra deve, por mês de
-- vencimento e fornecedor. É a ponte para o contas a pagar do Financeiro.
create or replace view public.vw_producao_cronograma
with (security_invoker = true) as
select
  g.producao_safra_id,
  ap.vencimento,
  date_part('year', ap.vencimento)::int as ano,
  date_part('month', ap.vencimento)::int as mes,
  coalesce(ap.empresa, 'SEM FORNECEDOR') as empresa,
  sum(ap.total_ha) as valor,
  count(*) as itens,
  count(*) filter (where ap.status = 'pago') as itens_pagos,
  sum(ap.total_ha) filter (where ap.status = 'pago') as valor_pago
from public.producao_aplicacoes ap
join public.producao_glebas g on g.id = ap.gleba_id
where ap.vencimento is not null
group by g.producao_safra_id, ap.vencimento, ap.empresa;

-- Resumo da safra para os cards da tela de Produção.
create or replace view public.vw_producao_safras
with (security_invoker = true) as
select
  s.*,
  coalesce(g.glebas, 0) as glebas,
  coalesce(g.area_ha, 0) as area_ha,
  coalesce(g.area_alq, 0) as area_alq,
  coalesce(g.custo_total, 0) as custo_total,
  case when coalesce(g.area_ha,0)  > 0 then coalesce(g.custo_total,0) / g.area_ha  else 0 end as custo_ha,
  case when coalesce(g.area_alq,0) > 0 then coalesce(g.custo_total,0) / g.area_alq else 0 end as custo_alq,
  coalesce(c.kg_colhidos, 0) as kg_colhidos,
  coalesce(c.viagens, 0) as viagens,
  case when coalesce(g.area_ha,0) > 0 then coalesce(c.kg_colhidos,0) / g.area_ha else 0 end as kg_por_ha,
  coalesce(f.frete_total, 0) as frete_total
from public.producao_safras s
left join lateral (
  select count(*) as glebas,
         sum(v.area_ha) as area_ha,
         sum(v.area_alq) as area_alq,
         sum(v.custo_total) as custo_total
  from public.vw_producao_glebas v where v.producao_safra_id = s.id
) g on true
left join lateral (
  select sum(co.peso_liquido) as kg_colhidos, count(*) as viagens
  from public.producao_colheita co where co.producao_safra_id = s.id
) c on true
left join lateral (
  select sum(fr.valor_total) as frete_total
  from public.producao_frete fr where fr.producao_safra_id = s.id
) f on true;

-- RLS ----------------------------------------------------------
-- Sistema interno: mesmo padrão das demais tabelas do ERP.

alter table public.producao_safras enable row level security;
alter table public.producao_glebas enable row level security;
alter table public.producao_aplicacoes enable row level security;
alter table public.producao_colheita enable row level security;
alter table public.producao_frete enable row level security;

create policy full_access_producao_safras on public.producao_safras
  for all to anon, authenticated using (true) with check (true);
create policy full_access_producao_glebas on public.producao_glebas
  for all to anon, authenticated using (true) with check (true);
create policy full_access_producao_aplicacoes on public.producao_aplicacoes
  for all to anon, authenticated using (true) with check (true);
create policy full_access_producao_colheita on public.producao_colheita
  for all to anon, authenticated using (true) with check (true);
create policy full_access_producao_frete on public.producao_frete
  for all to anon, authenticated using (true) with check (true);
