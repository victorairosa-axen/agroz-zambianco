-- IPVA, seguro, licenciamento e outras despesas de documento de máquinas e veículos
-- (pedido do Victor de 10/12/2026: "sobe IPVA e seguro, pode criar um local para isso").
--
-- STATUS: JÁ APLICADA em nlohzfcaybxxtcdknevm em 2026-12-10 (aprovação do Victor),
-- registrada como versão 20261210131443, nome despesas_veiculos.
-- NÃO REAPLICAR. Mudanças vão em migration nova. O conteúdo aplicado é este
-- arquivo sem os comentários.
-- Os dados (9 IPVA jan/2025 + 1 seguro jun/2026, marcador
-- 'Carga planilha frota IPVA-seguro 10/12/2026 [ref]') foram em SQL separado,
-- também APLICADO em 2026-12-10: entregas/2026-12-10-ipva-seguro-frota/carga-ipva-seguro.sql.
--
-- Migração só aditiva: tabela nova, nada muda nas tabelas existentes.
-- Entra no custo da máquina em /api/frota/relatorio (categoria "documentos").
-- Lançamento no Financeiro é opcional, pela mesma regra da frota
-- (um lançamento por registro, ref_externa "frota:despesas-veiculo:<id>").

create table if not exists public.despesas_veiculos (
  id uuid primary key default gen_random_uuid(),
  maquina_id uuid not null references public.maquinas(id) on delete cascade,
  fazenda_id uuid references public.fazendas(id),
  tipo text not null default 'ipva'
    check (tipo in ('ipva', 'seguro', 'licenciamento', 'outros')),
  data date not null default current_date,
  vencimento date,
  fornecedor text,
  valor_total numeric not null default 0 check (valor_total >= 0),
  observacoes text,
  lancamento_financeiro_id uuid references public.lancamentos_financeiros(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.despesas_veiculos is
  'IPVA, seguro, licenciamento e outras despesas de documento por máquina/veículo. Soma no custo da frota.';

create index if not exists despesas_veiculos_maquina_data_idx on public.despesas_veiculos (maquina_id, data);
create index if not exists despesas_veiculos_fazenda_data_idx on public.despesas_veiculos (fazenda_id, data);

drop trigger if exists set_updated_at on public.despesas_veiculos;
create trigger set_updated_at before update on public.despesas_veiculos
  for each row execute function public.tg_set_updated_at();

-- RLS: só usuário logado com perfil ativo (regra do AGENTS.md, padrão da 20261207150207)
alter table public.despesas_veiculos enable row level security;
revoke all on public.despesas_veiculos from anon, public;
grant select, insert, update, delete on public.despesas_veiculos to authenticated;
grant all on public.despesas_veiculos to service_role;

drop policy if exists despesas_veiculos_ativo on public.despesas_veiculos;
create policy despesas_veiculos_ativo on public.despesas_veiculos
  for all to authenticated
  using ((select public.usuario_ativo()))
  with check ((select public.usuario_ativo()));

-- DESFAZER (rodar só com aprovação; apaga também os lançamentos gravados nela):
-- delete from public.lancamentos_financeiros where ref_externa like 'frota:despesas-veiculo:%';
-- drop table if exists public.despesas_veiculos;
