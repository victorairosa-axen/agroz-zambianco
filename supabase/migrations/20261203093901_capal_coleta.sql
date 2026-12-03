-- Coleta automática da CAPAL (cooperativa): contas por matrícula, histórico das
-- coletas, documentos brutos, posições do dia e a ligação com o extrato.
--
-- STATUS: JÁ APLICADA em nlohzfcaybxxtcdknevm em 2026-12-03 (aprovação do Victor),
-- registrada como versão 20261203093901, nome capal_coleta. NÃO REAPLICAR: os
-- `create trigger` e `create policy` abaixo não são idempotentes. Mudanças nestas
-- tabelas vão em migration nova. O conteúdo aplicado é este arquivo sem este
-- cabeçalho de comentários e sem o bloco DESFAZER (escrito em 2026-12-02, commit
-- 361e919, como 20261202110000_capal_coleta.sql).
-- Independe de 20261202100000_rls_somente_usuarios_logados.sql (aqui nada é
-- liberado ao anon).
--
-- Fluxo: o coletor (scripts/capal, máquina no Brasil) busca as contas em
-- /api/capal/coletor/contas e envia um lote por matrícula a /api/capal/sincronizar.
-- As rotas dos coletores usam a service role; as telas leem com o usuário logado.
--
-- Desfazer: bloco comentado no fim do arquivo.

-- ---------------------------------------------------------------------------
-- Contas de acesso, uma por matrícula (tela Ajustes › Contas CAPAL)
-- A senha chega já cifrada pelo navegador com a chave pública do coletor
-- (formato v1.<id da chave>.<base64>); só a máquina do coletor a abre.

