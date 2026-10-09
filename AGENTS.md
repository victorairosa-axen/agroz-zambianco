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
