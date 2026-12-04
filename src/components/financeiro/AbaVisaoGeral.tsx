import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { ArrowDownLeft, ArrowUpRight, CalendarClock, Scale } from "lucide-react";
import {
  FaixaDetalhe,
  KpiCartao,
  Legenda,
  MOLA_SUAVE,
  NumerosDetalhe,
  RankingBarras,
  Selo,
  escalonar,
} from "@/visual";
import { ANO_REF, compact, fmt } from "./comum";
import { LINHA, NUM, TH, brl } from "./estilos";
import { Cartao } from "./ui";
import type { Financeiro } from "./useFinanceiro";

export function AbaVisaoGeral({ fin }: { fin: Financeiro }) {
  const {
    D,
    MESES,
    calc,
    catList,
    doMes,
    entradas,
    filtros,
    grupoRows,
    maxBar,
    mesRef,
    periodoLabel,
    previstoMes,
    previstoPorMes,
    realizadoPorMes,
    saidas,
  } = fin;
  const [aberto, setAberto] = useState<number | null>(null);

  // Série só para o mini-gráfico das entradas (mesma base do extrato já carregado).
  const entradasPorMes = useMemo(() => {
    const m = new Array<number>(12).fill(0);
    for (const r of calc.extrato)
      if (r.tipo === "entrada") m[Number(r.data.slice(5, 7)) - 1]! += r.v;
    return m;
  }, [calc.extrato]);
  const ate = (s: number[]) => s.slice(0, mesRef);
  const resultado = entradas - saidas;

  const nEnt = doMes.filter((r) => r.tipo === "entrada").length;
  const nSai = doMes.filter((r) => r.tipo === "saida").length;
  const ano = D?.ano ?? ANO_REF;
  const prevAberto = aberto != null ? (previstoPorMes[aberto] ?? 0) : 0;
  const realAberto = aberto != null ? (realizadoPorMes[aberto] ?? 0) : 0;

  return (
    <>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCartao
          rotulo={`Entradas ${periodoLabel}`}
          valor={entradas}
          formato="moeda"
          icone={ArrowDownLeft}
          apoio={`${nEnt} créditos conciliados`}
          serie={ate(entradasPorMes)}
          indice={0}
        />
        <KpiCartao
          rotulo={`Saídas ${periodoLabel}`}
          valor={saidas}
          formato="moeda"
          icone={ArrowUpRight}
          apoio={`${nSai} débitos conciliados`}
          serie={ate(realizadoPorMes)}
          indice={1}
        />
        <KpiCartao
          rotulo="Resultado do mês"
          valor={resultado}
          formato="moeda"
          icone={Scale}
          apoio={
            <Selo tom={resultado < 0 ? "error" : "ok"}>
              {resultado < 0 ? "Consumo de caixa no período" : "Geração de caixa no período"}
            </Selo>
          }
          serie={ate(entradasPorMes.map((e, i) => e - (realizadoPorMes[i] ?? 0)))}
          indice={2}
        />
        <KpiCartao
          rotulo="Previsto a pagar"
          valor={previstoMes ?? 0}
          formato="moeda"
          icone={CalendarClock}
          apoio="Contas fixas + financiamentos do mês"
          serie={previstoPorMes}
          indice={3}
        />
      </div>

      <div
        className="grid-resp-2"
        style={{ "--colunas": "minmax(0,1.55fr) minmax(0,1fr)" } as React.CSSProperties}
      >
        <Cartao
          indice={4}
          titulo={`Previsto × realizado ${ano}`}
          subtitulo="Contas a pagar + financiamentos contra o extrato conciliado. Toque num mês para ver o detalhe."
          acoes={
            <Legenda
              itens={[
                { rotulo: "Previsto", cor: "var(--heat-2)" },
                { rotulo: "Realizado", cor: "var(--accent)" },
              ]}
            />
          }
        >
          <div className="px-5 pb-4 pt-4">
            <div
              className="grid h-[200px] grid-cols-12 items-end gap-1 sm:gap-2"
              role="group"
              aria-label={`Previsto e realizado por mês em ${ano}`}
            >
              {MESES.map((m, mi) => {
                const sel = aberto === mi;
                const apagado = aberto != null && !sel;
                const prev = previstoPorMes[mi] ?? 0;
                const real = realizadoPorMes[mi] ?? 0;
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={sel}
                    aria-label={`${m}: previsto R$ ${compact(prev)}, realizado R$ ${compact(real)}`}
                    title={`${m} · previsto R$ ${compact(prev)} · realizado R$ ${compact(real)}`}
                    onClick={() => setAberto(sel ? null : mi)}
                    className={`flex h-full items-end gap-[3px] rounded-md px-0.5 pt-1 transition-colors hover:bg-[rgba(61,122,79,.06)] focus-visible:outline-2 focus-visible:outline-accent ${
                      sel ? "bg-accent-soft" : ""
                    }`}
                  >
                    {[
                      { v: prev, cor: "var(--heat-2)" },
                      { v: real, cor: "var(--accent)" },
                    ].map((b, k) => (
                      <motion.span
                        key={k}
                        className="block flex-1 rounded-t-[4px]"
                        style={{ background: b.cor }}
                        initial={{ height: "2%" }}
                        animate={{
                          height: `${Math.max(2, (b.v / maxBar) * 100)}%`,
                          opacity: apagado ? 0.4 : 1,
                        }}
                        transition={{ ...MOLA_SUAVE, delay: escalonar(mi, 0.03, k * 0.04) }}
                      />
                    ))}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 grid grid-cols-12 gap-1 border-t border-[var(--sup-linha)] pt-2 sm:gap-2">
              {MESES.map((m, mi) => (
                <span
                  key={m}
                  className={`text-center text-[10px] font-bold tracking-[0.06em] ${
                    mi === mesRef - 1 ? "text-accent-ink" : "text-ink-4"
                  }`}
                >
                  {m}
                </span>
              ))}
            </div>
            <FaixaDetalhe
              aberta={aberto != null}
              chave={String(aberto)}
              titulo={`${aberto != null ? MESES[aberto] : ""}/${ano}`}
              aoFechar={() => setAberto(null)}
            >
              <NumerosDetalhe
                itens={[
                  { rotulo: "Previsto", valor: brl(prevAberto) },
                  { rotulo: "Realizado", valor: brl(realAberto) },
                  {
                    rotulo: realAberto > prevAberto ? "Acima do previsto" : "Abaixo do previsto",
                    valor: brl(Math.abs(prevAberto - realAberto)),
                    tom: realAberto > prevAberto ? "error" : "ok",
                  },
                  {
                    rotulo: "Executado",
                    valor: prevAberto ? `${fmt((realAberto / prevAberto) * 100, 1)}%` : "—",
                  },
                ]}
              />
              {aberto != null && aberto !== mesRef - 1 ? (
                <button
                  type="button"
                  className="mt-3 texto-pequeno font-semibold text-accent-ink underline-offset-4 hover:underline"
                  onClick={() => filtros[0]?.onChange(String(aberto + 1))}
                >
                  Filtrar a tela por {MESES[aberto]}
                </button>
              ) : null}
            </FaixaDetalhe>
          </div>
        </Cartao>

        <Cartao
          indice={5}
          titulo="Saídas por categoria"
          subtitulo={`${periodoLabel} · ${brl(saidas)}`}
        >
          <div className="px-5 py-4">
            {catList.length === 0 ? (
              <p className="texto-pequeno text-ink-3">Sem saídas no período.</p>
            ) : (
              <RankingBarras
                rotulo={`Saídas por categoria em ${periodoLabel}`}
                formatar={(v) => `R$ ${compact(v)}`}
                itens={catList.map(([nome, valor]) => ({
                  id: nome,
                  rotulo: nome,
                  valor,
                  cor: nome === "SEM CATEGORIA" ? "var(--warn)" : "var(--accent)",
                }))}
              />
            )}
          </div>
        </Cartao>
      </div>

      <Cartao
        indice={6}
        titulo={`Orçado × realizado por grupo — ${periodoLabel}`}
        acoes={<span className="texto-mini text-ink-3">Base: planilha CONTAS {ano}</span>}
      >
        <div className="rolagem-x">
          <table className="w-full border-collapse texto-pequeno">
            <thead className="bg-surface-sunk">
              <tr>
                <th className={`${TH} pl-5`}>Grupo</th>
                <th className={TH}>Natureza</th>
                <th className={`${TH} text-right`}>Orçado</th>
                <th className={`${TH} text-right`}>Realizado</th>
                <th className={`${TH} text-right`}>Saldo</th>
                <th className={`${TH} w-[200px] pr-5`}>
                  <span className="sr-only">Consumo do orçado</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {grupoRows.map((g, i) => {
                const estouro = g.saldo < 0;
                return (
                  <tr key={g.grupo} className={LINHA}>
                    <td className="py-2.5 pl-5 pr-3 font-semibold text-ink">{g.grupo}</td>
                    <td className="px-3 py-2.5 text-ink-3">{g.tipo}</td>
                    <td className={`${NUM} px-3 py-2.5`}>{fmt(g.orcado)}</td>
                    <td className={`${NUM} px-3 py-2.5`}>{fmt(g.realizado)}</td>
                    <td
                      className={`${NUM} px-3 py-2.5 font-semibold ${estouro ? "text-error" : "text-ok"}`}
                    >
                      {fmt(g.saldo)}
                    </td>
                    <td className="py-2.5 pl-3 pr-5">
                      <div className="flex items-center gap-2">
                        <div className="trilho relative min-w-[90px] flex-1" style={{ height: 6 }}>
                          <motion.div
                            className="trilho__barra"
                            style={{ background: estouro ? "var(--error)" : "var(--accent)" }}
                            initial={{ width: 0 }}
                            animate={{ width: `${g.pct.toFixed(1)}%` }}
                            transition={{ ...MOLA_SUAVE, delay: escalonar(i, 0.04, 0.1) }}
                          />
                        </div>
                        {estouro ? <Selo tom="error">Estouro</Selo> : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Cartao>
    </>
  );
}
