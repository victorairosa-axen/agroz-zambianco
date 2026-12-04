import { LayoutGroup, motion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useId } from "react";
import { MOLA } from "./movimento";
import { TAMANHOS_PAGINA, faixaDaPagina, paginasVisiveis, totalPaginas } from "./logicaPaginacao";

const fmt = (n: number) => n.toLocaleString("pt-BR");

const botao =
  "relative inline-grid h-8 min-w-8 place-items-center rounded-lg px-2 texto-pequeno font-semibold tabular text-ink-2 transition-colors " +
  "hover:bg-[rgba(26,23,19,.055)] hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent " +
  "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent";

/**
 * Paginação de tabela: "x–y de N", tamanho de página, anterior/próxima e números de página.
 * O estado vive fora (normalmente na URL, ver `paginacao.ts`). A página atual tem um cursor que desliza com mola.
 */
export function Paginacao({
  pagina,
  tamanho,
  total,
  aoMudarPagina,
  aoMudarTamanho,
  rotulo = "Paginação",
  tamanhos = TAMANHOS_PAGINA,
  carregando,
  item = ["item", "itens"],
}: {
  /** Página atual, a partir de 1. */
  pagina: number;
  tamanho: number;
  /** Total de linhas do conjunto inteiro (não só da página). */
  total: number;
  aoMudarPagina: (pagina: number) => void;
  aoMudarTamanho?: ((tamanho: number) => void) | undefined;
  rotulo?: string | undefined;
  tamanhos?: readonly number[] | undefined;
  /** Nova página a caminho: mantém a atual visível e indica a espera. */
  carregando?: boolean | undefined;
  /** Singular e plural do que está sendo contado (ex.: ['cobrança', 'cobranças']). */
  item?: [string, string] | undefined;
}) {
  const grupo = useId();
  const idTamanho = useId();
  const paginas = totalPaginas(total, tamanho);
  const atual = Math.min(Math.max(1, pagina), paginas);
  const { de, ate } = faixaDaPagina(atual, tamanho, total);

  return (
    <nav
      aria-label={rotulo}
      aria-busy={carregando || undefined}
      className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 texto-pequeno text-ink-3"
    >
      <span className="tabular" aria-live="polite">
        {total > 0 ? (
          <>
            <strong className="font-display font-semibold text-ink">
              {fmt(de)}–{fmt(ate)}
            </strong>{" "}
            de {fmt(total)} {total === 1 ? item[0] : item[1]}
          </>
        ) : (
          `Nenhum ${item[0]}`
        )}
      </span>
      {aoMudarTamanho ? (
        <span className="flex items-center gap-1.5">
          <label htmlFor={idTamanho}>Por página</label>
          <select
            id={idTamanho}
            value={tamanho}
            onChange={(e) => aoMudarTamanho(Number(e.target.value))}
            className="h-7 rounded-md border border-border bg-surface-sunk px-1.5 texto-pequeno font-medium text-ink outline-none transition-[border-color,box-shadow] hover:border-border-strong focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)]"
          >
            {tamanhos.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </span>
      ) : null}
      <LayoutGroup id={grupo}>
        <ul className="ml-auto flex items-center gap-0.5">
          <li>
            <button
              type="button"
              className={botao}
              aria-label="Página anterior"
              disabled={atual <= 1}
              onClick={() => aoMudarPagina(atual - 1)}
            >
              <ChevronLeft size={15} aria-hidden />
            </button>
          </li>
          {paginasVisiveis(atual, paginas).map((p, i) =>
            p === "reticencias" ? (
              <li
                key={`r${i}`}
                aria-hidden
                className="inline-grid h-8 min-w-6 place-items-center text-ink-4"
              >
                …
              </li>
            ) : (
              <li key={p}>
                <button
                  type="button"
                  className={`${botao}${p === atual ? " text-ink" : ""}`}
                  aria-label={`Página ${p}`}
                  aria-current={p === atual ? "page" : undefined}
                  onClick={() => {
                    if (p !== atual) aoMudarPagina(p);
                  }}
                >
                  {p === atual ? (
                    <motion.span
                      layoutId="pagina-cursor"
                      transition={MOLA}
                      aria-hidden
                      className="absolute inset-0 rounded-lg border border-[rgba(245,147,33,.35)] bg-accent-soft"
                    />
                  ) : null}
                  <span className="relative">{p}</span>
                </button>
              </li>
            ),
          )}
          <li>
            <button
              type="button"
              className={botao}
              aria-label="Próxima página"
              disabled={atual >= paginas}
              onClick={() => aoMudarPagina(atual + 1)}
            >
              <ChevronRight size={15} aria-hidden />
            </button>
          </li>
        </ul>
      </LayoutGroup>
    </nav>
  );
}
