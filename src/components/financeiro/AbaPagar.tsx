import { ANO_REF, compact, fmt, parseValorBr } from "./comum";
import { LINHA, NUM, TH, brl } from "./estilos";
import { Cartao, FaixaAtrasos, IndicadorSalvar } from "./ui";
import { useEstadoLinhas } from "./useEstadoLinhas";
import type { Financeiro } from "./useFinanceiro";
import { TitulosReais } from "./TitulosReais";

const COL_FIXA = "sticky left-0 z-[1] whitespace-nowrap";

export function AbaPagar({ fin }: { fin: Financeiro }) {
  const { D, MESES, editarCelula, financMesArr, mesRef, totaisMes, totalAnoPagar } = fin;
  const { estados, salvar } = useEstadoLinhas();
  const atual = mesRef - 1;
  const colMes = (mi: number) => (mi === atual ? "bg-[rgba(61,122,79,.06)]" : "");

  return (
    <>
      <TitulosReais tipo="pagar" />
      <Cartao
        indice={0}
        titulo={`Contas a pagar e gastos fixos · ${D?.ano ?? ANO_REF}`}
        subtitulo="Edite uma célula e pressione Enter (ou saia dela) para salvar o valor previsto do mês"
        acoes={
          <span className="font-display texto-corpo font-semibold tabular text-ink">
            Total ano {brl(totalAnoPagar)}
          </span>
        }
      >
        <div className="overflow-auto">
          <table className="w-full min-w-[1320px] border-collapse texto-mini">
            <thead className="bg-surface-sunk">
              <tr>
                <th className={`${TH} ${COL_FIXA} bg-surface-sunk pl-5`}>Grupo</th>
                {MESES.map((m, mi) => (
                  <th
                    key={m}
                    className={`${TH} px-2 text-right ${mi === atual ? "text-accent-ink" : ""}`}
                  >
                    {m}
                  </th>
                ))}
                <th className={`${TH} pr-5 text-right text-accent-ink`}>Total</th>
              </tr>
            </thead>
            <tbody>
              {(D.previsao ?? []).map((g) => (
                <tr key={g.grupo} className={LINHA}>
                  <td className={`${COL_FIXA} bg-surface py-2 pl-5 pr-3 font-semibold text-ink`}>
                    {g.grupo}
                  </td>
                  {g.meses.map((v, mi) => {
                    const chave = `${g.grupo}#${mi}`;
                    const estado = estados[chave];
                    return (
                      <td key={mi} className={`px-1 py-1 text-right ${colMes(mi)}`}>
                        <span className="relative block">
                          <input
                            aria-label={`${g.grupo}, ${MESES[mi]}`}
                            defaultValue={v ? fmt(v) : ""}
                            onBlur={(e) => {
                              if (parseValorBr(e.target.value) !== v) {
                                const txt = e.target.value;
                                void salvar(chave, () => editarCelula(g.grupo, mi + 1, txt));
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                            }}
                            className={`h-[30px] w-full min-w-[88px] rounded-md border bg-transparent pr-1.5 ${estado ? "pl-5" : "pl-1.5"} text-right font-display tabular outline-none transition-[border-color,box-shadow,background-color] hover:border-border focus:border-accent focus:bg-surface focus:ring-[3px] focus:ring-accent-soft ${
                              estado === "erro" ? "border-error" : "border-transparent"
                            } ${v ? "text-ink" : "text-ink-4"}`}
                          />
                          <span className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2">
                            <IndicadorSalvar estado={estado} rotulo={`${g.grupo} ${MESES[mi]}`} />
                          </span>
                        </span>
                      </td>
                    );
                  })}
                  <td className={`${NUM} py-2 pl-3 pr-5 font-semibold`}>
                    {fmt(g.meses.reduce((a, b) => a + b, 0))}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-border bg-surface-sunk">
                <td className={`${COL_FIXA} ${TH} bg-surface-sunk py-3 pl-5 text-ink-2`}>
                  Financiamentos
                </td>
                {financMesArr.map((f, i) => (
                  <td key={i} className={`${NUM} px-2 py-3 text-info ${colMes(i)}`}>
                    {f ? fmt(f) : "—"}
                  </td>
                ))}
                <td className={`${NUM} py-3 pl-3 pr-5 font-semibold text-info`}>
                  {fmt(financMesArr.reduce((a, b) => a + b, 0))}
                </td>
              </tr>
              <tr className="border-t border-border bg-accent-soft">
                <td className={`${COL_FIXA} ${TH} bg-accent-soft py-3 pl-5 text-ink`}>Total mês</td>
                {totaisMes.map((t, i) => (
                  <td key={i} className={`${NUM} px-2 py-3 font-semibold`}>
                    {compact(t)}
                  </td>
                ))}
                <td className={`${NUM} py-3 pl-3 pr-5 font-bold text-accent-ink`}>
                  {compact(totaisMes.reduce((a, b) => a + b, 0))}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Cartao>

      <FaixaAtrasos tipo="pagar" />

      <Cartao
        indice={1}
        titulo="CAPAL — detalhamento por matrícula"
        subtitulo="Janeiro e fevereiro somados em todas as matrículas"
      >
        <div className="overflow-auto">
          <table className="w-full min-w-[1180px] border-collapse texto-mini">
            <thead className="bg-surface-sunk">
              <tr>
                <th className={`${TH} pl-5`}>Matrícula</th>
                {MESES.map((m, mi) => (
                  <th
                    key={m}
                    className={`${TH} px-2 text-right ${mi === atual ? "text-accent-ink" : ""}`}
                  >
                    {m}
                  </th>
                ))}
                <th className={`${TH} pr-5 text-right text-accent-ink`}>Total</th>
              </tr>
            </thead>
            <tbody>
              {(D.capal ?? []).map((row) => (
                <tr key={row.matricula} className={LINHA}>
                  <td className="whitespace-nowrap py-2.5 pl-5 pr-3 font-semibold text-ink">
                    {row.matricula}
                  </td>
                  {row.meses.map((v, i) => (
                    <td
                      key={i}
                      className={`${NUM} px-2 py-2.5 ${v ? "text-ink" : "text-ink-4"} ${colMes(i)}`}
                    >
                      {v ? fmt(v) : "—"}
                    </td>
                  ))}
                  <td className={`${NUM} py-2.5 pl-3 pr-5 font-semibold`}>
                    {fmt(row.meses.reduce((a, b) => a + b, 0))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Cartao>
    </>
  );
}
