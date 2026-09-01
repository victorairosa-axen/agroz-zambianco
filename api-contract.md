# API Contract — Zambianco Agro ERP

Contrato da API do ERP. Os endpoints agora são servidos pelo próprio app
(rotas de servidor do TanStack Start em `src/routes/api.*`), não mais por um
backend FastAPI separado.

**Base URL:** `/api` (same-origin — ex.: `GET /api/fazendas`)

---

## Health Check

### `GET /health`
- **Auth:** Não
- **Response:** `{ status: string }`

---

## Fazendas

### `GET /fazendas`
- **Auth:** Sim
- **Response:** `FazendaResponse[]`

### `GET /fazendas/:id`
- **Auth:** Sim
- **Response:** `FazendaResponse`

### `POST /fazendas`
- **Auth:** Sim
- **Body:** `FazendaCreate`
- **Response:** `FazendaResponse` (201)

### `PATCH /fazendas/:id`
- **Auth:** Sim
- **Body:** `FazendaUpdate`
- **Response:** `FazendaResponse`

### `DELETE /fazendas/:id`
- **Auth:** Sim
- **Response:** 204

```typescript
interface FazendaCreate {
  nome: string;
  localizacao?: string;
  area_total_hectares?: number;
}

interface FazendaUpdate {
  nome?: string;
  localizacao?: string;
  area_total_hectares?: number;
}

interface FazendaResponse {
  id: string;
  nome: string;
  localizacao: string | null;
  area_total_hectares: number | null;
  created_at: string;
  updated_at: string;
}
```

---

## Talhões

### `GET /talhoes?fazenda_id=`
- **Auth:** Sim
- **Query:** `fazenda_id?: string`
- **Response:** `TalhaoResponse[]`

### `GET /talhoes/:id`
### `POST /talhoes`
### `PATCH /talhoes/:id`
### `DELETE /talhoes/:id`

```typescript
interface TalhaoCreate {
  fazenda_id: string;
  nome: string;
  area_hectares?: number;
  coordenadas?: GeoJSON.Polygon;
}

interface TalhaoUpdate {
  nome?: string;
  area_hectares?: number;
  coordenadas?: GeoJSON.Polygon;
}

interface TalhaoResponse {
  id: string;
  fazenda_id: string;
  nome: string;
  area_hectares: number | null;
  coordenadas: GeoJSON.Polygon | null;
  created_at: string;
}
```

---

## Safras

### `GET /safras`
### `GET /safras/:id`
### `POST /safras`
### `PATCH /safras/:id`
### `DELETE /safras/:id`

```typescript
interface SafraCreate {
  nome: string;
  ano_inicio: number;
  ano_fim: number;
}

interface SafraUpdate {
  nome?: string;
  ano_inicio?: number;
  ano_fim?: number;
}

interface SafraResponse {
  id: string;
  nome: string;
  ano_inicio: number;
  ano_fim: number;
  created_at: string;
}
```

---

## Cultivos

### `GET /cultivos`
### `GET /cultivos/:id`
### `POST /cultivos`
### `PATCH /cultivos/:id`
### `DELETE /cultivos/:id`

```typescript
interface CultivoCreate { nome: string; }
interface CultivoUpdate { nome?: string; }
interface CultivoResponse {
  id: string;
  nome: string;
  created_at: string;
}
```

---

## Orçamentos

### `GET /orcamentos?fazenda_id=&talhao_id=&safra_id=&ano=&mes=`
### `GET /orcamentos/:id`
### `POST /orcamentos`
### `PATCH /orcamentos/:id`
### `DELETE /orcamentos/:id`

