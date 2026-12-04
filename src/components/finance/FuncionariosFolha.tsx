import { useState } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { useAppStore } from "@/lib/store";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FolhaPagamento } from "@/types";
import { Banknote, CircleCheck, MinusCircle, Wallet } from "lucide-react";
import { BarraProgresso, EsqueletoTabela, KpiCartao, Selo } from "@/visual";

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

/** Só totais da folha (sem destacar ninguém): bruto, descontos, líquido e quantos estão pagos. */
function totaisDaFolha(folha: readonly FolhaPagamento[]) {
  const soma = (f: (i: FolhaPagamento) => number) =>
    folha.reduce((t, i) => t + (Number(f(i)) || 0), 0);
  const pagos = folha.filter((i) => i.status === "pago").length;
  return {
    bruto: soma((i) => i.salario_bruto),
    descontos: soma((i) => i.descontos),
    liquido: soma((i) => i.salario_liquido),
    pagos,
    total: folha.length,
  };
}

export function FuncionariosFolha() {
  const { activeFazendaId } = useAppStore();
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  const [mes, setMes] = useState(currentMonth.toString());
  const [ano, setAno] = useState(currentYear.toString());
  const [generating, setGenerating] = useState(false);

  const queryStr = `?fazenda_id=${activeFazendaId}&mes=${mes}&ano=${ano}`;
  const {
    data: folha,
    isLoading,
    mutate,
  } = useSWR<FolhaPagamento[]>(activeFazendaId ? `/funcionarios/folha${queryStr}` : null, apiFetch);

  const handleGerarFolha = async () => {
    if (!activeFazendaId) return;
    setGenerating(true);
    try {
      await apiFetch("/funcionarios/folha/gerar", {
        method: "POST",
        body: JSON.stringify({
          fazenda_id: activeFazendaId,
          mes: parseInt(mes),
          ano: parseInt(ano),
        }),
      });
      mutate();
    } catch {
      alert("Erro ao gerar folha de pagamento");
    } finally {
      setGenerating(false);
    }
  };

  if (!activeFazendaId)
    return <div className="vazio texto-corpo text-ink-3">Selecione uma fazenda</div>;

  const totais = folha && folha.length > 0 ? totaisDaFolha(folha) : null;
  const rotuloPeriodo = `${MESES[Number(mes) - 1] ?? mes}/${ano}`;

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Ações: período e gerar a folha */}
      <div className="sup sup--estatico p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <Select value={mes} onValueChange={setMes}>
              <SelectTrigger className="w-[150px]" aria-label="Mês da folha">
                <SelectValue placeholder="Mês" />
              </SelectTrigger>
              <SelectContent>
                {[...Array(12)].map((_, i) => (
                  <SelectItem key={i + 1} value={(i + 1).toString()}>
                    {MESES[i]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={ano} onValueChange={setAno}>
              <SelectTrigger className="w-[100px]" aria-label="Ano da folha">
                <SelectValue placeholder="Ano" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="2024">2024</SelectItem>
                <SelectItem value="2025">2025</SelectItem>
                <SelectItem value="2026">2026</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            onClick={handleGerarFolha}
            disabled={generating || (folha && folha.length > 0)}
            aria-busy={generating || undefined}
            className="gap-2"
          >
            {generating ? (
              <>
                <span aria-hidden className="btn-giro" /> Gerando…
              </>
            ) : (
              "Gerar Folha do Mês"
            )}
          </Button>
        </div>
      </div>

      {/* Totais agregados do período */}
      {totais ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCartao
            rotulo="Salário bruto"
            valor={totais.bruto}
            formato="moeda"
            icone={Wallet}
            apoio={`total de ${rotuloPeriodo}`}
            indice={0}
          />
          <KpiCartao
            rotulo="Descontos"
            valor={totais.descontos}
            formato="moeda"
            icone={MinusCircle}
            apoio={
              totais.bruto > 0
                ? `${((totais.descontos / totais.bruto) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% do bruto`
                : undefined
            }
            indice={1}
          />
          <KpiCartao
            rotulo="Salário líquido"
            valor={totais.liquido}
            formato="moeda"
            icone={Banknote}
            apoio="a pagar no período"
            indice={2}
          />
          <div
            className="sup kpi"
            role="group"
            aria-label="Pagamentos"
            style={{ ["--i" as string]: 3 }}
          >
            <div className="kpi__topo">
              <span
                className="sup__icone bg-accent-soft text-accent-ink"
                style={{ width: 24, height: 24, borderRadius: 8 }}
                aria-hidden
              >
                <CircleCheck size={14} strokeWidth={2} />
              </span>
              <span className="kpi__rotulo">Pagamentos</span>
            </div>
            <span className="kpi__valor">
              {totais.pagos}
              <span className="texto-corpo font-semibold text-ink-3"> de {totais.total}</span>
            </span>
            <div className="kpi__rodape">
              <span className="kpi__apoio">
                {totais.pagos === totais.total
                  ? "folha toda paga"
                  : `${totais.total - totais.pagos} pendente(s)`}
              </span>
            </div>
            <div className="mt-auto pt-1.5">
              <BarraProgresso
                valor={totais.total > 0 ? (totais.pagos / totais.total) * 100 : 0}
                tom={totais.pagos === totais.total ? "ok" : "warn"}
                altura={6}
                rotulo="Parte da folha já paga"
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Tabela */}
      {isLoading ? (
        <EsqueletoTabela linhas={4} colunas={5} rotulo="Carregando a folha" />
      ) : !folha || folha.length === 0 ? (
        <div className="sup sup--estatico vazio">
          <p className="texto-corpo font-semibold text-ink-2">
            Nenhuma folha de pagamento gerada para {mes}/{ano}.
          </p>
          <p className="texto-pequeno text-ink-3">
            Use &quot;Gerar Folha do Mês&quot; para criá-la.
          </p>
        </div>
      ) : (
        <div className="sup sup--estatico rolagem-x min-h-0 overflow-auto">
          <table className="w-full min-w-[640px] text-left texto-pequeno">
            <thead className="sticky top-0 z-[1] bg-surface-sunk/95 backdrop-blur-sm">
              <tr className="border-b border-[var(--sup-linha)]">
                <th className="px-4 py-2.5 texto-micro font-bold uppercase tracking-[.06em] text-ink-3">
                  Funcionário
                </th>
                <th className="px-4 py-2.5 text-right texto-micro font-bold uppercase tracking-[.06em] text-ink-3">
                  Salário Bruto
                </th>
                <th className="px-4 py-2.5 text-right texto-micro font-bold uppercase tracking-[.06em] text-ink-3">
                  Descontos
                </th>
                <th className="px-4 py-2.5 text-right texto-micro font-bold uppercase tracking-[.06em] text-ink-3">
                  Salário Líquido
                </th>
                <th className="px-4 py-2.5 text-center texto-micro font-bold uppercase tracking-[.06em] text-ink-3">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {folha.map((item) => (
                <tr
                  key={item.id}
                  className="tab-linha border-b border-[var(--sup-linha)] last:border-0"
                >
                  <td className="px-4 py-3 font-semibold text-ink">
                    {item.funcionario_nome ?? `${item.funcionario_id.substring(0, 8)}...`}
                  </td>
                  <td className="px-4 py-3 text-right tabular text-ink-2">
                    {formatCurrency(item.salario_bruto)}
                  </td>
                  <td className="px-4 py-3 text-right tabular text-error">
                    {formatCurrency(item.descontos)}
                  </td>
                  <td className="px-4 py-3 text-right font-display font-semibold tabular text-ink">
                    {formatCurrency(item.salario_liquido)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Selo tom={item.status === "pago" ? "ok" : "warn"}>
                      {item.status === "pago" ? "Pago" : "Pendente"}
                    </Selo>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-[var(--sup-linha)] bg-surface-sunk">
                <td className="px-4 py-2.5 texto-micro font-bold uppercase tracking-[.06em] text-ink-3">
                  Total ({totais?.total ?? 0})
                </td>
                <td className="px-4 py-2.5 text-right font-semibold tabular text-ink-2">
                  {formatCurrency(totais?.bruto ?? 0)}
                </td>
                <td className="px-4 py-2.5 text-right font-semibold tabular text-error">
                  {formatCurrency(totais?.descontos ?? 0)}
                </td>
                <td className="px-4 py-2.5 text-right font-display font-bold tabular text-ink">
                  {formatCurrency(totais?.liquido ?? 0)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
