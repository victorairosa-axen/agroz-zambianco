import { motion } from "motion/react";
import { CalendarRange, CheckCheck, Hourglass, Landmark } from "lucide-react";
import { KpiCartao, MOLA_SUAVE, escalonar } from "@/visual";
import { ANO_REF, compact, fmt } from "./comum";
import { LINHA, NUM, TH, brl } from "./estilos";
import { Cartao } from "./ui";
import type { Financeiro } from "./useFinanceiro";

export function AbaFinanciamentos({ fin }: { fin: Financeiro }) {
  const { D, anos, compromissoAno, pagoFinanc } = fin;
  const fins = D.financiamentos ?? [];
  const porAno = anos.map((a) => fins.reduce((s, f) => s + (f.parcelas?.[String(a)] ?? 0), 0));
  const maxAno = Math.max(1, ...porAno);
  const pctPago = compromissoAno ? (pagoFinanc / compromissoAno) * 100 : 0;
  const totalContratos = porAno.reduce((a, b) => a + b, 0);
  return (
    <>
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-3">
        <KpiCartao
          rotulo={`Compromisso ${ANO_REF}`}
          valor={compromissoAno}
          formato="moeda"
          icone={Landmark}
          apoio={`${fins.length} operações ativas`}
          indice={0}
        />
        <KpiCartao
          rotulo={`Já pago em ${ANO_REF}`}
          valor={pagoFinanc}
          formato="moeda"
          icone={CheckCheck}
          apoio={`Baixas conciliadas no extrato · ${fmt(pctPago, 1)}% do ano`}
          indice={1}
        />
        <KpiCartao
          rotulo="Saldo a pagar"
          valor={compromissoAno - pagoFinanc}
          formato="moeda"
          icone={Hourglass}
          apoio="Restante do exercício"
          indice={2}
        />
        {/* 4º bloco só no celular (grade de 2): o mesmo total do rodapé da tabela */}
        <div className="contents lg:hidden">
          <KpiCartao
            rotulo="Total dos contratos"
            valor={totalContratos}
            formato="moeda"
            icone={CalendarRange}
            apoio={`Próximos ${anos.length} anos · ${fins.length} operações`}
            indice={3}
          />
        </div>
      </div>

      <Cartao
        indice={3}
        titulo="Despesas bancárias · contratos"
        subtitulo="Parcelas anuais por operação — valores podem sofrer alteração conforme taxas"
      >
        <div className="overflow-auto">
          <table className="w-full min-w-[1240px] border-collapse texto-mini">
            <thead className="bg-surface-sunk">
              <tr>
                <th className={`${TH} pl-5`}>Banco</th>
                <th className={TH}>Operação</th>
                <th className={TH}>Item financiado</th>
                <th className={`${TH} text-right`}>Contrato</th>
                <th className={`${TH} text-center`}>Dia base</th>
                {anos.map((a) => (
                  <th
                    key={a}
                    className={`${TH} px-2 text-right ${a === ANO_REF ? "text-accent-ink" : ""}`}
                  >
                    {a}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {fins.map((f) => (
                <tr key={f.titulo} className={LINHA}>
                  <td className="whitespace-nowrap py-2.5 pl-5 pr-3 font-semibold text-ink">
                    {f.banco}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-display tabular text-ink-2">
                    {f.titulo}
                  </td>
                  <td className="px-3 py-2.5 text-ink-2">{f.item}</td>
                  <td className={`${NUM} px-3 py-2.5`}>{fmt(f.valor_contrato)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-center text-ink-3">
                    {f.dia_base}
                  </td>
                  {anos.map((a) => {
                    const v = f.parcelas?.[String(a)];
                    return (
                      <td
                        key={a}
                        className={`${NUM} px-2 py-2.5 ${v ? "text-ink" : "text-ink-4"} ${
                          a === ANO_REF ? "bg-[rgba(61,122,79,.06)]" : ""
                        }`}
                      >
                        {v ? fmt(v) : "—"}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="border-t-2 border-border bg-accent-soft">
                <td colSpan={5} className={`${TH} py-3 pl-5 text-ink`}>
                  Valor anual
                </td>
                {porAno.map((v, i) => (
                  <td key={anos[i]} className={`${NUM} px-2 py-3 align-bottom font-semibold`}>
                    {/* mini-barra do peso de cada ano no total dos contratos */}
                    <span className="mb-1 ml-auto flex h-6 w-3 flex-col justify-end overflow-hidden rounded-sm bg-[rgba(61,122,79,.12)]">
                      <motion.span
                        className="block w-full rounded-sm bg-accent"
                        initial={{ height: 0 }}
                        animate={{ height: `${(v / maxAno) * 100}%` }}
                        transition={{ ...MOLA_SUAVE, delay: escalonar(i, 0.04, 0.1) }}
                        title={`${anos[i]}: R$ ${compact(v)}`}
                      />
                    </span>
                    {fmt(v)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <div className="sup__rodape texto-mini text-ink-3">
          Total dos contratos nos próximos {anos.length} anos:{" "}
          <b className="font-display tabular text-ink">{brl(totalContratos)}</b>
        </div>
      </Cartao>
    </>
  );
}
