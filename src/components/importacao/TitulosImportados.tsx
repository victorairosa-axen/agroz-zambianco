import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { formatDataBR } from "@/lib/utils";
import { BarraSelecao, Selo, type Tom } from "@/visual";

interface Titulo {
  id: string;
  contraparte: string | null;
  documento: string | null;
  descricao: string | null;
  data_vencimento: string | null;
  valor_titulo: number;
  valor_pago: number;
  valor_pendente: number;
  status_original: string | null;
  situacao: string;
  matricula_origem: string | null;
}

const brl = (v: number) =>
  Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Tom do selo pela situação gravada (só aparência; o texto continua o do título). */
const TOM_SITUACAO: Record<string, Tom> = {
  quitado: "ok",
  parcial: "info",
  pendente: "neutro",
  cancelado: "neutro",
};

/** Vencido e ainda com saldo: realce só na tela. */
const vencido = (r: Titulo, hoje: string) =>
  !!r.data_vencimento &&
  r.data_vencimento.slice(0, 10) < hoje &&
  Number(r.valor_pendente) > 0 &&
  r.situacao !== "cancelado";

const TH =
  "whitespace-nowrap px-2 py-2 text-left text-[11px] font-bold uppercase tracking-[0.06em] text-ink-3";

export function TitulosImportados({ versao }: { versao: number }) {
  const [tipo, setTipo] = useState<"pagar" | "receber">("pagar");
  const [visao, setVisao] = useState<"pendentes" | "historico">("pendentes");
  const [rows, setRows] = useState<Titulo[]>([]);
  useEffect(() => {
    apiFetch<Titulo[]>(`/financeiro/titulos?tipo=${tipo}&visao=${visao}`)
      .then(setRows)
      .catch(() => setRows([]));
  }, [tipo, visao, versao]);
  const total = rows
    .filter((r) => r.situacao !== "cancelado")
    .reduce((a, r) => a + Number(r.valor_pendente), 0);
  const hoje = new Date().toISOString().slice(0, 10);
  const nVencidos = rows.filter((r) => vencido(r, hoje)).length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <BarraSelecao
          rotulo="Tipo de título"
          tamanho="sm"
          ativa={tipo}
          aoTrocar={setTipo}
          opcoes={[
            { id: "pagar", rotulo: "A pagar" },
            { id: "receber", rotulo: "A receber" },
          ]}
        />
        <BarraSelecao
          rotulo="Visão"
          tamanho="sm"
          ativa={visao}
          aoTrocar={setVisao}
          opcoes={[
            { id: "pendentes", rotulo: "Pendentes" },
            { id: "historico", rotulo: "Histórico completo" },
          ]}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
        <span>
          {rows.length} título(s) · pendente{" "}
          <b className="font-display tabular text-ink">{brl(total)}</b>
        </span>
        {nVencidos ? (
          <Selo tom="warn">
            {nVencidos} {nVencidos === 1 ? "vencido" : "vencidos"}
          </Selo>
        ) : null}
      </div>
      <div className="max-h-80 overflow-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-xs">
          <thead className="sticky top-0 z-[1] bg-surface-sunk shadow-[0_1px_0_var(--border)]">
            <tr>
              <th className={TH}>Documento</th>
              <th className={TH}>{tipo === "pagar" ? "Fornecedor" : "Cliente"}</th>
              <th className={TH}>Venc.</th>
              <th className={`${TH} text-right`}>Título</th>
              <th className={`${TH} text-right`}>Pago</th>
              <th className={`${TH} text-right`}>Pendente</th>
              <th className={TH}>Status</th>
              <th className={TH}>Matrícula</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const atrasado = vencido(r, hoje);
              return (
                <tr key={r.id} className="tab-linha border-t border-[var(--sup-linha)]">
                  <td className="whitespace-nowrap p-2 font-display tabular text-ink-2">
                    {r.documento ?? "—"}
                  </td>
                  <td className="p-2 text-ink">{r.contraparte ?? "—"}</td>
                  <td
                    className={`whitespace-nowrap p-2 font-display tabular ${atrasado ? "font-semibold text-error" : "text-ink-2"}`}
                    title={atrasado ? "Vencido com saldo pendente" : undefined}
                  >
                    {r.data_vencimento ? formatDataBR(r.data_vencimento) : "—"}
                  </td>
                  <td className="whitespace-nowrap p-2 text-right font-display tabular">
                    {brl(r.valor_titulo)}
                  </td>
                  <td className="whitespace-nowrap p-2 text-right font-display tabular text-ink-2">
                    {brl(r.valor_pago)}
                  </td>
                  <td className="whitespace-nowrap p-2 text-right font-display font-semibold tabular">
                    {brl(r.valor_pendente)}
                  </td>
                  <td className="p-2">
                    <Selo tom={TOM_SITUACAO[r.situacao] ?? "neutro"}>
                      {r.status_original ?? r.situacao}
                    </Selo>
                  </td>
                  <td className="p-2 text-ink-2">{r.matricula_origem ?? "—"}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="p-4 text-center text-ink-3">
                  Nenhum título nesta visão.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
