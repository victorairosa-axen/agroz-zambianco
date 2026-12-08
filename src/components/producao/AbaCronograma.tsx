import { useState } from "react";
import { motion } from "motion/react";
import { CalendarRange, ListChecks, Send } from "lucide-react";
import { mono } from "@/components/producao/grade";
import { BotaoSalvar, FaixaDetalhe, NumerosDetalhe, Superficie } from "@/visual";
import { compact, dataBr, fmt, inputStyle, linhaStyle, num, rotuloCampo, th } from "./comum";
import type { Producao } from "./useProducao";

const thFixo: React.CSSProperties = {
  ...th,
  background: "var(--surface-sunk)",
  borderBottom: "1px solid var(--border)",
};

const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

/** Tom da célula pela fração do maior mês: a mesma escala de calor (verdes) dos tokens. */
function calor(v: number, max: number): { fundo: string; texto: string } {
  if (v <= 0) return { fundo: "transparent", texto: "var(--ink-4)" };
  const t = v / max;
  if (t < 0.25) return { fundo: "var(--heat-1)", texto: "var(--ink)" };
  if (t < 0.5) return { fundo: "var(--heat-2)", texto: "var(--ink)" };
  if (t < 0.75) return { fundo: "var(--heat-3)", texto: "#fff" };
  return { fundo: "var(--heat-4)", texto: "#fff" };
}

