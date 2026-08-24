-- NF-e recebidas via SEFAZ (distribuição DFe) — importadas do coletor legado (SQLite)
-- Aplicada no projeto nlohzfcaybxxtcdknevm em 21/08/2026 (migração "nfe_recebidas");
-- os dados (190 notas, controle de NSU e metadados dos 5 certificados) foram
-- importados na sequência. Senhas de certificado NÃO são versionadas nem
-- armazenadas no banco — ficam apenas no coletor local que consulta a SEFAZ.

-- Certificados digitais usados na consulta (metadados apenas — senhas NUNCA aqui)
create table if not exists public.nfe_certificados (
  arquivo text primary key,             -- nome do arquivo .pfx (sem extensão)
  nome text not null,
  cnpj text,
  cpf text,
  uf text,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
comment on table public.nfe_certificados is 'Certificados .pfx do coletor de NF-e (metadados; senhas ficam fora do banco e do git).';

-- Notas recebidas (resNFe da distribuição DFe)
create table if not exists public.nfe_notas (
  chave text primary key,
  nsu text not null,
  certificado text not null references public.nfe_certificados(arquivo),
  emitente_cnpj text,
  emitente_nome text,
  valor numeric(15,2),
  dh_emissao timestamptz,
  situacao text not null default '1',   -- cSitNFe: 1 autorizada, 2 denegada, 3 cancelada
  xml_resumo text,
  ciencia_protocolo text,
  ciencia_data timestamptz,
  confirmacao_protocolo text,
  confirmacao_data timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists idx_nfe_notas_certificado on public.nfe_notas (certificado);
create index if not exists idx_nfe_notas_dh_emissao on public.nfe_notas (dh_emissao desc);

-- Último NSU consultado por certificado
create table if not exists public.nfe_controle_nsu (
  certificado text primary key references public.nfe_certificados(arquivo),
  ult_nsu text not null,
  atualizado_em timestamptz not null default now()
);

-- RLS no padrão das demais tabelas do ERP (API server-side com chave anon)
alter table public.nfe_certificados enable row level security;
alter table public.nfe_notas enable row level security;
alter table public.nfe_controle_nsu enable row level security;

drop policy if exists full_access_nfe_certificados on public.nfe_certificados;
create policy full_access_nfe_certificados on public.nfe_certificados for all to anon, authenticated using (true) with check (true);
drop policy if exists full_access_nfe_notas on public.nfe_notas;
create policy full_access_nfe_notas on public.nfe_notas for all to anon, authenticated using (true) with check (true);
drop policy if exists full_access_nfe_controle_nsu on public.nfe_controle_nsu;
create policy full_access_nfe_controle_nsu on public.nfe_controle_nsu for all to anon, authenticated using (true) with check (true);