```typescript
interface OrcamentoCreate {
  fazenda_id: string;
  talhao_id?: string;
  safra_id: string;
  cultivo_id?: string;
  categoria_id?: string;
  insumo_id?: string;
  valor_orcado: number;
  ano: number;
  mes?: number;
}

interface OrcamentoUpdate {
  talhao_id?: string;
  cultivo_id?: string;
  categoria_id?: string;
  insumo_id?: string;
  valor_orcado?: number;
  ano?: number;
  mes?: number;
}

interface OrcamentoResponse {
  id: string;
  fazenda_id: string;
  talhao_id: string | null;
  safra_id: string;
  cultivo_id: string | null;
  categoria_id: string | null;
  insumo_id: string | null;
  valor_orcado: number;
  ano: number;
  mes: number | null;
  created_at: string;
}
```

---

## Dashboard

### `GET /dashboard/indicadores`
- **Query:** `fazenda_id?, talhao_id?, safra_id?, cultivo_id?, ano?, mes[]?`
- **Response:** `IndicadoresResponse`

### `GET /dashboard/evolucao-orcamento`
- **Query:** `fazenda_id?, safra_id?, ano?`
- **Response:** `EvolucaoOrcamentoItem[]`

### `GET /dashboard/gastos-por-categoria`
- **Query:** `fazenda_id?, safra_id?`
- **Response:** `GastoPorCategoria[]`

### `GET /dashboard/insumos-comprados`
- **Query:** `fazenda_id?, safra_id?`
- **Response:** `InsumoComprado[]`

```typescript
interface IndicadoresResponse {
  orcamento_inicial: number;
  valor_gasto: number;
  orcamento_livre: number;
  caixa_por_cultivo: CaixaPorCultivo[];
}

interface CaixaPorCultivo {
  cultivo_id: string;
  cultivo_nome: string;
  orcado: number;
  gasto: number;
  livre: number;
}

interface EvolucaoOrcamentoItem {
  mes: number;
  orcado: number;
  gasto: number;
}

interface GastoPorCategoria {
  categoria: string;
  valor: number;
}

interface InsumoComprado {
  insumo_nome: string;
  unidade: string;
  quantidade_total: number;
  valor_total: number;
}
```

---

## Financeiro

### `GET /financeiro/contas-pagar`
- **Query:** `fazenda_id?, status?, data_inicio?, data_fim?`
- **Response:** `LancamentoResponse[]`

### `GET /financeiro/contas-receber`
- **Query:** `fazenda_id?, status?, data_inicio?, data_fim?`
- **Response:** `LancamentoResponse[]`

### `POST /financeiro/lancamentos`
- **Body:** `LancamentoCreate`
- **Response:** `LancamentoResponse` (201)

### `PATCH /financeiro/lancamentos/:id/baixar`
- **Body:** `{ data_baixa: string }`
- **Response:** `LancamentoResponse`

### `POST /financeiro/notas-fiscais/upload`
- **Body:** `multipart/form-data` (file: PDF)
- **Response:** `NotaFiscalResponse` (201)

### `POST /financeiro/notas-fiscais/:id/validar`
- **Body:** `{ extraido_json: object }`
- **Response:** `NotaFiscalResponse`

```typescript
interface LancamentoCreate {
  fazenda_id: string;
  talhao_id?: string;
  safra_id?: string;
  cultivo_id?: string;
  categoria_id: string;
  tipo: 'pagar' | 'receber';
  descricao: string;
  valor: number;
  data_vencimento: string; // YYYY-MM-DD
  nota_fiscal_url?: string;
}

interface LancamentoUpdate {
  talhao_id?: string;
  safra_id?: string;
  cultivo_id?: string;
  categoria_id?: string;
  descricao?: string;
  valor?: number;
  data_vencimento?: string;
  nota_fiscal_url?: string;
}

interface LancamentoResponse {
  id: string;
  fazenda_id: string;
  talhao_id: string | null;
  safra_id: string | null;
  cultivo_id: string | null;
  categoria_id: string;
  tipo: 'pagar' | 'receber';
  descricao: string;
  valor: number;
  data_vencimento: string;
  data_baixa: string | null;
  status: 'programado' | 'baixado';
  nota_fiscal_url: string | null;
  created_at: string;
  updated_at: string;
}

interface NotaFiscalResponse {
  id: string;
  lancamento_id: string | null;
  arquivo_url: string;
  extraido_json: object | null;
  validado: boolean;
  created_at: string;
}
```

