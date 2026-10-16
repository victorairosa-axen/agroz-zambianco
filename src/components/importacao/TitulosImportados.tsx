import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { formatDataBR } from "@/lib/utils";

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

const brl = (v: number) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function TitulosImportados({ versao }: { versao: number }) {
  const [tipo, setTipo] = useState<"pagar" | "receber">("pagar");
  const [visao, setVisao] = useState<"pendentes" | "historico">("pendentes");
  const [rows, setRows] = useState<Titulo[]>([]);
  useEffect(() => {
    apiFetch<Titulo[]>(`/financeiro/titulos?tipo=${tipo}&visao=${visao}`).then(setRows).catch(() => setRows([]));
  }, [tipo, visao, versao]);
  const total = rows.filter((r) => r.situacao !== "cancelado").reduce((a, r) => a + Number(r.valor_pendente), 0);
  const btn = (ativo: boolean) =>
    `rounded-md border px-3 py-1 text-xs ${ativo ? "bg-primary text-primary-foreground" : "bg-background"}`;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button className={btn(tipo === "pagar")} onClick={() => setTipo("pagar")}>A pagar</button>
        <button className={btn(tipo === "receber")} onClick={() => setTipo("receber")}>A receber</button>
        <span className="mx-2" />
        <button className={btn(visao === "pendentes")} onClick={() => setVisao("pendentes")}>Pendentes</button>
        <button className={btn(visao === "historico")} onClick={() => setVisao("historico")}>Histórico completo</button>
      </div>
      <div className="text-xs text-muted-foreground">
        {rows.length} título(s) · pendente {brl(total)}
      </div>
      <div className="max-h-80 overflow-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="p-1">Documento</th>
              <th className="p-1">{tipo === "pagar" ? "Fornecedor" : "Cliente"}</th>
              <th className="p-1">Venc.</th>
              <th className="p-1 text-right">Título</th>
              <th className="p-1 text-right">Pago</th>
              <th className="p-1 text-right">Pendente</th>
              <th className="p-1">Status</th>
              <th className="p-1">Matrícula</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="p-1">{r.documento ?? "—"}</td>
                <td className="p-1">{r.contraparte ?? "—"}</td>
                <td className="p-1">{r.data_vencimento ? formatDataBR(r.data_vencimento) : "—"}</td>
                <td className="p-1 text-right">{brl(r.valor_titulo)}</td>
                <td className="p-1 text-right">{brl(r.valor_pago)}</td>
                <td className="p-1 text-right">{brl(r.valor_pendente)}</td>
                <td className="p-1">{r.status_original ?? r.situacao}</td>
                <td className="p-1">{r.matricula_origem ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
