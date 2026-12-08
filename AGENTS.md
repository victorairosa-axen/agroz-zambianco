<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- Fleet/machine operations (abastecimentos, manutencoes, compras_combustivel, compras_insumos) live in `src/lib/frota.server.ts` behind `/api/frota/*`; each record owns at most one `lancamentos_financeiros` row (via `lancamento_financeiro_id` + `ref_externa`) and insumo purchases post stock entries — why: a single path keeps Financeiro/Estoque in sync without duplicate entries.
- Vehicles are `maquinas` rows of type Caminhão/Utilitário; KM and horímetro histories coexist — why: no parallel vehicle registry.
- Date-only fields ("AAAA-MM-DD") are parsed/formatted only via `parseDataLocal`/`formatDate`/`formatDataBR`/`hojeISO` in `src/lib/utils.ts` — why: `new Date("AAAA-MM-DD")` is UTC midnight and shows the previous day in Brazil.
- Maintenance attachments live in the private `manutencao-anexos` bucket + `manutencao_anexos` table, accessed only through `/api/frota/manutencoes/$id/anexos` and `/api/frota/anexos/$id` with signed URLs — why: files stay private and are tied to one maintenance record.
- File imports (Financeiro and Produção) go through the shared wizard `src/components/importacao/AssistenteImportacao.tsx` + `/api/importacao/{validar,confirmar}` (`src/lib/importacao.server.ts`, types in `src/lib/importacao/tipos.ts`); the browser parses files, the server re-validates on confirm, dedupes by business key and is idempotent via `importacoes.chave_envio` — why: one validated path, no duplicate rows on resends.
- New tables and views in `public` must enable RLS, have policies only `to authenticated` (or none, for service-role-only tables) and never `grant … to anon` or a `full_access` policy for `anon` — why: the public (anon) key ships in the app bundle; migration `20261207150207_rls_somente_usuarios_logados.sql` (applied 2026-12-07) closed `anon`, and an editor-generated table would reopen the database to anyone.
- Individual payable/receivable titles imported from spreadsheets live in `titulos_financeiros` (dedup key `tipo+chave`), separate from `lancamentos`/`contas_pagar_previsao`; matrícula is audit-only (`matricula_origem`, nullable `capal_matriculas.matricula`) — why: consolidated multi-matrícula files must import without implicitly changing forecasts, balances or existing entries.
- Each Produção gleba belongs to one `produtores` row via nullable `producao_glebas.produtor_id` (client rule: the leading number of the gleba code defines the producer, edited per gleba on screen); the produtor filter is applied server-side in `recortarPorProdutor` (`src/lib/producao/produtores.ts`), not in the views — why: `vw_producao_*` sum the whole safra and `vw_producao_glebas` (`g.*`) does not expose the new column; integration with Financeiro and frete stay whole-safra.
