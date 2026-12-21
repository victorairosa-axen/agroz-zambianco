-- Estoque a partir das compras da CAPAL: notas lançadas à mão e ligação entre o
-- item da nota e o produto da aplicação (pedido do cliente de 21/12/2026).
--
-- STATUS: NÃO APLICADA. Depende da aprovação do Victor.
-- Enquanto não for aplicada, o app abre normalmente: mostra o estoque com o que a
-- CAPAL trouxe e avisa que lançar nota e ligar produto ainda não funciona.
--
-- Migração só aditiva: duas tabelas novas e vazias, nada muda nas existentes.
-- Não mexe em capal_posicoes, estoque_insumos, compras_insumos nem no Financeiro.

create table if not exists public.estoque_notas_manuais (
  id uuid primary key default gen_random_uuid(),
  produtor_id uuid references public.produtores(id) on delete restrict,
  fornecedor text not null,
  numero text,
  data date not null,
  vencimento date,
  produto text not null,
  quantidade numeric not null check (quantidade > 0),
  unidade text not null,
  valor numeric not null check (valor >= 0),
  destino text not null check (destino in ('agricola', 'loja')),
  categoria text,
  observacao text,
  -- uma chave por envio: clique duplo não grava a nota duas vezes
  chave_envio uuid not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- o estoque agrícola é separado por produtor
  check (destino = 'loja' or produtor_id is not null)
);

comment on table public.estoque_notas_manuais is
  'Compras lançadas à mão (outra unidade ou outra empresa). Uma linha por produto da nota. Não gera lançamento financeiro.';

create index if not exists estoque_notas_manuais_produtor_data_idx
  on public.estoque_notas_manuais (produtor_id, data);

create table if not exists public.produto_equivalencias (
  id uuid primary key default gen_random_uuid(),
  fonte text not null check (fonte in ('capal', 'nome')),
  chave text not null,
  descricao text,
  -- o fator só vale nesta unidade: o mesmo item pode vir em tonelada e em quilo
  unidade_origem text not null check (unidade_origem <> ''),
  produto text not null,
  unidade_base text not null check (unidade_base in ('L', 'KG')),
  fator numeric not null check (fator > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (fonte, chave, unidade_origem)
);

comment on table public.produto_equivalencias is
  'Liga o item comprado ao produto da aplicação. fonte capal: chave é o codItem da nota. fonte nome: chave é o nome escrito na aplicação ou na nota manual. fator: quanto 1 unidade_origem vale em unidade_base; não vale para outra unidade do mesmo item.';

drop trigger if exists set_updated_at on public.estoque_notas_manuais;
create trigger set_updated_at before update on public.estoque_notas_manuais
  for each row execute function public.tg_set_updated_at();

drop trigger if exists set_updated_at on public.produto_equivalencias;
create trigger set_updated_at before update on public.produto_equivalencias
  for each row execute function public.tg_set_updated_at();

-- RLS: só usuário logado com perfil ativo (regra do AGENTS.md, padrão da 20261207150207)
alter table public.estoque_notas_manuais enable row level security;
revoke all on public.estoque_notas_manuais from anon, public;
grant select, insert, update, delete on public.estoque_notas_manuais to authenticated;
grant all on public.estoque_notas_manuais to service_role;

drop policy if exists estoque_notas_manuais_ativo on public.estoque_notas_manuais;
create policy estoque_notas_manuais_ativo on public.estoque_notas_manuais
  for all to authenticated
  using ((select public.usuario_ativo()))
  with check ((select public.usuario_ativo()));

alter table public.produto_equivalencias enable row level security;
revoke all on public.produto_equivalencias from anon, public;
grant select, insert, update, delete on public.produto_equivalencias to authenticated;
grant all on public.produto_equivalencias to service_role;

drop policy if exists produto_equivalencias_ativo on public.produto_equivalencias;
create policy produto_equivalencias_ativo on public.produto_equivalencias
  for all to authenticated
  using ((select public.usuario_ativo()))
  with check ((select public.usuario_ativo()));

-- A API REST guarda a lista de tabelas em memória: sem isto a tela pode seguir
-- avisando "falta aplicar" por alguns minutos.
notify pgrst, 'reload schema';

-- DESFAZER (rodar só com aprovação; apaga as notas lançadas à mão e as ligações
-- confirmadas; nada mais depende destas tabelas):
-- drop table if exists public.produto_equivalencias;
-- drop table if exists public.estoque_notas_manuais;
-- notify pgrst, 'reload schema';
