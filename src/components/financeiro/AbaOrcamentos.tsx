import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CircleX } from "lucide-react";
import { BotaoSalvar, Legenda, MOLA, RankingBarras, SAIDA, Selo } from "@/visual";
import { ANO_REF, fmt } from "./comum";
import { CAMPO, ROTULO, brl } from "./estilos";
import { Cartao } from "./ui";
import type { Financeiro } from "./useFinanceiro";

/** Situação do grupo pelo consumo do orçado (mesmos limites de cor da tabela antiga: 80% e 100%). */
const situacao = (pct: number) =>
  pct > 100
    ? ({ tom: "error", texto: "Estourado", cor: "var(--error)" } as const)
    : pct > 80
      ? ({ tom: "warn", texto: "Atenção", cor: "var(--warn)" } as const)
      : ({ tom: "ok", texto: "Dentro", cor: "var(--accent)" } as const);

export function AbaOrcamentos({ fin }: { fin: Financeiro }) {
  const { D, alertaCompra, compra, lancarCompra, orcamentoRows, setCompra, totalAnoPagar } = fin;
  const maximo = Math.max(100, ...orcamentoRows.map((o) => o.pct));
  const estourados = orcamentoRows.filter((o) => o.pct > 100).length;
  const alertaEstouro = alertaCompra?.startsWith("Compra registrada com estouro") ?? false;

  return (
    <>
      <Cartao
        indice={0}
        titulo={`Orçamento ${D?.ano ?? ANO_REF} por grupo`}
        subtitulo="Compras lançadas consomem o orçado; ao ultrapassar, o financeiro é notificado. Toque num grupo para lançar uma compra nele."
        acoes={
          <>
            {estourados ? (
              <Selo tom="error">
                {estourados} {estourados === 1 ? "grupo estourado" : "grupos estourados"}
              </Selo>
            ) : null}
            <span className="font-display texto-corpo font-semibold tabular text-ink">
              Orçado ano {brl(totalAnoPagar)}
            </span>
          </>
        }
      >
        <div className="flex flex-col gap-3 px-5 py-4">
          <RankingBarras
            rotulo="Consumo do orçado por grupo"
            maximo={maximo}
            formatar={(v) => `${fmt(v, 1)}%`}
            selecionado={compra.grupo}
            aoClicar={(it) => setCompra({ ...compra, grupo: it.id })}
            dicaClique={(it) => `Lançar compra em ${it.rotulo}`}
            itens={orcamentoRows.map((o) => {
              const s = situacao(o.pct);
              return {
                id: o.grupo,
                rotulo: o.grupo,
                valor: o.pct,
                cor: s.cor,
                apoio: (
                  <span className="inline-flex flex-wrap items-center gap-x-1.5">
                    <span
                      className={
                        s.tom === "ok" ? "" : s.tom === "warn" ? "text-warn" : "text-error"
                      }
                    >
                      {s.texto}
                    </span>
                    · {brl(o.usado)} de {brl(o.orcado)} · disponível{" "}
                    <span className={o.saldo < 0 ? "text-error" : ""}>{brl(o.saldo)}</span>
                  </span>
                ),
                marcadores: [{ valor: 100, rotulo: "Orçado (100%)", cor: "var(--ink)" }],
              };
            })}
          />
          <Legenda
            itens={[
              { rotulo: "Dentro do orçado", cor: "var(--accent)" },
              { rotulo: "Acima de 80%", cor: "var(--warn)" },
              { rotulo: "Estourado", cor: "var(--error)" },
              { rotulo: "Marca: 100% do orçado", cor: "var(--ink)" },
            ]}
          />
        </div>
      </Cartao>

      <Cartao
        indice={1}
        className="overflow-visible"
        titulo="Lançar compra contra o orçamento"
        subtitulo="Se o valor ultrapassar o orçado do grupo, é obrigatório justificar"
      >
        <form
          className="flex flex-col gap-3.5 px-5 py-4"
          onSubmit={(e) => e.preventDefault()}
          noValidate
        >
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-[200px] flex-1 flex-col gap-1.5">
              <span className={ROTULO}>Grupo</span>
              <select
                value={compra.grupo}
                onChange={(e) => setCompra({ ...compra, grupo: e.target.value })}
                className={`${CAMPO} h-10 cursor-pointer`}
              >
                {(D.previsao ?? []).map((g) => (
                  <option key={g.grupo} value={g.grupo}>
                    {g.grupo}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-[160px] flex-1 flex-col gap-1.5">
              <span className={ROTULO}>Valor da compra (R$)</span>
              <input
                value={compra.valor}
                onChange={(e) => setCompra({ ...compra, valor: e.target.value })}
                placeholder="0,00"
                inputMode="decimal"
                className={`${CAMPO} h-10 font-display tabular`}
              />
            </label>
            <label className="flex min-w-[240px] flex-[2] flex-col gap-1.5">
              <span className={ROTULO}>Justificativa</span>
              <input
                value={compra.obs}
                onChange={(e) => setCompra({ ...compra, obs: e.target.value })}
                placeholder="Obrigatória em caso de estouro"
                className={`${CAMPO} h-10`}
              />
            </label>
            <BotaoSalvar
              type="submit"
              className="h-10! px-5 texto-corpo"
              aoSalvar={async () => {
                if (!(await lancarCompra())) throw new Error("não lançou");
              }}
            >
              Lançar compra
            </BotaoSalvar>
          </div>
          <AnimatePresence initial={false}>
            {alertaCompra && (
              <motion.div
                key={alertaCompra}
                role="alert"
                initial={{ opacity: 0, y: -6, height: 0 }}
                animate={{ opacity: 1, y: 0, height: "auto", transition: MOLA }}
                exit={{ opacity: 0, height: 0, transition: SAIDA }}
                className="overflow-hidden"
              >
                <div
                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-3 texto-pequeno ${
                    alertaEstouro
                      ? "border-[rgba(168,100,28,.35)] bg-warn-soft text-warn"
                      : "border-[rgba(185,64,64,.35)] bg-error-soft text-error-strong"
                  }`}
                >
                  {alertaEstouro ? (
                    <AlertTriangle size={16} className="shrink-0" aria-hidden />
                  ) : (
                    <CircleX size={16} className="shrink-0" aria-hidden />
                  )}
                  {alertaCompra}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </form>
      </Cartao>
    </>
  );
}
