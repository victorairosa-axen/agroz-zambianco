# Zambianco Agro — ERP

Plataforma de gestão agrícola da Zambianco, agora como **aplicação única**
(TanStack Start + React 19 + Vite + Tailwind 4 + shadcn/ui), no mesmo padrão do
sistema modelo (`github-model-system`). O antigo par frontend Next.js + backend
FastAPI no Railway foi substituído: as rotas de API rodam no próprio app
(server routes em `src/routes/api.*`) e falam direto com o Supabase.

Módulo **Financeiro** completo: fluxo de caixa, extrato classificável, contas a
pagar (planilha CONTAS 2026), CAPAL por matrícula, financiamentos bancários,
orçamentos por grupo, notas fiscais e importações de arquivos (XLSX/CSV/OFX).
Além de Dashboard, Patrimônio (fazendas, talhões, mapa, máquinas com
depreciação por km), Estoque de insumos e Funcionários/folha.

```
├── src/
│   ├── routes/            # rotas de página (TanStack Router, file-based)
│   │   ├── dashboard.tsx  financeiro.tsx  estoque.tsx  funcionarios.tsx
│   │   ├── patrimonio.tsx patrimonio_.maquinas.$id.tsx
│   │   └── api.*.ts       # rotas de API server-side (substituem o FastAPI)
│   ├── components/        # layout, telas e shadcn/ui
│   ├── lib/               # api client, store (zustand), db.server (Supabase)
│   └── styles.css         # design system (paleta terrosa Zambianco)
├── supabase/
│   ├── migrations/        # schema aplicado no projeto Supabase
│   ├── functions/         # Edge Functions legadas (import-extrato, webhook-notas…)
│   └── exemplos/          # arquivos de exemplo p/ importações
└── api-contract.md        # contrato da API (paths agora sob /api/*)
```

## Banco de dados (Supabase — já provisionado e populado)

Projeto `nlohzfcaybxxtcdknevm` — `https://nlohzfcaybxxtcdknevm.supabase.co`.

- **Schema ERP**: fazendas, talhões, safras, cultivos, categorias, orçamentos,
  lançamentos, insumos/estoque, patrimônio (máquinas + km), funcionários/folha.
- **Financeiro (tela do design)**: `extrato_lancamentos`, `contas_pagar_previsao`,
  `capal_matriculas`, `financiamentos`, `regras_classificacao`,
  `compras_orcamento`, `categorias_extrato`, `contas_bancarias`.
- **Dados reais 2026 já semeados**: 267 lançamentos do extrato de março,
  planilha CONTAS 2026, 4 matrículas CAPAL, 22 financiamentos e 7 regras de
  classificação. RLS habilitado (políticas liberadas para a API).

## Rodando localmente

```bash
npm install
npm run dev        # app + API na porta 8080 (vite dev)
```

Sem variáveis obrigatórias: o servidor usa a chave anon pública do projeto por
padrão. Variáveis opcionais (server-side):

| Variável                    | Uso                                              |
| --------------------------- | ------------------------------------------------ |
| `SUPABASE_URL`              | sobrescreve a URL do projeto Supabase            |
| `SUPABASE_SERVICE_ROLE_KEY` | acesso irrestrito (recomendado em produção)      |
| `ANTHROPIC_API_KEY`         | extração AI de notas fiscais em PDF (opcional)   |

## Build e deploy

```bash
npm run build      # gera .output/ (Nitro, target Cloudflare por padrão)
npm run lint
```

O projeto segue a estrutura do template Lovable/TanStack — pode ser conectado
ao Lovable (deploy gerenciado) ou publicado em qualquer host que rode o output
do Nitro. Não há mais serviços no Railway.

## Build with Lovable

Este projeto está conectado ao [Lovable](https://lovable.dev) — projeto
[6b6f8d08-59b4-4509-b90e-ecb74fa47e4c](https://lovable.dev/projects/6b6f8d08-59b4-4509-b90e-ecb74fa47e4c).
Commits na branch `main` sincronizam com o editor Lovable e vice-versa.