export function AbaCronograma({ fin }: { fin: Producao }) {
  const {
    D,
    anoIntegra,
    filtrandoProdutor,
    grupoIntegra,
    integrarComFinanceiro,
    setAnoIntegra,
    setGrupoIntegra,
  } = fin;
  // mês aberto na faixa de detalhe (só visual)
  const [mesSel, setMesSel] = useState<{ ano: number; mes: number } | null>(null);

  const maxMes = Math.max(1, ...D.cronograma_matriz.flatMap((l) => l.meses));
  const doMes = mesSel
    ? D.cronograma.filter((v) => v.ano === mesSel.ano && v.mes === mesSel.mes)
    : [];
  const valorMes = doMes.reduce((a, v) => a + num(v.valor), 0);
  const pagoMes = doMes.reduce((a, v) => a + num(v.valor_pago), 0);
  const temPago = doMes.some((v) => v.valor_pago !== null);
  const nomeMes = mesSel ? `${MESES[mesSel.mes - 1] ?? mesSel.mes} de ${mesSel.ano}` : "";
  const ehDoMes = (ano: number, mes: number) => mesSel?.ano === ano && mesSel.mes === mes;

  return (
    <>
      <Superficie
        titulo="Vencimentos por mês"
        subtitulo={`O que a safra ${D.safra.codigo} compromete, pelo vencimento negociado com cada fornecedor. Clique num mês para ver o detalhe.`}
        icone={<CalendarRange className="size-4" />}
        className="overflow-hidden"
      >
        <div className="rolagem-x -mx-4 border-t border-[var(--sup-linha)]">
          <table
            style={{ width: "100%", minWidth: 860, fontSize: 12.5, borderCollapse: "collapse" }}
          >
            <thead>
              <tr style={{ background: "var(--surface-sunk)" }}>
                <th style={{ ...th, padding: "10px 16px" }}>Ano</th>
                {D.meses.map((m) => (
                  <th key={m} style={{ ...th, textAlign: "center", padding: "10px 4px" }}>
                    {m}
                  </th>
                ))}
                <th style={{ ...th, textAlign: "right", padding: "10px 16px" }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {D.cronograma_matriz.map((linha) => (
                <tr key={linha.ano} style={linhaStyle}>
                  <td style={{ padding: "9px 16px", fontWeight: 700, fontFamily: mono }}>
                    {linha.ano}
                  </td>
                  {linha.meses.map((v, i) => {
                    const c = calor(v, maxMes);
                    const sel = ehDoMes(linha.ano, i + 1);
                    return (
                      <td key={i} style={{ padding: "5px 3px" }}>
                        {v > 0 ? (
                          <motion.button
                            type="button"
                            onClick={() => setMesSel(sel ? null : { ano: linha.ano, mes: i + 1 })}
                            aria-pressed={sel}
                            aria-label={`${MESES[i] ?? i + 1} de ${linha.ano}: R$ ${fmt(v)}`}
                            title={`R$ ${fmt(v)}`}
                            className="block h-9 w-full cursor-pointer rounded-lg px-1 text-center outline-none focus-visible:ring-2 focus-visible:ring-accent"
                            style={{
                              background: c.fundo,
                              color: c.texto,
                              fontFamily: mono,
                              fontSize: 11.5,
                              fontWeight: 600,
                              boxShadow: sel
                                ? "0 0 0 2px var(--surface), 0 0 0 4px var(--accent-ink)"
                                : undefined,
                            }}
                            initial={{ opacity: 0, scale: 0.85 }}
                            animate={{ opacity: 1, scale: 1 }}
                            whileHover={{ scale: 1.06 }}
                            whileTap={{ scale: 0.96 }}
                            transition={{
                              type: "spring",
                              stiffness: 420,
                              damping: 24,
                              delay: i * 0.02,
                            }}
                          >
                            {compact(v)}
                          </motion.button>
                        ) : (
                          <span
                            className="block text-center"
                            style={{ color: "var(--ink-4)", fontFamily: mono, fontSize: 11.5 }}
                          >
                            —
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td
                    style={{
                      padding: "9px 16px",
                      textAlign: "right",
                      fontFamily: mono,
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {fmt(linha.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {D.cronograma_matriz.length === 0 ? (
          <div className="vazio texto-pequeno text-ink-3">
            Nenhum vencimento lançado — a safra ainda não tem insumos com data de pagamento.
          </div>
        ) : (
          <FaixaDetalhe
            aberta={mesSel !== null}
            chave={mesSel ? `${mesSel.ano}-${mesSel.mes}` : "nada"}
            titulo={nomeMes}
            aoFechar={() => setMesSel(null)}
          >
            <NumerosDetalhe
              itens={[
                { rotulo: "Valor no mês", valor: `R$ ${fmt(valorMes)}` },
                { rotulo: "Vencimentos", valor: String(doMes.length) },
                {
                  rotulo: "Fornecedores",
                  valor: String(new Set(doMes.map((v) => v.empresa)).size),
                },
                ...(temPago
                  ? [{ rotulo: "Já pago", valor: `R$ ${fmt(pagoMes)}`, tom: "ok" as const }]
                  : []),
              ]}
            />
            {doMes.length > 0 && (
              <ul className="mt-3 divide-y divide-[var(--sup-linha)] rounded-lg bg-[rgba(255,255,255,.7)] text-[12.5px]">
                {doMes.slice(0, 8).map((v, i) => (
                  <li
                    key={`${v.vencimento}-${v.empresa}-${i}`}
                    className="flex items-baseline gap-3 px-3 py-1.5"
                  >
                    <span className="w-[78px] shrink-0 text-ink-3" style={{ fontFamily: mono }}>
                      {dataBr(v.vencimento)}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">
                      {v.empresa}
                    </span>
                    <span className="text-ink-3">{v.itens} itens</span>
                    <span className="font-semibold text-ink" style={{ fontFamily: mono }}>
                      {fmt(v.valor)}
                    </span>
                  </li>
                ))}
                {doMes.length > 8 && (
                  <li className="px-3 py-1.5 text-ink-3">
                    e mais {doMes.length - 8} vencimentos na lista abaixo
                  </li>
                )}
              </ul>
            )}
          </FaixaDetalhe>
        )}
      </Superficie>

      <Superficie
        titulo="Levar para o contas a pagar"
        subtitulo="Projeta os vencimentos do ano escolhido na matriz grupo × mês da tela Financeiro. Regravar substitui o grupo, sem duplicar."
        icone={<Send className="size-4" />}
        indice={1}
      >
        <div className="flex flex-wrap items-end gap-3.5">
          <label className="flex min-w-[120px] flex-col gap-1.5">
            <span className={rotuloCampo}>Ano</span>
            <select
              value={anoIntegra}
              onChange={(e) => setAnoIntegra(Number(e.target.value))}
              style={{ ...inputStyle, cursor: "pointer" }}
            >
              {(D.cronograma_matriz.length
                ? D.cronograma_matriz.map((l) => l.ano)
                : [anoIntegra]
              ).map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-[180px] flex-1 flex-col gap-1.5 sm:flex-none">
            <span className={rotuloCampo}>Grupo no financeiro</span>
            <input
              value={grupoIntegra}
              onChange={(e) => setGrupoIntegra(e.target.value.toUpperCase())}
              style={inputStyle}
            />
          </label>
          <BotaoSalvar
            className="h-[38px] px-4"
            disabled={D.cronograma_matriz.length === 0 || filtrandoProdutor}
            aoSalvar={async () => {
              // a integração já avisa o resultado; aqui só o botão mostra salvo ou erro
              if (!(await integrarComFinanceiro())) throw new Error("integração recusada");
            }}
          >
            Integrar ao financeiro
          </BotaoSalvar>
        </div>
        {filtrandoProdutor && (
          <p className="mt-2.5 text-[12px] text-ink-3">
            Com um produtor escolhido, o cronograma acima mostra só as glebas dele. A integração
            leva a safra inteira: para integrar, volte para Todos os produtores.
          </p>
        )}
      </Superficie>

      <Superficie
        titulo="Vencimentos detalhados"
        subtitulo={
          mesSel ? `Por data e fornecedor · ${nomeMes} em destaque` : "Por data e fornecedor"
        }
        icone={<ListChecks className="size-4" />}
        className="overflow-hidden"
        indice={2}
      >
        <div
          className="-mx-4 -mb-3.5 border-t border-[var(--sup-linha)]"
          style={{ maxHeight: 460, overflow: "auto" }}
        >
          <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ position: "sticky", top: 0, zIndex: 2 }}>
                <th style={{ ...thFixo, padding: "10px 16px" }}>Vencimento</th>
                <th style={thFixo}>Fornecedor</th>
                <th style={{ ...thFixo, textAlign: "right" }}>Itens</th>
                <th style={{ ...thFixo, textAlign: "right", padding: "10px 16px" }}>Valor</th>
              </tr>
            </thead>
            <tbody>
              {D.cronograma.map((v, i) => {
                const destaque = ehDoMes(v.ano, v.mes);
                return (
                  <motion.tr
                    key={`${v.vencimento}-${v.empresa}-${i}`}
                    className="tab-linha"
                    initial={i < 30 ? { opacity: 0 } : false}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3, delay: Math.min(i, 30) * 0.015 }}
                    style={{
                      ...linhaStyle,
                      background: destaque ? "rgba(61,122,79,.08)" : undefined,
                    }}
                  >
                    <td
                      style={{
                        padding: "11px 16px",
                        fontFamily: mono,
                        boxShadow: destaque ? "inset 3px 0 0 var(--accent)" : undefined,
                      }}
                    >
                      {dataBr(v.vencimento)}
                    </td>
                    <td style={{ padding: "11px 10px", fontWeight: 500 }}>{v.empresa}</td>
                    <td
                      style={{
                        padding: "11px 10px",
                        textAlign: "right",
                        fontFamily: mono,
                        color: "var(--ink-3)",
                      }}
                    >
                      {v.itens}
                    </td>
                    <td
                      style={{
                        padding: "11px 16px",
                        textAlign: "right",
                        fontFamily: mono,
                        fontWeight: 600,
                      }}
                    >
                      {fmt(v.valor)}
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Superficie>
    </>
  );
}