create table if not exists public.capal_contas (
  matricula text primary key check (matricula ~ '^[0-9]{1,10}$'),
  titular text,
  usuario text,
  senha_cifrada text check (senha_cifrada is null or senha_cifrada ~ '^v1\.[0-9a-f]{16}\.[A-Za-z0-9+/=]+$'),
  tem_senha boolean generated always as (senha_cifrada is not null) stored,
  chave_id text generated always as (split_part(senha_cifrada, '.', 2)) stored,
  ativa boolean not null default true,
  conta_id text references public.contas_bancarias(id) on update cascade,
  teste_solicitado_em timestamptz,
  ultimo_teste_em timestamptz,
  ultimo_teste_ok boolean,
  ultimo_teste_erro text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.capal_contas is
  'Acesso à CAPAL por matrícula. senha_cifrada só abre na máquina do coletor; nenhuma rota a devolve às telas.';

create trigger set_updated_at before update on public.capal_contas
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------------------
-- Histórico das coletas (uma linha por matrícula por execução)

create table if not exists public.capal_coletas (
  id uuid primary key default gen_random_uuid(),
  matricula text not null,
  status text not null check (status in ('em_andamento', 'concluida', 'parcial', 'falha')),
  iniciada_em timestamptz not null,
  concluida_em timestamptz,
  periodo_inicio date,
  periodo_fim date,
  tipos text[] not null default '{}',
  erros_por_tipo jsonb not null default '{}'::jsonb,
  erro text,
  resumo jsonb not null default '{}'::jsonb,   -- contagens gravadas (novos, atualizados, repetidos)
  importacao_id uuid references public.importacoes(id) on delete set null,
  recebida_em timestamptz not null default now()
);

create index if not exists capal_coletas_matricula_idx on public.capal_coletas (matricula, iniciada_em desc);

-- ---------------------------------------------------------------------------
-- Respostas brutas da CAPAL, como vieram (para reprocessar sem baixar de novo)

create table if not exists public.capal_documentos (
  id uuid primary key default gen_random_uuid(),
  coleta_id uuid references public.capal_coletas(id) on delete set null,
  matricula text not null,
  tipo text not null,
  periodo_inicio date not null,
  periodo_fim date not null,
  content_type text not null,
  origem text,
  hash text not null,
  tamanho integer not null default 0,
  conteudo_json jsonb,
  conteudo_base64 text,
  coletado_em timestamptz not null default now(),
  constraint capal_documentos_conteudo_chk check (conteudo_json is not null or conteudo_base64 is not null),
  constraint capal_documentos_unico unique (matricula, tipo, periodo_inicio, periodo_fim, hash)
);

create index if not exists capal_documentos_consulta_idx on public.capal_documentos (matricula, tipo, periodo_fim desc);

-- ---------------------------------------------------------------------------
-- Posições e itens que não são lançamentos: saldos e limites, saldo de grãos,
-- vendas futuras, romaneios entregues e compras. Uma linha por item da resposta;
-- os campos tipados são extraídos quando reconhecidos, o item inteiro fica em `dados`.

create table if not exists public.capal_posicoes (
  id uuid primary key default gen_random_uuid(),
  matricula text not null,
  tipo text not null check (tipo in ('saldos', 'saldo_graos', 'vendas_futuras', 'romaneios', 'compras')),
  data_referencia date not null,      -- dia da posição, ou data do romaneio/compra
  chave text not null,                -- número do item quando há, senão hash do item
  ordem integer not null default 0,
  numero text,
  produto text,
  safra text,
  quantidade numeric,
  unidade text,
  valor numeric,
  dados jsonb not null,
  documento_id uuid references public.capal_documentos(id) on delete set null,
  coleta_id uuid references public.capal_coletas(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint capal_posicoes_unico unique (matricula, tipo, data_referencia, chave)
);

create index if not exists capal_posicoes_consulta_idx on public.capal_posicoes (tipo, matricula, data_referencia desc);
create index if not exists capal_posicoes_numero_idx on public.capal_posicoes (numero) where numero is not null;

create trigger set_updated_at before update on public.capal_posicoes
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------------------
-- Extrato: chave externa estável para não duplicar (capal|<matrícula>|<data>|<sequência>)
-- e o saldo corrente informado pela origem. Colunas novas, opcionais: nada muda
-- para as importações existentes.

alter table public.extrato_lancamentos
  add column if not exists ref_externa text,
  add column if not exists saldo_informado numeric;

create unique index if not exists extrato_lancamentos_ref_externa_key
  on public.extrato_lancamentos (ref_externa) where ref_externa is not null;

-- Títulos da CAPAL usam a mesma tabela (chave 'capal|<matrícula>|<documento>|<vencimento>').
create index if not exists titulos_financeiros_capal_idx
  on public.titulos_financeiros (matricula_origem, data_vencimento) where chave like 'capal|%';

-- ---------------------------------------------------------------------------
-- Situação por matrícula: o que a faixa e a aba Coletas precisam numa linha.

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
  b.concluida_em    as ultima_boa_em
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
-- Acesso. Nada para o anon. O usuário logado lê as telas; escrita em contas só
-- para admin e gestor (a API confere o mesmo). Coletas, documentos e posições
-- são gravados só pela service role (rota do coletor). A senha cifrada não é
-- legível nem pelo usuário logado: só a service role (rota do coletor) a lê.

alter table public.capal_contas enable row level security;
alter table public.capal_coletas enable row level security;
alter table public.capal_documentos enable row level security;
alter table public.capal_posicoes enable row level security;

revoke all on public.capal_contas, public.capal_coletas, public.capal_documentos, public.capal_posicoes
  from anon, authenticated;
revoke all on public.vw_capal_status from anon, authenticated;
grant all on public.capal_contas, public.capal_coletas, public.capal_documentos, public.capal_posicoes
  to service_role;
grant select on public.vw_capal_status to service_role;

grant select (matricula, titular, usuario, tem_senha, chave_id, ativa, conta_id, teste_solicitado_em,
              ultimo_teste_em, ultimo_teste_ok, ultimo_teste_erro, created_at, updated_at)
  on public.capal_contas to authenticated;
grant insert (matricula, titular, usuario, senha_cifrada, ativa, conta_id) on public.capal_contas to authenticated;
grant update (titular, usuario, senha_cifrada, ativa, conta_id, teste_solicitado_em) on public.capal_contas to authenticated;
grant delete on public.capal_contas to authenticated;
grant select on public.capal_coletas, public.capal_posicoes, public.vw_capal_status to authenticated;

create policy capal_contas_ler on public.capal_contas for select to authenticated using (true);
create policy capal_contas_gravar on public.capal_contas for insert to authenticated
  with check (public.papel_usuario_atual() in ('admin', 'gestor'));
create policy capal_contas_alterar on public.capal_contas for update to authenticated
  using (public.papel_usuario_atual() in ('admin', 'gestor'))
  with check (public.papel_usuario_atual() in ('admin', 'gestor'));
create policy capal_contas_remover on public.capal_contas for delete to authenticated
  using (public.papel_usuario_atual() = 'admin');
create policy capal_coletas_ler on public.capal_coletas for select to authenticated using (true);
create policy capal_posicoes_ler on public.capal_posicoes for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- DESFAZER (manual, com aprovação). Os lançamentos e títulos gravados pela
-- coleta saem antes pelo importacao_id (importacoes.tipo_dado = 'capal'):
--
-- delete from public.extrato_lancamentos where ref_externa like 'capal|%';
-- delete from public.titulos_financeiros where chave like 'capal|%';
-- drop view if exists public.vw_capal_status;
-- drop table if exists public.capal_posicoes, public.capal_documentos, public.capal_coletas, public.capal_contas;
-- drop index if exists public.extrato_lancamentos_ref_externa_key;
-- drop index if exists public.titulos_financeiros_capal_idx;
-- alter table public.extrato_lancamentos drop column if exists ref_externa, drop column if exists saldo_informado;
-- delete from public.contas_bancarias where id like 'capal-%';