---

## Estoque

### `GET /estoque`
- **Query:** `fazenda_id?, talhao_id?, safra_id?, cultivo_id?, insumo_id?`
- **Response:** `EstoqueInsumoResponse[]`

### `POST /estoque/apropriar`
- **Body:** `EstoqueApropriar`
- **Response:** `{ movimentacao: object, alerta_estouro: boolean, quantidade_estoque_atual: number, quantidade_consumida_atual: number }`

### `GET /estoque/alertas`
- **Response:** `EstoqueAlertaResponse[]`

```typescript
interface EstoqueInsumoResponse {
  id: string;
  insumo_id: string;
  fazenda_id: string;
  talhao_id: string | null;
  safra_id: string | null;
  cultivo_id: string | null;
  quantidade_estoque: number;
  quantidade_orcada: number;
  quantidade_consumida: number;
  created_at: string;
  updated_at: string;
}

interface EstoqueApropriar {
  estoque_insumo_id: string;
  quantidade: number;
  obs?: string;
}

interface EstoqueAlertaResponse {
  id: string;
  insumo_id: string;
  fazenda_id: string;
  talhao_id: string | null;
  quantidade_orcada: number;
  quantidade_consumida: number;
}
```

---

## Patrimônio

### `GET /patrimonio/fazendas-mapa`
- **Response:** `(FazendaResponse & { talhoes: TalhaoResponse[] })[]`

### `GET /patrimonio/maquinas?fazenda_id=`
### `GET /patrimonio/maquinas/:id`
### `POST /patrimonio/maquinas`
### `PATCH /patrimonio/maquinas/:id`
### `DELETE /patrimonio/maquinas/:id`

### `POST /patrimonio/maquinas/:id/registrar-km`
- **Body:** `{ km_registrado: number, data_registro?: string, obs?: string }`
- **Response:** `{ km_atual: number, valor_atual: number }`

### `GET /patrimonio/maquinas/:id/historico`
- **Response:** `HistoricoKmResponse[]`

```typescript
interface MaquinaCreate {
  fazenda_id: string;
  nome: string;
  tipo?: string;
  valor_inicial?: number;
  valor_atual?: number;
  km_atual?: number;
  depreciacao_percentual?: number;
  depreciacao_intervalo_km?: number;
}

interface MaquinaResponse {
  id: string;
  fazenda_id: string;
  nome: string;
  tipo: string | null;
  valor_inicial: number;
  valor_atual: number;
  km_atual: number;
  depreciacao_percentual: number;
  depreciacao_intervalo_km: number;
  created_at: string;
  updated_at: string;
}

interface HistoricoKmResponse {
  id: string;
  maquina_id: string;
  km_registrado: number;
  data_registro: string;
  obs: string | null;
  created_at: string;
}
```

---

## Funcionários

### `GET /funcionarios?fazenda_id=`
### `GET /funcionarios/:id`
### `POST /funcionarios`
### `PATCH /funcionarios/:id`
### `DELETE /funcionarios/:id`

### `GET /funcionarios/folha?fazenda_id=&mes=&ano=`
- **Response:** `FolhaResponse[]`

### `POST /funcionarios/folha/gerar`
- **Body:** `{ fazenda_id: string, mes: number, ano: number }`
- **Response:** `FolhaResponse[]` (201)

