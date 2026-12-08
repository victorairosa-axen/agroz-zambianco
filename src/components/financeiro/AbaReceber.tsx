import { CalendarClock, Divide, Plus, Trophy, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KpiCartao, Selo } from "@/visual";
import { dataBr, fmt } from "./comum";
import { LINHA, NUM, TH } from "./estilos";
import { TitulosReais } from "./TitulosReais";
import { Cartao, FaixaAtrasos } from "./ui";
import type { Financeiro } from "./useFinanceiro";

export function AbaReceber({ fin }: { fin: Financeiro }) {
  const { calc, entradas, entradasMes, maiorEntrada, novo, periodoLabel, setNovo, setNovoAberto } =
    fin;
  const programado = calc.extrato
    .filter((r) => r.origem === "programado")
    .reduce((a, b) => a + b.v, 0);
  return (
    <>
      <TitulosReais tipo="receber" />
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-3">
        <KpiCartao
          rotulo={`Recebido ${periodoLabel}`}
          valor={entradas}
          formato="moeda"
          icone={Wallet}
          apoio={`${entradasMes.length} créditos no extrato`}
          indice={0}
        />
        <KpiCartao
          rotulo="Programado a receber"
          valor={programado}
          formato="moeda"
          icone={CalendarClock}
          apoio="Recebimentos futuros cadastrados"
          indice={1}
        />
        <KpiCartao
          rotulo="Maior recebimento"
          valor={maiorEntrada?.v ?? 0}
          formato="moeda"
          icone={Trophy}
          apoio={maiorEntrada?.fornecedor ?? "—"}
          indice={2}
        />
        {/* 4º bloco só no celular (grade de 2): mesmos créditos do extrato já carregado */}
        <div className="contents lg:hidden">
          <KpiCartao
            rotulo="Média por crédito"
            valor={entradasMes.length ? entradas / entradasMes.length : 0}
            formato="moeda"
            icone={Divide}
            apoio={`${entradasMes.length} créditos em ${periodoLabel}`}
            indice={3}
          />
        </div>
      </div>

      <FaixaAtrasos tipo="receber" />

      <Cartao
        indice={3}
        titulo={`Contas a receber — ${periodoLabel}`}
        subtitulo="Créditos conciliados no extrato e recebimentos programados"
        acoes={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setNovo({ ...novo, tipo: "entrada" });
              setNovoAberto(true);
            }}
          >
            <Plus aria-hidden /> Conta a receber
          </Button>
        }
      >
        <div className="rolagem-x">
          <table className="w-full border-collapse texto-pequeno">
            <thead className="bg-surface-sunk">
              <tr>
                <th className={`${TH} pl-5`}>Data</th>
                <th className={TH}>Pagador</th>
                <th className={TH}>Categoria</th>
                <th className={TH}>Observação</th>
                <th className={`${TH} text-center`}>Situação</th>
                <th className={`${TH} pr-5 text-right`}>Valor</th>
              </tr>
            </thead>
            <tbody>
              {entradasMes.map((r) => (
                <tr key={r.id} className={LINHA}>
                  <td className="whitespace-nowrap py-2.5 pl-5 pr-3 font-display tabular text-ink-2">
                    {dataBr(r.data)}
                  </td>
                  <td className="px-3 py-2.5 font-medium text-ink">{r.fornecedor || "—"}</td>
                  <td className="px-3 py-2.5 text-ink-2">{r.categoria || "—"}</td>
                  <td className="px-3 py-2.5 texto-mini text-ink-3">{r.observacao || "—"}</td>
                  <td className="px-3 py-2.5 text-center">
                    <Selo tom="ok">Recebido</Selo>
                  </td>
                  <td className={`${NUM} py-2.5 pl-3 pr-5 font-semibold text-ok`}>R$ {fmt(r.v)}</td>
                </tr>
              ))}
              {entradasMes.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center texto-pequeno text-ink-3">
                    Nenhum crédito em {periodoLabel}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="sup__rodape texto-mini text-ink-3">
          Cadastre recebimentos futuros pela ação acima ou importe a planilha de vendas.
        </div>
      </Cartao>
    </>
  );
}
