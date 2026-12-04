import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FileUp, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EXPO, MOLA_SUAVE, SAIDA, Selo } from "@/visual";
import { dataBr, fmt } from "./comum";
import { LINHA, NUM, TH, brl } from "./estilos";
import { Cartao } from "./ui";
import type { Financeiro } from "./useFinanceiro";

// Mesmo aviso da área de upload: o envio do PDF é feito na tela de upload de notas.
const avisoUpload = () =>
  toast.info(
    "Envie o PDF pela tela de upload de notas — os itens extraídos entram no estoque após validação",
  );

export function AbaNotas({ fin }: { fin: Financeiro }) {
  const { boletosSemNota } = fin;
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>({});
  const ids = boletosSemNota.filter((n) => marcadas[n.id]).map((n) => n.id);
  const todas = boletosSemNota.length > 0 && ids.length === boletosSemNota.length;
  const totalMarcado = boletosSemNota.filter((n) => marcadas[n.id]).reduce((a, n) => a + n.v, 0);
  const totalAguardando = boletosSemNota.reduce((a, n) => a + n.v, 0);

  return (
    <div
      className="grid-resp-2"
      style={{ "--colunas": "minmax(0,0.9fr) minmax(0,1.4fr)" } as React.CSSProperties}
    >
      <Cartao
        indice={0}
        className="self-start"
        titulo="Notas fiscais"
        subtitulo="O PDF é lido automaticamente: fornecedor, CNPJ, número, itens e valores"
      >
        <div className="flex flex-col gap-4 px-5 py-4">
          <button
            type="button"
            onClick={avisoUpload}
            className="group flex flex-col items-center gap-1.5 rounded-2xl border-[1.5px] border-dashed border-border-strong bg-surface-sunk px-5 py-8 text-center transition hover:border-accent hover:bg-[rgba(61,122,79,.05)]"
          >
            <span className="vazio__icone transition-transform group-hover:-translate-y-0.5">
              <FileUp size={20} aria-hidden />
            </span>
            <span className="texto-corpo font-semibold text-ink">Solte a nota fiscal em PDF</span>
            <span className="texto-mini text-ink-3">
              os itens extraídos entram no estoque após validação
            </span>
          </button>
          <div className="flex items-center justify-between gap-3 texto-pequeno text-ink-2">
            <span>Boletos do mês aguardando nota</span>
            {boletosSemNota.length ? (
              <Selo tom="warn">
                <b className="font-display tabular">{boletosSemNota.length}</b> ·{" "}
                {brl(totalAguardando)}
              </Selo>
            ) : (
              <Selo tom="ok">Nenhum</Selo>
            )}
          </div>
        </div>
      </Cartao>

      <Cartao indice={1} titulo="Boletos pagos aguardando nota">
        <AnimatePresence initial={false}>
          {ids.length > 0 && (
            <motion.div
              key="lote"
              className="overflow-hidden border-b border-[var(--sup-linha)] bg-accent-soft"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1, transition: { ...MOLA_SUAVE, opacity: EXPO } }}
              exit={{ height: 0, opacity: 0, transition: SAIDA }}
            >
              <div className="flex flex-wrap items-center gap-2.5 px-4 py-3">
                <span className="texto-pequeno font-semibold text-accent-ink">
                  {ids.length} {ids.length === 1 ? "boleto marcado" : "boletos marcados"} ·{" "}
                  <span className="font-display tabular">{brl(totalMarcado)}</span>
                </span>
                <Button size="sm" onClick={avisoUpload}>
                  <Paperclip aria-hidden /> Anexar nota às {ids.length}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setMarcadas({})}>
                  <X aria-hidden /> Limpar
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="rolagem-x">
          <table className="w-full border-collapse texto-pequeno">
            <thead className="bg-surface-sunk">
              <tr>
                <th className={`${TH} w-10 pl-4 pr-1`}>
                  <input
                    type="checkbox"
                    aria-label="Marcar todos os boletos"
                    checked={todas}
                    disabled={!boletosSemNota.length}
                    ref={(el) => {
                      if (el) el.indeterminate = ids.length > 0 && !todas;
                    }}
                    onChange={(e) =>
                      setMarcadas(
                        e.target.checked
                          ? Object.fromEntries(boletosSemNota.map((n) => [n.id, true]))
                          : {},
                      )
                    }
                    className="size-4 cursor-pointer accent-[var(--accent)]"
                  />
                </th>
                <th className={`${TH} pl-1`}>Data</th>
                <th className={TH}>Fornecedor</th>
                <th className={TH}>Categoria</th>
                <th className={`${TH} text-right`}>Valor pago</th>
                <th className={`${TH} pr-5 text-right`}>Nota</th>
              </tr>
            </thead>
            <tbody>
              {boletosSemNota.map((n) => {
                const marcada = !!marcadas[n.id];
                return (
                  <tr
                    key={n.id}
                    className={`${LINHA} ${marcada ? "bg-[rgba(61,122,79,.07)]" : ""}`}
                  >
                    <td className="py-2.5 pl-4 pr-1">
                      <input
                        type="checkbox"
                        aria-label={`Marcar o boleto de ${dataBr(n.data)}`}
                        checked={marcada}
                        onChange={(e) =>
                          setMarcadas((m) => {
                            const x = { ...m };
                            if (e.target.checked) x[n.id] = true;
                            else delete x[n.id];
                            return x;
                          })
                        }
                        className="size-4 cursor-pointer accent-[var(--accent)]"
                      />
                    </td>
                    <td className="whitespace-nowrap py-2.5 pl-1 pr-3 font-display tabular text-ink-2">
                      {dataBr(n.data)}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-ink">{n.fornecedor || "—"}</td>
                    <td className="px-3 py-2.5 text-ink-2">{n.categoria || "—"}</td>
                    <td className={`${NUM} px-3 py-2.5`}>R$ {fmt(n.v)}</td>
                    <td className="py-2.5 pl-3 pr-5 text-right">
                      <Selo tom="warn">Aguardando nota</Selo>
                    </td>
                  </tr>
                );
              })}
              {boletosSemNota.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center texto-pequeno text-ink-3">
                    Nenhum boleto do mês aguardando nota.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Cartao>
    </div>
  );
}