```typescript
interface FuncionarioCreate {
  fazenda_id: string;
  nome: string;
  cpf: string;
  cargo?: string;
  salario_base?: number;
  data_admissao: string; // YYYY-MM-DD
  ativo?: boolean;
}

interface FuncionarioUpdate {
  nome?: string;
  cargo?: string;
  salario_base?: number;
  data_demissao?: string;
  ativo?: boolean;
}

interface FuncionarioResponse {
  id: string;
  fazenda_id: string;
  nome: string;
  cpf: string;
  cargo: string | null;
  salario_base: number;
  data_admissao: string;
  data_demissao: string | null;
  ativo: boolean;
  created_at: string;
}

interface FolhaResponse {
  id: string;
  funcionario_id: string;
  fazenda_id: string;
  mes: number;
  ano: number;
  salario_bruto: number;
  descontos: number;
  salario_liquido: number;
  status: 'pendente' | 'pago';
  data_pagamento: string | null;
  created_at: string;
}
```

---

## Produção (`/producao`)

Ciclo da safra espelhando as planilhas `CONTABILIDADE_<CULTURA>_SAFRA_<ANO>.xlsx`:
planejamento por gleba, orçamento e preparo (aplicações de insumo), coleta
(romaneios de colheita), frete e o cronograma de vencimentos que alimenta o
contas a pagar do Financeiro. Tabelas `producao_safras`, `producao_glebas`,
`producao_aplicacoes`, `producao_colheita` e `producao_frete`, com as views
`vw_producao_*` (migração 0007).

### `GET /producao/safras`
Lista as safras com área, custo, produção e frete já consolidados
(view `vw_producao_safras`).

```typescript
interface SafraProducaoResponse {
  id: string;
  codigo: string;                 // 'SOJA 25/26', 'INVERNO 2026'
  tipo: 'verao' | 'inverno' | 'safrinha';
  cultura_principal: string | null;
  ano_inicio: number | null;
  ano_fim: number | null;
  status: 'planejamento' | 'em_andamento' | 'finalizada';
  glebas: number;
  area_ha: number; area_alq: number;
  custo_total: number; custo_ha: number; custo_alq: number;
  kg_colhidos: number; viagens: number; kg_por_ha: number;
  frete_total: number;
}
```

### `GET /producao/safras/{id}/dados`
Payload consolidado da tela de Produção — glebas, aplicações, produtividade,
romaneios, frete, cronograma e as agregações por insumo, fornecedor, passada e
imóvel em uma única requisição.

### `POST /producao/glebas` · `PATCH /producao/glebas/{id}` · `DELETE /producao/glebas/{id}`
Gleba da safra (linha do RESUMO). Alterar a área reajusta os totais das
aplicações, já que o custo de cada insumo é `preço/há × área`.

### `POST /producao/aplicacoes` · `PATCH /producao/aplicacoes/{id}` · `DELETE /producao/aplicacoes/{id}`
Insumo lançado na gleba — o item de orçamento/preparo. Basta informar `preco` e
`dose_ha`: `dose_alq`, `preco_ha`, `preco_alq` e os totais são derivados da área
da gleba, reproduzindo as colunas da planilha.

```typescript
interface AplicacaoCreate {
  gleba_id: string;
  aplicacao?: number | null;      // nº da passada; vazio = plantio
  data_aplicacao?: string | null;
  ingrediente_ativo?: string;     // SEMENTE, ADUBO, HERBICIDA, FUNGICIDA…
  nome_comercial?: string;
  preco: number;
  unidade_medida?: string;
  dose_ha: number;
  empresa?: string;               // fornecedor
  vencimento?: string | null;     // alimenta o cronograma financeiro
  status?: 'planejado' | 'aplicado' | 'pago';
}
```

### `POST /producao/colheita` · `PATCH /producao/colheita/{id}` · `DELETE /producao/colheita/{id}`
Romaneio de colheita. Amarra-se à gleba pelo `gleba_codigo` quando ele existe na
safra — e, quando o romaneio não informa, o imóvel e o cultivar vêm dela. Trocar
o `gleba_codigo` no PATCH refaz o vínculo.

### `POST /producao/glebas/lote` · `POST /producao/aplicacoes/lote` · `POST /producao/colheita/lote`
Recebem uma **lista** dos mesmos payloads de criação e gravam tudo numa
requisição só. É o que a tela usa quando se cola um bloco copiado do Excel. As
aplicações em lote já saem com dose/alq, preço/há, preço/alq e totais derivados
da área de cada gleba.

