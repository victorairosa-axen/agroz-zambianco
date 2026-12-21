import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
import { nomeProduto, type Candidato, type ProdutoRef } from "@/lib/estoque/ligacoes";
import { BotaoSalvar } from "@/visual";
import { MS_FECHAR, ROTULO, SEL, fmtFator, lerNumero } from "./comum";

export interface AlvoLigacao {
  fonte: "capal" | "nome";
  /** Código do item na CAPAL ou o nome escrito na aplicação. */
  chave: string;
  descricao: string;
  /** Unidade escrita na nota ou na aplicação: a ligação vale só para ela. */
  unidade: string;
  /** Unidade do estoque e quanto 1 da nota vale nela, quando se converte sozinha. */
  unidade_base: string;
  fator_base: number;
  candidatos: Candidato[];
}

const ESTOQUE = ["L", "KG"];

/** Liga um item ao produto certo, com a conversão da unidade. */
export function ModalLigacao({
  alvo,
  produtos,
  aoFechar,
  aoLigar,
}: {
  alvo: AlvoLigacao;
  produtos: readonly ProdutoRef[];
  aoFechar: () => void;
  aoLigar: () => Promise<unknown>;
}) {
  const lista = useId();
  const [produto, setProduto] = useState("");
  const [unidade, setUnidade] = useState(
    ESTOQUE.includes(alvo.unidade_base) ? alvo.unidade_base : "KG",
  );
  const [fator, setFator] = useState(
    ESTOQUE.includes(alvo.unidade_base) ? fmtFator(alvo.fator_base) : "",
  );
  const [erro, setErro] = useState<string | null>(null);
  const [concluido, setConcluido] = useState(false);
  const fechar = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (fechar.current) clearTimeout(fechar.current);
    },
    [],
  );

  // produto que ainda só existe como semente em "K" não serve de destino
  const candidatos = alvo.candidatos.filter((c) => ESTOQUE.includes(c.unidade));
  const escolhido = candidatos.find((c) => c.produto === nomeProduto(produto));
  const trocarUnidade = (u: string) => {
    setUnidade(u);
    // a conversão pronta só vale para a unidade dela; em outra, quem sabe é o cliente
    setFator(u === alvo.unidade_base ? fmtFator(alvo.fator_base) : "");
  };
  const valorFator = lerNumero(fator);
  const mostraFator = alvo.fonte === "capal" || unidade !== alvo.unidade_base;

  const salvar = async () => {
    if (concluido) return;
    setErro(null);
    try {
      await apiFetch("/estoque/ligacoes", {
        method: "POST",
        body: JSON.stringify({
          fonte: alvo.fonte,
          chave: alvo.chave,
          descricao: alvo.descricao,
          unidade_origem: alvo.unidade,
          produto,
          unidade_base: unidade,
          fator: mostraFator ? valorFator : 1,
        }),
      });
      setConcluido(true);
      await aoLigar();
      fechar.current = setTimeout(aoFechar, MS_FECHAR);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível ligar");
      throw e;
    }
  };

  return (
    <Dialog open onOpenChange={(a) => (a ? undefined : aoFechar())}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="font-display tracking-tight">Ligar {alvo.descricao}</DialogTitle>
          <DialogDescription>
            {alvo.fonte === "capal"
              ? `Diga com que nome este item da nota aparece nas aplicações. Vale para as notas dele em ${alvo.unidade}.`
              : `Diga qual é o produto certo para este nome. Vale onde ele foi escrito em ${alvo.unidade}. As aplicações não são alteradas.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
          {candidatos.length ? (
            <fieldset className="space-y-2">
              <legend className={`${ROTULO} mb-1`}>Nomes parecidos</legend>
              {candidatos.map((c) => (
                <label
                  key={`${c.produto}|${c.unidade}`}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${escolhido?.produto === c.produto && unidade === c.unidade ? "border-accent bg-accent-soft" : "border-[var(--sup-linha)]"}`}
                >
                  <input
                    type="radio"
                    name="candidato"
                    className="mt-1 accent-[var(--accent)]"
                    checked={escolhido?.produto === c.produto && unidade === c.unidade}
                    onChange={() => {
                      setProduto(c.produto);
                      trocarUnidade(c.unidade);
                    }}
                  />
                  <span className="min-w-0">
                    <span className="block texto-pequeno font-semibold text-ink">
                      {c.produto} ({c.unidade})
                    </span>
                    <span className="block texto-mini text-ink-3">
                      {c.motivo}
                      {c.fator !== null && c.fator_pelo_preco !== null
                        ? `, ${precoParecido(c.fator_pelo_preco)}`
                        : ""}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}

          <label className="block space-y-1">
            <span className={ROTULO}>{candidatos.length ? "Ou outro produto" : "Produto"}</span>
            <Input
              list={lista}
              value={produto}
              onChange={(e) => setProduto(e.target.value)}
              placeholder="Nome usado nas aplicações"
              autoComplete="off"
            />
            <datalist id={lista}>
              {[...new Set(produtos.map((p) => p.produto))].map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className={ROTULO}>Unidade do estoque</span>
              <select
                className={SEL}
                value={unidade}
                onChange={(e) => trocarUnidade(e.target.value)}
              >
                <option value="L">Litro (L)</option>
                <option value="KG">Quilo (KG)</option>
              </select>
            </label>
            {mostraFator ? (
              <label className="block space-y-1">
                <span className={ROTULO}>
                  1 {alvo.unidade} vale quantos {unidade}
                </span>
                <Input
                  inputMode="decimal"
                  value={fator}
                  onChange={(e) => setFator(e.target.value)}
                  placeholder="Ex.: 0,152"
                />
              </label>
            ) : null}
          </div>
          {mostraFator ? (
            <p className="texto-mini text-ink-2">
              {valorFator && valorFator > 0
                ? `1 ${alvo.unidade} da ${alvo.fonte === "capal" ? "nota" : "aplicação"} = ${fmtFator(valorFator)} ${unidade} no estoque.`
                : "Falta a conversão da unidade."}
              {alvo.unidade === "K"
                ? " A CAPAL manda a semente em K. Confirme no saco ou na nota quantos quilos vale 1 K."
                : ""}
              {escolhido?.fator === null && escolhido.fator_pelo_preco !== null
                ? ` Só como pista: pela diferença de preço, daria perto de ${fmtFator(escolhido.fator_pelo_preco)}.`
                : ""}
            </p>
          ) : null}

          {erro ? (
            <div
              key={erro}
              role="alert"
              className="campo-tremer flex items-start gap-2 rounded-lg border border-error bg-error-soft p-3"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error-strong" aria-hidden />
              <p className="campo-erro">{erro}</p>
            </div>
          ) : null}

          <DialogFooter className="gap-2 border-t border-[var(--sup-linha)] pt-4">
            <Button variant="outline" type="button" onClick={aoFechar}>
              Cancelar
            </Button>
            <BotaoSalvar
              type="submit"
              aoSalvar={salvar}
              disabled={
                concluido || !produto.trim() || (mostraFator && !(valorFator && valorFator > 0))
              }
              className="h-10 px-4"
            >
              Ligar
            </BotaoSalvar>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Preço da nota contra o da aplicação, em palavras. */
function precoParecido(razao: number): string {
  const d = Math.round((razao - 1) * 100);
  if (Math.abs(d) <= 5) return "preço igual ou muito perto";
  return `preço da compra ${Math.abs(d)}% ${d > 0 ? "maior" : "menor"}`;
}
