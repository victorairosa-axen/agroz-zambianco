-- =============================================================
-- ZAMBIANCO AGRO - Sistema Financeiro
-- Migration 0001 (aplicada no projeto Supabase nlohzfcaybxxtcdknevm)
-- Cadastros, lançamentos, notas fiscais, importações, views e RLS
-- =============================================================

-- Cadastros base -----------------------------------------------

create table public.categorias_financeiras (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  tipo text not null check (tipo in ('receita','despesa')),
  cor text not null default '#64748b',
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.contas (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  tipo text not null default 'banco' check (tipo in ('banco','caixa','aplicacao','cartao')),
  banco text,
  agencia text,
  numero text,
  saldo_inicial numeric(15,2) not null default 0,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.centros_custo (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  descricao text,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

-- Importações (log de cargas de extrato/nota) ------------------

create table public.importacoes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('extrato_ofx','extrato_csv','nota_xml','webhook')),
  arquivo_nome text,
  conta_id uuid references public.contas(id),
  total_registros integer not null default 0,
  importados integer not null default 0,
  duplicados integer not null default 0,
  erros integer not null default 0,
  detalhes jsonb,
  created_at timestamptz not null default now()
);

-- Notas fiscais ------------------------------------------------

create table public.notas_fiscais (
  id uuid primary key default gen_random_uuid(),
  chave_acesso text unique,
  numero text,
  serie text,
  modelo text not null default 'NF-e',
  tipo text not null default 'entrada' check (tipo in ('entrada','saida')),
  emitente_nome text,
  emitente_cnpj text,
  destinatario_nome text,
  destinatario_cnpj text,
  valor_total numeric(15,2) not null default 0,
  data_emissao date,
  natureza_operacao text,
  status text not null default 'recebida' check (status in ('recebida','conciliada','lancada','rejeitada')),
  origem text not null default 'manual' check (origem in ('manual','importacao','webhook')),
  xml_conteudo text,
  payload jsonb,
  importacao_id uuid references public.importacoes(id),
  created_at timestamptz not null default now()
);

-- Lançamentos financeiros --------------------------------------

create table public.lancamentos_financeiros (
  id uuid primary key default gen_random_uuid(),
  descricao text not null,
  tipo text not null check (tipo in ('receita','despesa')),
  valor numeric(15,2) not null check (valor >= 0),
  data_competencia date not null default current_date,
  data_vencimento date,
  data_pagamento date,
  status text not null default 'pendente' check (status in ('pendente','efetivado','cancelado')),
  forma_pagamento text check (forma_pagamento is null or forma_pagamento in ('pix','boleto','transferencia','dinheiro','cartao','cheque','debito_automatico')),
  documento text,
  observacoes text,
  categoria_id uuid references public.categorias_financeiras(id),
  conta_id uuid references public.contas(id),
  centro_custo_id uuid references public.centros_custo(id),
  nota_fiscal_id uuid references public.notas_fiscais(id),
  importacao_id uuid references public.importacoes(id),
  origem text not null default 'manual' check (origem in ('manual','extrato','nota','webhook')),
  ref_externa text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- dedup de importações (FITID do OFX, chave de NF-e etc.)
create unique index lancamentos_ref_externa_uidx
  on public.lancamentos_financeiros (ref_externa) where ref_externa is not null;

create index lancamentos_data_idx on public.lancamentos_financeiros (data_competencia);
create index lancamentos_tipo_status_idx on public.lancamentos_financeiros (tipo, status);
create index lancamentos_categoria_idx on public.lancamentos_financeiros (categoria_id);
create index lancamentos_conta_idx on public.lancamentos_financeiros (conta_id);
create index notas_chave_idx on public.notas_fiscais (chave_acesso);

-- updated_at automático ----------------------------------------

create or replace function public.tg_set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger set_updated_at
  before update on public.lancamentos_financeiros
  for each row execute function public.tg_set_updated_at();

-- Views para o dashboard ---------------------------------------

create view public.vw_fluxo_mensal
with (security_invoker = true) as
select
  (date_trunc('month', data_competencia))::date as mes,
  sum(valor) filter (where tipo = 'receita' and status <> 'cancelado') as receitas,
  sum(valor) filter (where tipo = 'despesa' and status <> 'cancelado') as despesas,
  coalesce(sum(valor) filter (where tipo = 'receita' and status <> 'cancelado'),0)
    - coalesce(sum(valor) filter (where tipo = 'despesa' and status <> 'cancelado'),0) as resultado
from public.lancamentos_financeiros
group by 1
order by 1;

create view public.vw_resumo_categorias
with (security_invoker = true) as
select
  c.id as categoria_id,
  c.nome as categoria,
  c.tipo,
  c.cor,
  (date_trunc('month', l.data_competencia))::date as mes,
  sum(l.valor) as total,
  count(*) as qtd
from public.lancamentos_financeiros l
join public.categorias_financeiras c on c.id = l.categoria_id
where l.status <> 'cancelado'
group by c.id, c.nome, c.tipo, c.cor, 5;

create view public.vw_saldo_contas
with (security_invoker = true) as
select
  ct.id as conta_id,
  ct.nome as conta,
  ct.tipo,
  ct.saldo_inicial,
  ct.saldo_inicial
    + coalesce(sum(l.valor) filter (where l.tipo = 'receita' and l.status = 'efetivado'),0)
    - coalesce(sum(l.valor) filter (where l.tipo = 'despesa' and l.status = 'efetivado'),0) as saldo_atual
from public.contas ct
left join public.lancamentos_financeiros l on l.conta_id = ct.id
where ct.ativo
group by ct.id, ct.nome, ct.tipo, ct.saldo_inicial;

-- RLS ----------------------------------------------------------
-- Sistema interno: acesso liberado para os papéis da API (anon/authenticated).

alter table public.categorias_financeiras enable row level security;
alter table public.contas enable row level security;
alter table public.centros_custo enable row level security;
alter table public.importacoes enable row level security;
alter table public.notas_fiscais enable row level security;
alter table public.lancamentos_financeiros enable row level security;

create policy full_access_categorias on public.categorias_financeiras
  for all to anon, authenticated using (true) with check (true);
create policy full_access_contas on public.contas
  for all to anon, authenticated using (true) with check (true);
create policy full_access_centros on public.centros_custo
  for all to anon, authenticated using (true) with check (true);
create policy full_access_importacoes on public.importacoes
  for all to anon, authenticated using (true) with check (true);
create policy full_access_notas on public.notas_fiscais
  for all to anon, authenticated using (true) with check (true);
create policy full_access_lancamentos on public.lancamentos_financeiros
  for all to anon, authenticated using (true) with check (true);

-- Seed: cadastros iniciais -------------------------------------

insert into public.categorias_financeiras (nome, tipo, cor) values
  ('Venda de Produção',        'receita', '#15803d'),
  ('Prestação de Serviços',    'receita', '#0d9488'),
  ('Arrendamento Recebido',    'receita', '#65a30d'),
  ('Outras Receitas',          'receita', '#059669'),
  ('Insumos Agrícolas',        'despesa', '#b45309'),
  ('Combustíveis e Lubrificantes', 'despesa', '#c2410c'),
  ('Manutenção de Máquinas',   'despesa', '#9a3412'),
  ('Folha de Pagamento',       'despesa', '#7c3aed'),
  ('Energia Elétrica',         'despesa', '#eab308'),
  ('Arrendamento Pago',        'despesa', '#dc2626'),
  ('Impostos e Taxas',         'despesa', '#be123c'),
  ('Frete e Logística',        'despesa', '#0369a1'),
  ('Serviços de Terceiros',    'despesa', '#475569'),
  ('Outras Despesas',          'despesa', '#64748b');

insert into public.contas (nome, tipo, banco, saldo_inicial) values
  ('Caixa Fazenda',            'caixa', null, 0),
  ('Banco do Brasil - Movimento', 'banco', 'Banco do Brasil', 0),
  ('Sicredi - Conta Corrente', 'banco', 'Sicredi', 0);

insert into public.centros_custo (nome, descricao) values
  ('Administrativo',      'Despesas e receitas administrativas gerais'),
  ('Safra Soja 2025/26',  'Operações da safra de soja 2025/2026'),
  ('Safra Milho 2025/26', 'Operações da safra de milho 2025/2026'),
  ('Pecuária',            'Operações de pecuária'),
  ('Frota e Máquinas',    'Manutenção e operação de frota e maquinário');