### `GET /producao/safras/{id}/cronograma?ano=2026`
Vencimentos por mês e fornecedor, com a matriz ano × 12 meses.

### `POST /producao/safras/{id}/integrar-financeiro`
Projeta o cronograma do ano na matriz grupo × mês do contas a pagar
(`contas_pagar_previsao`), no grupo indicado. Regravar substitui o grupo.

```typescript
interface IntegrarFinanceiro { ano: number; grupo?: string; substituir?: boolean }
interface IntegrarFinanceiroResponse {
  safra: string; ano: number; grupo: string;
  meses: number[];   // 12 posições
  total: number;
}
```

### `POST /producao/importar`
Responde **501**: a leitura da planilha `CONTABILIDADE_*.xlsx` depende do parser
Python do sistema original (`services/producao_import.py`), ainda não portado.
As grades editáveis e a colagem de blocos do Excel cobrem a digitação. O CRUD de
safra e a duplicação de safra do backend original também ainda não foram
portados (a tela não os utiliza).

---

## NF-e Recebidas

Notas fiscais eletrônicas destinadas aos produtores, capturadas na SEFAZ
(distribuição DFe) pelo coletor local com os certificados digitais. As tabelas
`nfe_notas`, `nfe_certificados` e `nfe_controle_nsu` guardam as notas, os
metadados dos certificados (sem senhas) e o último NSU consultado.

### `GET /nfe`
- **Query:** `certificado?, situacao?, q?, data_inicio?, data_fim?`
- **Response:** `NfeNotaResponse[]` (sem `xml_resumo`; ordenado por emissão desc)

### `POST /nfe/sincronizar`
Ingestão das varreduras da SEFAZ feitas pelo coletor. A consulta à distribuição
DFe exige mTLS com o certificado A1, cuja chave privada não sai da máquina onde
ele está instalado — por isso a captura roda lá e empurra o resultado para cá.

- **Auth:** header `x-nfe-token` (ou `Authorization: Bearer …`) igual ao secret
  `NFE_SYNC_TOKEN` do servidor. Sem o secret configurado a rota responde 503.
- **Body:** `LoteSincronizacao`
- **Response:** `SincronizacaoResponse`

Idempotente: a chave de acesso é a chave primária, então reenviar o mesmo lote
não duplica nota — e ainda atualiza a manifestação (ciência/confirmação) das
que já estavam gravadas. Cada chamada fica registrada em `nfe_sincronizacoes`,
inclusive quando falha, para o painel mostrar que a captura parou.

```typescript
interface LoteSincronizacao {
  certificado: string;        // nome do .pfx, como cadastrado em nfe_certificados
  ult_nsu?: string | null;    // último NSU da varredura; avança nfe_controle_nsu
  origem?: string;            // 'coletor' (padrão) | 'manual'
  notas?: {
    chave: string;            // 44 dígitos
    nsu?: string | null;
    emitente_cnpj?: string | null;
    emitente_nome?: string | null;
    valor?: number | null;
    dh_emissao?: string | null;
    situacao?: string | null; // cSitNFe
    xml_resumo?: string | null;
    ciencia_protocolo?: string | null;
    ciencia_data?: string | null;
    confirmacao_protocolo?: string | null;
    confirmacao_data?: string | null;
  }[];
}

interface SincronizacaoResponse {
  certificado: string;
  recebidas: number;          // quantas vieram no lote
  novas: number;              // quantas eram inéditas
  ult_nsu: string | null;
  sincronizacao_id: string | null;
}
```

O agendamento do coletor (Windows, cron e systemd) está em `scripts/README.md`,
junto com o script `scripts/sincronizar_nfe.py`.

### `GET /nfe/status`
Situação da captura por certificado (view `vw_nfe_status_captura`) e as 20
últimas execuções — alimenta o painel da aba Certificados.

