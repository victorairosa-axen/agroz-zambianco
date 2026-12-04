import useSWR from "swr";
import { motion } from "motion/react";
import { Package } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { BarraProgresso, Esqueleto, ENTRADA, ESCALONADO } from "@/visual";

interface InsumosCompradosProps {
  queryStr: string;
}

interface InsumoComprado {
  insumo_nome: string;
  unidade: string;
  quantidade_total: number;
  valor_total: number;
}

const quantidade = (v: number) =>
  Number.isFinite(Number(v)) ? Number(v).toLocaleString("pt-BR") : String(v);

/**
 * Insumos comprados no período (onda 2): tabela com um trilho sob cada insumo que mostra o peso
 * do valor dele em relação ao maior da lista. Mesma chamada e mesmo limite de 15 linhas.
 */
export function ActivityFeed({ queryStr }: InsumosCompradosProps) {
  const { data, isLoading, error } = useSWR<InsumoComprado[]>(
    `/dashboard/insumos-comprados${queryStr}`,
    apiFetch,
    { keepPreviousData: true },
  );

  const cabecalho = (
    <div className="flex items-center gap-2 px-5 pb-3 pt-5">
      <span className="sup__icone bg-accent-soft text-accent-ink" aria-hidden>
        <Package className="h-4 w-4" />
      </span>
      <h3 className="font-display texto-corpo font-bold text-ink">Insumos comprados</h3>
    </div>
  );

  if (error) {
    return (
      <div className="flex h-full flex-col">
        {cabecalho}
        <div
          role="alert"
          className="mx-5 mb-5 rounded-xl border border-[var(--error)]/25 bg-error-soft p-4 texto-pequeno font-medium text-error-strong"
        >
          Erro ao carregar insumos comprados. Tente novamente mais tarde.
        </div>
      </div>
    );
  }

  if (isLoading && !data) {
    return (
      <div className="flex h-full flex-col">
        {cabecalho}
        <div className="space-y-4 px-5 pb-5" role="status" aria-label="Carregando os insumos">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="flex justify-between gap-4">
                <Esqueleto altura={12} largura={`${64 - (i % 3) * 12}%`} />
                <Esqueleto altura={12} largura="22%" />
              </div>
              <Esqueleto altura={4} largura={`${88 - i * 12}%`} raio={999} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="flex h-full flex-col">
        {cabecalho}
        <div className="vazio flex-1 justify-center">
          <span className="vazio__icone bg-surface-sunk font-display text-ink-4" aria-hidden>
            0
          </span>
          <p className="texto-corpo font-semibold text-ink-2">Nenhum insumo comprado no período.</p>
          <p className="texto-pequeno text-ink-3">Ajuste os filtros de ano ou mês.</p>
        </div>
      </div>
    );
  }

  const linhas = data.slice(0, 15);
  const maior = Math.max(1, ...linhas.map((i) => Number(i.valor_total || 0)));

  return (
    <div className={`w-full transition-opacity ${isLoading ? "opacity-60" : ""}`}>
      {cabecalho}
      <table className="w-full text-left texto-pequeno">
        <thead className="sticky top-0 z-[1] bg-surface-sunk/95 backdrop-blur-sm">
          <tr className="border-y border-[var(--sup-linha)]">
            <th className="px-5 py-2 texto-micro font-bold uppercase tracking-[.06em] text-ink-3">
              Insumo
            </th>
            <th className="px-3 py-2 text-right texto-micro font-bold uppercase tracking-[.06em] text-ink-3">
              Qtd
            </th>
            <th className="px-5 py-2 text-right texto-micro font-bold uppercase tracking-[.06em] text-ink-3">
              Total (R$)
            </th>
          </tr>
        </thead>
        <motion.tbody
          key={queryStr}
          variants={ESCALONADO(0.035)}
          initial="oculto"
          animate="visivel"
        >
          {linhas.map((item, idx) => {
            const valor = Number(item.valor_total || 0);
            return (
              <motion.tr
                key={`${item.insumo_nome}-${idx}`}
                variants={ENTRADA}
                className="tab-linha border-b border-[var(--sup-linha)] last:border-0"
              >
                <td className="px-5 py-2.5 align-top">
                  <span className="block font-semibold text-ink">{item.insumo_nome}</span>
                  <span className="mt-1.5 block max-w-[220px]">
                    <BarraProgresso
                      valor={(valor / maior) * 100}
                      altura={4}
                      rotulo={`Peso de ${item.insumo_nome} no maior valor da lista`}
                    />
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right align-top">
                  <span className="tabular text-ink-2">{quantidade(item.quantidade_total)}</span>
                  <span className="ml-1 texto-micro text-ink-4">{item.unidade}</span>
                </td>
                <td className="whitespace-nowrap px-5 py-2.5 text-right align-top font-display font-semibold tabular text-ink">
                  {formatCurrency(valor)}
                </td>
              </motion.tr>
            );
          })}
        </motion.tbody>
      </table>
    </div>
  );
}
