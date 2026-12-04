import { ArrowRight } from "lucide-react";
import { AssistenteImportacao } from "@/components/importacao/AssistenteImportacao";
import { TitulosImportados } from "@/components/importacao/TitulosImportados";
import { LinhaDoTempo, type MarcoLinhaDoTempo } from "@/visual";
import { ANO_REF } from "./comum";
import { Cartao } from "./ui";
import type { Financeiro } from "./useFinanceiro";

export function AbaImportacoes({ fin }: { fin: Financeiro }) {
  const { D, mutate, setVersaoTitulos, versaoTitulos } = fin;

  const marcos: MarcoLinhaDoTempo[] = (D.importacoes ?? []).map((i) => {
    const falhou = i.status === "falhou";
    const revisar = falhou || i.erros > 0 || i.importados + (i.duplicados ?? 0) < i.total_registros;
    return {
      id: i.id,
      titulo: new Date(i.created_at).toLocaleString("pt-BR"),
      estado: falhou ? "erro" : revisar ? "pendente" : "feito",
      selo: falhou
        ? { texto: "Falhou", tom: "error" }
        : revisar
          ? { texto: "Revisar", tom: "warn" }
          : { texto: "Concluído", tom: "ok" },
      conteudo: (
        <div className="flex flex-col gap-1">
          <span className="break-words texto-pequeno font-semibold text-ink">
            {i.arquivo_nome ?? "—"}
          </span>
          <span className="texto-mini text-ink-3">
            {i.modulo ? (i.modulo === "producao" ? "Produção" : "Financeiro") : ""}
            {i.destino ? ` → ${i.destino}` : ""}
            {i.matricula ? ` · matrícula ${i.matricula}` : ""}
            {` · ${i.usuario ?? "usuário não identificado"}`}
          </span>
          <span className="font-display texto-mini tabular text-ink-2">
            {i.importados}/{i.total_registros} importadas
            {i.duplicados ? ` · ${i.duplicados} dup.` : ""}
            {i.erros ? ` · ${i.erros} rej.` : ""}
          </span>
        </div>
      ),
    };
  });

  return (
    <div className="grid-resp-2" style={{ "--colunas": "minmax(0,1fr)" } as React.CSSProperties}>
      <Cartao
        indice={0}
        className="overflow-visible"
        titulo="Importar arquivo"
        subtitulo="Extrato bancário (XLSX, CSV, OFX), previsão de contas a pagar, títulos a pagar/receber e quadro CAPAL consolidado (várias matrículas no mesmo arquivo) — o assistente identifica o conteúdo, valida e só grava após a sua confirmação"
      >
        <div className="flex flex-col gap-6 px-5 py-4">
          <AssistenteImportacao
            modulo="financeiro"
            contas={D.contas_bancarias ?? []}
            anoInicial={D.ano ?? ANO_REF}
            onConcluido={() => {
              mutate();
              setVersaoTitulos((v) => v + 1);
            }}
          />
          <div className="flex flex-col gap-3 border-t border-[var(--sup-linha)] pt-5">
            <h3 className="font-display text-[15px] font-semibold text-ink">Títulos importados</h3>
            <TitulosImportados versao={versaoTitulos} />
          </div>
        </div>
      </Cartao>

      <div className="flex flex-col gap-5">
        <Cartao
          indice={1}
          titulo="Regras de classificação"
          subtitulo="Aplicadas automaticamente na importação, na ordem"
        >
          <ol className="flex flex-col px-5 py-3">
            {(D.regras ?? []).map((r, n) => (
              <li
                key={r.contem}
                className="flex flex-wrap items-center gap-2.5 border-t border-[var(--sup-linha)] py-2 texto-pequeno first:border-t-0"
              >
                <span className="w-5 font-display texto-mini tabular text-ink-4">{n + 1}</span>
                <span className="rounded-md bg-surface-sunk px-2 py-0.5 font-display texto-mini text-ink-2 ring-1 ring-border">
                  contém “{r.contem}”
                </span>
                <ArrowRight size={14} className="text-ink-4" aria-hidden />
                <span className="font-semibold text-accent-ink">{r.categoria}</span>
                <span className="ml-auto font-display texto-mini tabular text-ink-3">
                  {r.acertos ?? 0} linhas
                </span>
              </li>
            ))}
          </ol>
        </Cartao>
        <Cartao indice={2} titulo="Histórico de importações">
          <div className="px-5 py-4">
            {marcos.length ? (
              <LinhaDoTempo marcos={marcos} rotulo="Histórico de importações" />
            ) : (
              <p className="texto-pequeno text-ink-3">Nenhuma importação registrada.</p>
            )}
          </div>
        </Cartao>
      </div>
    </div>
  );
}