```typescript
interface StatusCapturaResponse {
  captura: {
    certificado: string; nome: string; uf: string | null; ativo: boolean;
    documento: string | null; tipo_documento: 'CNPJ' | 'CPF';
    ult_nsu: string | null; nsu_atualizado_em: string | null;
    notas: number; ultima_nota: string | null;
    ultima_sincronizacao: string | null;
    ultimo_status: 'ok' | 'erro' | null;
    ultimo_detalhe: string | null;
    ultimas_notas_novas: number | null;
  }[];
  execucoes: NfeSincronizacao[];
}
```

### `GET /nfe/certificados`
- **Response:** `NfeCertificadoResponse[]`

```typescript
interface NfeNotaResponse {
  chave: string;            // chave de acesso (44 dígitos)
  nsu: string;
  certificado: string;      // nome do .pfx (sem extensão)
  emitente_cnpj: string | null;
  emitente_nome: string | null;
  valor: number | null;
  dh_emissao: string | null;
  situacao: string;         // cSitNFe: 1 autorizada, 2 denegada, 3 cancelada
  ciencia_protocolo: string | null;
  ciencia_data: string | null;
  confirmacao_protocolo: string | null;
  confirmacao_data: string | null;
  criado_em: string;
}

interface NfeCertificadoResponse {
  arquivo: string;
  nome: string;
  cnpj: string | null;
  cpf: string | null;
  uf: string | null;
  ativo: boolean;
  ult_nsu: string | null;
  nsu_atualizado_em: string | null;
}
```

---

## Usuários

Gestão de usuários e perfis (tabela `public.perfis`, criada pelo trigger
`on_auth_user_created` a cada registro no Supabase Auth). Listagem/consulta
funcionam com a chave anon; criar, alterar e desativar exigem a service role
no servidor — `SUPABASE_SERVICE_ROLE_KEY` (injetada pela integração nativa do
Lovable) ou o secret manual `SERVICE_ROLE_KEY` (o prefixo `SUPABASE_` é
reservado no Lovable). Sem ela, retornam 503. Tela: `/usuarios`.

### `GET /usuarios`
- **Response:** `PerfilResponse[]`

### `GET /usuarios/:id`
- **Response:** `PerfilResponse`

### `POST /usuarios`
- **Body:** `UsuarioCreate`
- **Response:** `PerfilResponse` (201) — cria o usuário no Auth (e-mail já confirmado); o trigger cria o perfil.

### `PATCH /usuarios/:id`
- **Body:** `UsuarioUpdate` — `senha` troca a senha no Auth; demais campos atualizam o perfil.
- **Response:** `PerfilResponse`

### `DELETE /usuarios/:id`
- **Response:** 204 — desativa o perfil (`ativo=false`) e faz soft delete no Auth (histórico preservado).

```typescript
type PapelUsuario = 'admin' | 'gestor' | 'operador';

interface UsuarioCreate {
  nome: string;
  email: string;
  senha: string;
  papel?: PapelUsuario; // default 'operador'
}

interface UsuarioUpdate {
  nome?: string;
  papel?: PapelUsuario;
  ativo?: boolean;
  senha?: string;
}

interface PerfilResponse {
  id: string; // = auth.users.id
  nome: string;
  email: string;
  papel: PapelUsuario;
  ativo: boolean;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}
```

---

## Nota Extração (Serviço Interno)

### `POST /nota-extracao/extrair`
> Chamado internamente pelo endpoint de upload de notas fiscais.
> Usa Claude claude-sonnet-4-6 para extrair dados de PDFs de notas fiscais brasileiras.

```typescript
// Shape retornado em extraido_json:
interface NotaExtraidaJSON {
  fornecedor: string;
  cnpj_fornecedor: string;
  data_emissao: string;
  numero_nota: string;
  valor_total: number;
  itens: {
    descricao: string;
    quantidade: number;
    unidade: string;
    valor_unitario: number;
    valor_total: number;
  }[];
}
```
