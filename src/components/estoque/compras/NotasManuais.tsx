import { useState } from "react";
import { Pencil, Plus, ReceiptText, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { ehUuid, type NotaManual } from "@/lib/estoque/notas";
import { CATEGORIAS_LOJA } from "@/lib/estoque/regras";
import { formatCurrency, formatDataBR } from "@/lib/utils";
import { BotaoSalvar, EsqueletoTabela, Selo, Superficie } from "@/visual";
import {
  AvisosGerais,
  ErroPainel,
  FiltroProdutor,
  LINHA,
  TH,
  THEAD,
  fmtQtd,
  nomeDoDono,
  type AbaComprasProps,
} from "./comum";
import { ModalNota } from "./ModalNota";

/** Notas lançadas à mão. As da CAPAL não se editam nem se apagam por aqui. */
export function NotasManuais({ painel, filtro, aoFiltrar }: AbaComprasProps) {
  const { data, error, mutate } = painel;
  const [editando, setEditando] = useState<NotaManual | "nova" | null>(null);
  const [apagando, setApagando] = useState<NotaManual | null>(null);

  if (error && !data)
    return <ErroPainel mensagem={(error as Error).message} aoRepetir={() => void mutate()} />;

  const travado = !data || data.migracao_pendente;
  const notas = data?.notas ?? [];
  const destino = (n: NotaManual) =>
    n.destino === "agricola"
      ? "Estoque agrícola"
      : (CATEGORIAS_LOJA.find((c) => c.id === n.categoria)?.rotulo ?? "Outros da loja");
  const repetida = (n: NotaManual) => data?.avisos.notas_repetidas.includes(n.id) ?? false;

  const acoes = (n: NotaManual) => (
    <span className="inline-flex gap-1">
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Editar ${n.produto}`}
        disabled={travado}
        onClick={() => setEditando(n)}
      >
        <Pencil className="h-4 w-4" aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Apagar ${n.produto}`}
        disabled={travado}
        onClick={() => setApagando(n)}
      >
        <Trash2 className="h-4 w-4" aria-hidden />
      </Button>
    </span>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:flex sm:items-end sm:justify-between">
        <FiltroProdutor painel={data} filtro={filtro} aoFiltrar={aoFiltrar} />
        <Button className="gap-2" disabled={travado} onClick={() => setEditando("nova")}>
          <Plus className="h-4 w-4" aria-hidden /> Lançar nota
        </Button>
      </div>

      {data ? <AvisosGerais painel={data} /> : null}

      {!data ? (
        <EsqueletoTabela linhas={5} colunas={6} rotulo="Carregando as notas manuais" />
      ) : notas.length === 0 ? (
        <div className="sup sup--estatico vazio">
          <span className="vazio__icone" aria-hidden>
            <ReceiptText className="h-5 w-5" />
          </span>
          <p className="texto-corpo font-medium text-ink-2">
            Nenhuma nota lançada à mão. Use para compras feitas fora da CAPAL ou em outra unidade.
          </p>
        </div>
      ) : (
        <Superficie
          titulo="Notas manuais"
          subtitulo={`${notas.length} ${notas.length === 1 ? "produto lançado" : "produtos lançados"}, ${formatCurrency(notas.reduce((t, n) => t + n.valor, 0))}`}
          icone={<ReceiptText className="h-4 w-4" />}
          estatico
          className="overflow-hidden"
        >
          <div className="rolagem-x -mx-4 -mb-3.5 max-h-[70vh] overflow-auto max-md:hidden">
            <table className="w-full min-w-[900px] texto-pequeno text-left">
              <thead className={THEAD}>
                <tr>
                  <th className={TH}>Data</th>
                  <th className={TH}>Produto</th>
                  <th className={TH}>Produtor</th>
                  <th className={TH}>Destino</th>
                  <th className={`${TH} text-right`}>Quantidade</th>
                  <th className={`${TH} text-right`}>Valor</th>
                  <th className={TH}>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {notas.map((n) => (
                  <tr key={n.id} className={LINHA}>
                    <td className="px-4 py-2.5 tabular texto-mini text-ink-3">
                      {formatDataBR(n.data)}
                      {n.vencimento ? (
                        <span className="block">vence {formatDataBR(n.vencimento)}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="block font-medium text-ink">{n.produto}</span>
                      <span className="block texto-mini text-ink-3">
                        {n.fornecedor} · nota {n.numero ?? "sem número"}
                      </span>
                      {repetida(n) ? <SeloRepetida /> : null}
                    </td>
                    <td className="px-4 py-2.5 text-ink-2">
                      {nomeDoDono(data, n.produtor_id, null)}
                    </td>
                    <td className="px-4 py-2.5 text-ink-2">{destino(n)}</td>
                    <td className="px-4 py-2.5 text-right tabular text-ink">
                      {fmtQtd(n.quantidade, n.unidade)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-display tabular font-semibold text-ink">
                      {formatCurrency(n.valor)}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">{acoes(n)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="-mx-4 -mb-3.5 md:hidden">
            {notas.map((n) => (
              <li key={n.id} className="border-t border-[var(--sup-linha)] px-4 py-3">
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0 texto-corpo font-semibold text-ink">{n.produto}</span>
                  <span className="shrink-0 tabular texto-corpo font-semibold text-ink">
                    {formatCurrency(n.valor)}
                  </span>
                </span>
                <span className="block texto-mini text-ink-3">
                  {formatDataBR(n.data)} · {fmtQtd(n.quantidade, n.unidade)} · {n.fornecedor} · nota{" "}
                  {n.numero ?? "sem número"}
                </span>
                <span className="flex items-end justify-between gap-2">
                  <span className="min-w-0 texto-mini text-ink-2">
                    {nomeDoDono(data, n.produtor_id, null)}
                    <span className="block">{destino(n)}</span>
                    {repetida(n) ? <SeloRepetida /> : null}
                  </span>
                  {acoes(n)}
                </span>
              </li>
            ))}
          </ul>
        </Superficie>
      )}

      {editando && data ? (
        <ModalNota
          key={editando === "nova" ? "nova" : editando.id}
          nota={editando === "nova" ? null : editando}
          painel={data}
          produtorPadrao={ehUuid(filtro.produtor) ? filtro.produtor : null}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => mutate()}
        />
      ) : null}

      <AlertDialog
        open={apagando !== null}
        onOpenChange={(a) => (a ? undefined : setApagando(null))}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar esta nota?</AlertDialogTitle>
            <AlertDialogDescription>
              {apagando
                ? `${apagando.produto}, ${fmtQtd(apagando.quantidade, apagando.unidade)}, ${formatCurrency(apagando.valor)}. Ela sai do estoque e não volta sozinha.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <BotaoSalvar
              className="h-10 px-4"
              aoSalvar={async () => {
                if (!apagando) return;
                try {
                  await apiFetch(`/estoque/notas/${apagando.id}`, { method: "DELETE" });
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Não foi possível apagar");
                  throw e;
                }
                setApagando(null);
                toast.success("Nota apagada");
                await mutate();
              }}
            >
              Apagar nota
            </BotaoSalvar>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function SeloRepetida() {
  return (
    <span className="mt-1 block">
      <Selo tom="warn" title="Confira se não é a mesma compra lançada duas vezes.">
        Mesmo número de uma nota da CAPAL
      </Selo>
    </span>
  );
}
