import { Fragment, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, Search, Tags, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BarraSelecao, BotaoAcao, EXPO, MOLA, MOLA_SUAVE, SAIDA, Selo } from "@/visual";
import { dataBr, fmt } from "./comum";
import { CAMPO, LINHA, NUM, ROTULO, TH } from "./estilos";
import { Cartao, IndicadorSalvar } from "./ui";
import { useEstadoLinhas } from "./useEstadoLinhas";
import type { Financeiro } from "./useFinanceiro";

export function AbaExtrato({ fin }: { fin: Financeiro }) {
  const {
    D,
    classificar,
    doMes,
    filtrados,
    filtroCat,
    filtroTipo,
    limit,
    q,
    setFiltroCat,
    setFiltroTipo,
    setLimit,
    setQ,
    somaEnt,
    somaSai,
  } = fin;
  const { estados, salvar } = useEstadoLinhas();
  const [abertas, setAbertas] = useState<Record<string, boolean>>({});
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>({});
  // null = ainda não escolheu: o lote só aplica depois de uma escolha explícita.
  const [catLote, setCatLote] = useState<string | null>(null);
  const [lote, setLote] = useState<{ feitas: number; total: number } | null>(null);

  const visiveis = filtrados.slice(0, limit);
  const idsMarcados = visiveis.filter((r) => marcadas[r.id]).map((r) => r.id);
  const todasMarcadas = visiveis.length > 0 && idsMarcados.length === visiveis.length;

  function marcarTodas(sim: boolean) {
    const n: Record<string, boolean> = {};
    if (sim) for (const r of visiveis) n[r.id] = true;
    setMarcadas(n);
  }

  /** Classificação em lote só na tela: cada linha grava pela mesma chamada, uma de cada vez. */
  async function aplicarLote() {
    const ids = idsMarcados;
    if (!ids.length || lote || catLote === null) return;
    if (
      catLote === "" &&
      !confirm(`Remover a categoria de ${ids.length} ${ids.length === 1 ? "linha" : "linhas"}?`)
    )
      return;
    let ok = 0;
    const falharam: string[] = [];
    setLote({ feitas: 0, total: ids.length });
    for (const [i, id] of ids.entries()) {
      if (await salvar(id, () => classificar(id, catLote, true))) ok++;
      else falharam.push(id);
      setLote({ feitas: i + 1, total: ids.length });
    }
    setLote(null);
    const falhas = ids.length - ok;
    if (falhas)
      toast.error(
        `${ok} de ${ids.length} linhas classificadas; ${falhas} falharam (marcadas com ×). Tente de novo nessas.`,
      );
    else
      toast.success(
        catLote
          ? `${ok} ${ok === 1 ? "linha classificada" : "linhas classificadas"} como ${catLote}`
          : `Categoria removida de ${ok} ${ok === 1 ? "linha" : "linhas"}`,
      );
    // Depois do lote, só as que falharam continuam marcadas, para tentar de novo.
    setMarcadas(Object.fromEntries(falharam.map((id) => [id, true])));
  }

  return (
    <Cartao indice={0} rotulo="Extrato e classificação">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-[var(--sup-linha)] px-4 py-3.5">
        <label className="relative min-w-[240px] flex-1">
          <span className="sr-only">Buscar</span>
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-4"
            aria-hidden
          />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setLimit(50);
            }}
            placeholder="Buscar fornecedor, histórico ou observação"
            className={`${CAMPO} pl-9`}
          />
        </label>
        <select
          aria-label="Categoria"
          value={filtroCat}
          onChange={(e) => {
            setFiltroCat(e.target.value);
            setLimit(50);
          }}
          className={`${CAMPO} w-auto max-w-[240px] cursor-pointer`}
        >
          <option value="TODAS">Todas as categorias</option>
          <option value="SEM">⚠ Sem categoria</option>
          {D.categorias.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <BarraSelecao
          rotulo="Tipo de lançamento"
          tamanho="sm"
          ativa={filtroTipo as "TODOS" | "entrada" | "saida"}
          aoTrocar={(id) => {
            setFiltroTipo(id);
            setLimit(50);
          }}
          opcoes={[
            { id: "TODOS", rotulo: "Tudo" },
            { id: "entrada", rotulo: "Entradas" },
            { id: "saida", rotulo: "Saídas" },
          ]}
        />
        <span className="ml-auto font-display texto-mini tabular text-ink-3">
          {filtrados.length} de {doMes.length} linhas
        </span>
      </div>

      {/* barra do lote: aparece quando há linhas marcadas */}
      <AnimatePresence initial={false}>
        {idsMarcados.length > 0 && (
          <motion.div
            key="lote"
            className="overflow-hidden border-b border-[var(--sup-linha)] bg-accent-soft"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: { ...MOLA_SUAVE, opacity: EXPO } }}
            exit={{ height: 0, opacity: 0, transition: SAIDA }}
          >
            <div className="flex flex-wrap items-center gap-2.5 px-4 py-3">
              <Tags size={16} className="text-accent-ink" aria-hidden />
              <span className="texto-pequeno font-semibold text-accent-ink">
                {idsMarcados.length}{" "}
                {idsMarcados.length === 1 ? "linha marcada" : "linhas marcadas"}
              </span>
              <label className="flex items-center gap-2">
                <span className={ROTULO}>Classificar como</span>
                <select
                  value={catLote ?? "__escolha__"}
                  onChange={(e) => setCatLote(e.target.value)}
                  disabled={!!lote}
                  className={`${CAMPO} h-8 w-auto max-w-[220px] cursor-pointer bg-surface`}
                >
                  <option value="__escolha__" disabled>
                    Escolha…
                  </option>
                  <option value="">— sem categoria —</option>
                  {D.categorias.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <BotaoAcao
                variante="primary"
                tamanho="sm"
                carregando={!!lote}
                disabled={catLote === null}
                onClick={() => void aplicarLote()}
              >
                Aplicar às {idsMarcados.length}
              </BotaoAcao>
              {lote ? (
                <span
                  className="font-display texto-mini tabular text-accent-ink"
                  aria-live="polite"
                >
                  {lote.feitas} de {lote.total}
                </span>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setMarcadas({})}>
                  <X aria-hidden /> Limpar
                </Button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-h-[620px] overflow-auto">
        <table className="w-full min-w-[920px] border-collapse texto-pequeno">
          <thead className="sticky top-0 z-[2] bg-surface-sunk shadow-[0_1px_0_var(--border)]">
            <tr>
              <th className={`${TH} w-10 pl-4 pr-1`}>
                <input
                  type="checkbox"
                  aria-label="Marcar todas as linhas visíveis"
                  checked={todasMarcadas}
                  ref={(el) => {
                    if (el) el.indeterminate = idsMarcados.length > 0 && !todasMarcadas;
                  }}
                  onChange={(e) => marcarTodas(e.target.checked)}
                  className="size-4 cursor-pointer accent-[var(--accent)]"
                />
              </th>
              <th className={`${TH} pl-1`}>Data</th>
              <th className={TH}>Histórico</th>
              <th className={TH}>Fornecedor / favorecido</th>
              <th className={TH}>Categoria</th>
              <th className={TH}>Observação</th>
              <th className={`${TH} pr-5 text-right`}>Valor</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((r) => {
              const aberta = !!abertas[r.id];
              const marcada = !!marcadas[r.id];
              const semCat = !r.categoria;
              return (
                <Fragment key={r.id}>
                  <tr
                    className={`${LINHA} ${
                      marcada
                        ? "bg-[rgba(61,122,79,.07)]"
                        : semCat
                          ? "bg-[rgba(168,100,28,.05)]"
                          : ""
                    }`}
                  >
                    <td className="py-2 pl-4 pr-1">
                      <input
                        type="checkbox"
                        aria-label={`Marcar a linha de ${dataBr(r.data)}, ${r.fornecedor ?? r.historico ?? ""}`}
                        checked={marcada}
                        onChange={(e) =>
                          setMarcadas((m) => {
                            const n = { ...m };
                            if (e.target.checked) n[r.id] = true;
                            else delete n[r.id];
                            return n;
                          })
                        }
                        className="size-4 cursor-pointer accent-[var(--accent)]"
                      />
                    </td>
                    <td className="whitespace-nowrap py-2 pl-1 pr-3">
                      <button
                        type="button"
                        aria-expanded={aberta}
                        aria-label={`${aberta ? "Recolher" : "Abrir"} o detalhe da linha`}
                        onClick={() => setAbertas((a) => ({ ...a, [r.id]: !aberta }))}
                        className="inline-flex items-center gap-1 rounded-md py-0.5 pr-1 font-display tabular text-ink-2 hover:text-ink"
                      >
                        <motion.span animate={{ rotate: aberta ? 90 : 0 }} transition={MOLA}>
                          <ChevronRight size={14} aria-hidden />
                        </motion.span>
                        {dataBr(r.data)}
                      </button>
                    </td>
                    <td className="max-w-[240px] truncate whitespace-nowrap px-3 py-2 text-ink-3">
                      {r.historico}
                    </td>
                    <td className="px-3 py-2 font-medium text-ink">{r.fornecedor || "—"}</td>
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-1.5">
                        <select
                          aria-label="Categoria da linha"
                          value={r.categoria ?? ""}
                          onChange={(e) => {
                            const cat = e.target.value;
                            void salvar(r.id, () => classificar(r.id, cat));
                          }}
                          disabled={estados[r.id] === "salvando"}
                          className={`h-[30px] max-w-[210px] cursor-pointer rounded-lg border px-2 texto-mini text-ink-2 outline-none transition focus:border-accent focus:ring-[3px] focus:ring-accent-soft disabled:opacity-60 ${
                            semCat
                              ? "border-[rgba(168,100,28,.45)] bg-warn-soft"
                              : "border-border bg-surface-sunk"
                          }`}
                        >
                          <option value="">— sem categoria —</option>
                          {D.categorias.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <IndicadorSalvar estado={estados[r.id]} rotulo="Categoria" />
                      </span>
                    </td>
                    <td className="px-3 py-2 texto-mini text-ink-3">{r.observacao || "—"}</td>
                    <td
                      className={`${NUM} py-2 pl-3 pr-5 font-semibold ${
                        r.tipo === "entrada" ? "text-ok" : "text-error"
                      }`}
                    >
                      {r.tipo === "entrada" ? "+ " : "− "}
                      {fmt(r.v)}
                    </td>
                  </tr>
                  <AnimatePresence initial={false}>
                    {aberta && (
                      <tr key="detalhe" className="bg-surface-sunk">
                        <td colSpan={7} className="p-0">
                          <motion.div
                            className="overflow-hidden"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{
                              height: "auto",
                              opacity: 1,
                              transition: { ...MOLA_SUAVE, opacity: EXPO },
                            }}
                            exit={{ height: 0, opacity: 0, transition: SAIDA }}
                          >
                            <dl className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-6 gap-y-3 px-5 py-3.5 pl-[52px]">
                              {[
                                ["Histórico completo", r.historico || "—"],
                                ["Fornecedor / favorecido", r.fornecedor || "—"],
                                ["Observação", r.observacao || "—"],
                                ["Origem", r.origem || "—"],
                              ].map(([rot, val]) => (
                                <div key={rot} className="min-w-0">
                                  <dt className={ROTULO}>{rot}</dt>
                                  <dd className="mt-0.5 break-words texto-pequeno text-ink">
                                    {val}
                                  </dd>
                                </div>
                              ))}
                              <div className="min-w-0">
                                <dt className={ROTULO}>Situação</dt>
                                <dd className="mt-1">
                                  {semCat ? (
                                    <Selo tom="warn">Sem categoria</Selo>
                                  ) : (
                                    <Selo tom="ok">{r.categoria}</Selo>
                                  )}
                                </dd>
                              </div>
                            </dl>
                          </motion.div>
                        </td>
                      </tr>
                    )}
                  </AnimatePresence>
                </Fragment>
              );
            })}
            {visiveis.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center texto-pequeno text-ink-3">
                  Nenhuma linha com esses filtros.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="sup__rodape justify-between">
        <Button
          variant="outline"
          size="sm"
          disabled={limit >= filtrados.length}
          onClick={() => setLimit(limit + 50)}
        >
          Carregar mais 50
        </Button>
        <div className="flex flex-wrap gap-x-5 gap-y-1 font-display texto-pequeno tabular">
          <span className="text-ok">Entradas R$ {fmt(somaEnt)}</span>
          <span className="text-error">Saídas R$ {fmt(somaSai)}</span>
          <span className="font-semibold text-ink">Saldo R$ {fmt(somaEnt - somaSai)}</span>
        </div>
      </div>
    </Cartao>
  );
}
