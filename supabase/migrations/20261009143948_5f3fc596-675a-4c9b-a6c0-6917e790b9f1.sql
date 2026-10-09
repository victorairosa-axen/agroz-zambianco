-- Expansão do cadastro de máquinas (campos atuais preservados)
alter table public.maquinas
  add column if not exists patrimonio text,
  add column if not exists marca text,
  add column if not exists modelo text,
  add column if not exists placa text,
  add column if not exists ano_fabricacao integer,
  add column if not exists ativo boolean not null default true,
  add column if not exists horimetro_atual numeric not null default 0,
  add column if not exists combustivel_padrao text,
  add column if not exists observacoes text;

-- Histórico de horímetro (coexiste com historico_km_maquinas)
create table public.historico_horimetro_maquinas (
  id uuid primary key default gen_random_uuid(),
  maquina_id uuid not null references public.maquinas(id) on delete cascade,
  horimetro numeric not null,
  data_registro date not null default current_date,
  obs text,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.historico_horimetro_maquinas to anon, authenticated;
grant all on public.historico_horimetro_maquinas to service_role;
alter table public.historico_horimetro_maquinas enable row level security;
create policy full_access_historico_horimetro on public.historico_horimetro_maquinas for all to anon, authenticated using (true) with check (true);
create index on public.historico_horimetro_maquinas (maquina_id, data_registro);

-- Compras de combustível (diesel etc.) — detalhamento operacional
create table public.compras_combustivel (
  id uuid primary key default gen_random_uuid(),
  fazenda_id uuid references public.fazendas(id),
  data date not null default current_date,
  combustivel text not null default 'Diesel S10',
  fornecedor text,
  litros numeric not null check (litros > 0),
  preco_litro numeric not null check (preco_litro >= 0),
  valor_total numeric not null default 0,
  documento text,
  observacoes text,
  lancamento_financeiro_id uuid references public.lancamentos_financeiros(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Abastecimentos de veículos e máquinas
create table public.abastecimentos (
  id uuid primary key default gen_random_uuid(),
  maquina_id uuid not null references public.maquinas(id) on delete cascade,
  fazenda_id uuid references public.fazendas(id),
  data date not null default current_date,
  combustivel text not null default 'Diesel S10',
  origem text not null default 'posto' check (origem in ('posto','estoque_proprio')),
  fornecedor text,
  litros numeric not null check (litros > 0),
  preco_litro numeric not null check (preco_litro >= 0),
  valor_total numeric not null default 0,
  km numeric,
  horimetro numeric,
  motorista text,
  observacoes text,
  lancamento_financeiro_id uuid references public.lancamentos_financeiros(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Manutenções de veículos e máquinas
create table public.manutencoes (
  id uuid primary key default gen_random_uuid(),
  maquina_id uuid not null references public.maquinas(id) on delete cascade,
  fazenda_id uuid references public.fazendas(id),
  data date not null default current_date,
  tipo text not null default 'corretiva',
  descricao text not null,
  fornecedor text,
  pecas text,
  valor_pecas numeric not null default 0 check (valor_pecas >= 0),
  valor_mao_obra numeric not null default 0 check (valor_mao_obra >= 0),
  valor_total numeric not null default 0,
  km numeric,
  horimetro numeric,
  anexo_url text,
  observacoes text,
  lancamento_financeiro_id uuid references public.lancamentos_financeiros(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Compras de óleos, lubrificantes e insumos operacionais
create table public.compras_insumos (
  id uuid primary key default gen_random_uuid(),
  insumo_id uuid not null references public.insumos(id),
  fazenda_id uuid references public.fazendas(id),
  maquina_id uuid references public.maquinas(id) on delete set null,
  fornecedor text,
  data date not null default current_date,
  quantidade numeric not null check (quantidade > 0),
  unidade_medida text,
  valor_unitario numeric not null check (valor_unitario >= 0),
  valor_total numeric not null default 0,
  categoria text not null default 'oleo_lubrificante',
  observacoes text,
  estoque_insumo_id uuid references public.estoque_insumos(id) on delete set null,
  movimentacao_id uuid references public.movimentacoes_insumos(id) on delete set null,
  lancamento_financeiro_id uuid references public.lancamentos_financeiros(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['compras_combustivel','abastecimentos','manutencoes','compras_insumos'] loop
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy full_access_%s on public.%I for all to anon, authenticated using (true) with check (true)', t, t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.tg_set_updated_at()', t);
  end loop;
end $$;

create index on public.compras_combustivel (data);
create index on public.compras_combustivel (fazenda_id);
create index on public.abastecimentos (maquina_id, data);
create index on public.abastecimentos (fazenda_id, data);
create index on public.manutencoes (maquina_id, data);
create index on public.manutencoes (fazenda_id, data);
create index on public.compras_insumos (data);
create index on public.compras_insumos (maquina_id);
create index on public.compras_insumos (fazenda_id);