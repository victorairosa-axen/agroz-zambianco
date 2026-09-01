-- Sincronização automática das NF-e capturadas na SEFAZ
-- Aplicada no projeto nlohzfcaybxxtcdknevm (migração "nfe_sincronizacao_automatica").
--
-- O coletor roda na máquina que tem os certificados .pfx (a SEFAZ exige mTLS
-- com certificado A1, e a chave privada não sai dali) e passa a empurrar o
-- resultado de cada varredura para POST /api/nfe/sincronizar. Esta tabela
-- guarda o histórico dessas execuções para a tela mostrar se a captura está
-- em dia. Agendamento do coletor: scripts/README.md.

create table if not exists public.nfe_sincronizacoes (
  id uuid primary key default gen_random_uuid(),
  certificado text references public.nfe_certificados(arquivo),
  origem text not null default 'coletor',      -- coletor | manual
  iniciada_em timestamptz not null default now(),
  concluida_em timestamptz,
  notas_recebidas integer not null default 0,  -- quantas vieram no lote
  notas_novas integer not null default 0,      -- quantas eram inéditas
  ult_nsu text,
  status text not null default 'ok',           -- ok | erro
  detalhe text
);

create index if not exists idx_nfe_sinc_certificado on public.nfe_sincronizacoes (certificado, iniciada_em desc);
create index if not exists idx_nfe_sinc_iniciada on public.nfe_sincronizacoes (iniciada_em desc);

comment on table public.nfe_sincronizacoes is
  'Histórico das varreduras da SEFAZ empurradas pelo coletor — alimenta o painel de status da tela de NF-e.';

alter table public.nfe_sincronizacoes enable row level security;

drop policy if exists full_access_nfe_sincronizacoes on public.nfe_sincronizacoes;
create policy full_access_nfe_sincronizacoes on public.nfe_sincronizacoes
  for all to anon, authenticated using (true) with check (true);

-- Situação da captura por certificado: o que a tela precisa saber em uma linha.
create or replace view public.vw_nfe_status_captura as
select
  c.arquivo               as certificado,
  c.nome,
  c.uf,
  c.ativo,
  coalesce(c.cnpj, c.cpf) as documento,
  case when c.cnpj is not null then 'CNPJ' else 'CPF' end as tipo_documento,
  n.ult_nsu,
  n.atualizado_em         as nsu_atualizado_em,
  (select count(*) from public.nfe_notas x where x.certificado = c.arquivo)      as notas,
  (select max(x.dh_emissao) from public.nfe_notas x where x.certificado = c.arquivo) as ultima_nota,
  s.concluida_em          as ultima_sincronizacao,
  s.status                as ultimo_status,
  s.detalhe               as ultimo_detalhe,
  s.notas_novas           as ultimas_notas_novas
from public.nfe_certificados c
left join public.nfe_controle_nsu n on n.certificado = c.arquivo
left join lateral (
  select concluida_em, status, detalhe, notas_novas
  from public.nfe_sincronizacoes z
  where z.certificado = c.arquivo
  order by z.iniciada_em desc
  limit 1
) s on true;
