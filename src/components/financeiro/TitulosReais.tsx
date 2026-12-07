import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { Card } from "@/components/ui/card";

interface Titulo {
  id: string;
  contraparte: string | null;
  descricao: string | null;
  documento: string | null;
  data_vencimento: string | null;
  valor_titulo: number;
  valor_pago: number;
  valor_pendente: number;
  situacao: string;
}

const brl = (valor: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(valor) || 0);
const data = (valor: string | null) =>
  valor
    ? new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(
        new Date(`${valor.slice(0, 10)}T00:00:00Z`),
      )
    : "Sem vencimento";

export function TitulosReais({ tipo }: { tipo: "pagar" | "receber" }) {
  const {
    data: titulos,
    error,
    isLoading,
    mutate,
  } = useSWR<Titulo[]>(`/financeiro/titulos?tipo=${tipo}&visao=pendentes`, apiFetch);
  const totalAberto = (titulos ?? []).reduce((s, t) => s + Number(t.valor_pendente || 0), 0);
  const vencidos = (titulos ?? []).filter(
    (t) =>
      t.data_vencimento && t.data_vencimento.slice(0, 10) < new Date().toISOString().slice(0, 10),
  );
  const totalVencido = vencidos.reduce((s, t) => s + Number(t.valor_pendente || 0), 0);
  const rotulo = tipo === "pagar" ? "Fornecedores" : "Pagadores";

  return (
    <Card className="overflow-hidden p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-ink">
            Títulos reais {tipo === "pagar" ? "a pagar" : "a receber"}
          </h2>
          <p className="texto-mini text-ink-3">
            Fonte: títulos importados com saldo pendente ou parcial.
          </p>
        </div>
        <div className="flex gap-4 texto-pequeno">
          <span>
            Em aberto <b className="tabular-nums">{brl(totalAberto)}</b>
          </span>
          <span>
            Vencido <b className="tabular-nums text-error">{brl(totalVencido)}</b>
          </span>
        </div>
      </div>
      {error ? (
        <p role="alert" className="pt-3 texto-pequeno text-error">
          Não foi possível ler os títulos.{" "}
          <button className="underline" onClick={() => void mutate()}>
            Tentar novamente
          </button>
        </p>
      ) : null}
      <div className="mt-3 max-h-[420px] overflow-auto">
        <table className="w-full text-left texto-mini">
          <thead className="sticky top-0 bg-surface-sunk text-ink-3">
            <tr>
              <th className="py-2 pr-3">Vencimento</th>
              <th className="pr-3">{rotulo}</th>
              <th className="pr-3">Descrição / documento</th>
              <th className="pr-3 text-right">Título</th>
              <th className="pr-3 text-right">Pago/recebido</th>
              <th className="text-right">Em aberto</th>
            </tr>
          </thead>
          <tbody>
            {(titulos ?? []).map((t) => (
              <tr key={t.id} className="border-b border-border/60">
                <td className="whitespace-nowrap py-2 pr-3">{data(t.data_vencimento)}</td>
                <td className="max-w-48 truncate pr-3">{t.contraparte || "—"}</td>
                <td className="max-w-64 truncate pr-3">{t.descricao || t.documento || "—"}</td>
                <td className="whitespace-nowrap pr-3 text-right tabular-nums">
                  {brl(t.valor_titulo)}
                </td>
                <td className="whitespace-nowrap pr-3 text-right tabular-nums">
                  {brl(t.valor_pago)}
                </td>
                <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                  {brl(t.valor_pendente)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {isLoading ? <p className="py-4 texto-pequeno text-ink-3">Carregando títulos…</p> : null}
        {!isLoading && !error && !titulos?.length ? (
          <p className="py-4 texto-pequeno text-ink-3">Nenhum título em aberto.</p>
        ) : null}
      </div>
    </Card>
  );
}
