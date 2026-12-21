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
import type { PainelCompras } from "@/lib/estoque/compras";
import { numeroDaNota, validarNota, type NotaManual } from "@/lib/estoque/notas";
import { CATEGORIAS_LOJA } from "@/lib/estoque/regras";
import { formatDataBR, hojeISO } from "@/lib/utils";
import { BarraSelecao, BotaoSalvar } from "@/visual";
import { Aviso, MS_FECHAR, ROTULO, SEL, lerNumero, nomeDoDono } from "./comum";

const UNIDADES = ["L", "KG", "TN", "ML", "G", "UN", "SC", "CX", "PC"];

const inicial = (n: NotaManual | null, produtor: string | null) => ({
  destino: n?.destino ?? ("agricola" as NotaManual["destino"]),
  produtor_id: n?.produtor_id ?? produtor ?? "",
  fornecedor: n?.fornecedor ?? "",
  numero: n?.numero ?? "",
  data: n?.data ?? hojeISO(),
  vencimento: n?.vencimento ?? "",
  produto: n?.produto ?? "",
  quantidade: n ? n.quantidade.toLocaleString("pt-BR", { maximumFractionDigits: 6 }) : "",
  unidade: n?.unidade ?? "L",
  valor: n ? n.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "",
  categoria: n?.categoria ?? "outros",
  observacao: n?.observacao ?? "",
});

/** Lança ou corrige uma nota comprada fora da coleta da CAPAL. Um produto por vez. */
export function ModalNota({
  nota,
  painel,
  produtorPadrao,
  aoFechar,
  aoSalvar,
}: {
  nota: NotaManual | null;
  painel: PainelCompras;
  /** Produtor que está no filtro da tela. */
  produtorPadrao: string | null;
  aoFechar: () => void;
  aoSalvar: () => Promise<unknown>;
}) {
  const lista = useId();
  const [f, setF] = useState(() => inicial(nota, produtorPadrao));
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [concluido, setConcluido] = useState(false);
  // uma chave por nota: envio repetido igual devolve a mesma; com outros dados, a rota avisa
  const chaveEnvio = useRef(crypto.randomUUID());
  const enviando = useRef(false);
  const fechar = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (fechar.current) clearTimeout(fechar.current);
    },
    [],
  );
  const mudar = (c: Partial<typeof f>) => setF((a) => ({ ...a, ...c }));

  const numero = numeroDaNota(f.numero);
  const repetida = numero ? painel.numeros_capal[numero] : undefined;
  const unidades = UNIDADES.includes(f.unidade) ? UNIDADES : [f.unidade, ...UNIDADES];

  const salvar = async (outro: boolean) => {
    if (enviando.current || concluido) return;
    setErro(null);
    setAviso(null);
    const corpo = { ...f, quantidade: lerNumero(f.quantidade), valor: lerNumero(f.valor) };
    const r = validarNota(corpo);
    if ("erro" in r) {
      setErro(r.erro);
      throw new Error(r.erro);
    }
    enviando.current = true;
    try {
      await apiFetch(nota ? `/estoque/notas/${nota.id}` : "/estoque/notas", {
        method: nota ? "PATCH" : "POST",
        body: JSON.stringify(nota ? r.nota : { ...r.nota, chave_envio: chaveEnvio.current }),
      });
      if (outro) {
        // próximo produto da mesma nota: mantém fornecedor, número e datas
        chaveEnvio.current = crypto.randomUUID();
        setAviso(`${r.nota.produto} salvo. Lance o próximo produto da nota.`);
        mudar({ produto: "", quantidade: "", valor: "", observacao: "" });
      } else setConcluido(true);
      await aoSalvar();
      if (!outro) fechar.current = setTimeout(aoFechar, MS_FECHAR);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar");
      // já estava gravada: a lista atrás precisa mostrar a nota para a pessoa conferir
      if ((e as { status?: number }).status === 409) void aoSalvar();
      throw e;
    } finally {
      enviando.current = false;
    }
  };

  const agricola = f.destino === "agricola";
  return (
    <Dialog open onOpenChange={(a) => (a ? undefined : aoFechar())}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="font-display tracking-tight">
            {nota ? "Editar nota manual" : "Lançar nota manual"}
          </DialogTitle>
          <DialogDescription>
            Para compra em outra unidade ou outra empresa. Não cria conta a pagar.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
          <div className="space-y-1">
            <span className={`block ${ROTULO}`}>Vai para</span>
            <BarraSelecao<NotaManual["destino"]>
              rotulo="Destino da nota"
              ativa={f.destino}
              aoTrocar={(destino) => mudar({ destino })}
              opcoes={[
                { id: "agricola", rotulo: "Estoque agrícola" },
                { id: "loja", rotulo: "Compras da loja" },
              ]}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className={ROTULO}>Produtor{agricola ? "" : " (opcional)"}</span>
              <select
                className={SEL}
                value={f.produtor_id}
                onChange={(e) => mudar({ produtor_id: e.target.value })}
              >
                <option value="">{agricola ? "Escolha o produtor" : "Sem produtor"}</option>
                {painel.produtores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className={ROTULO}>Fornecedor</span>
              <Input
                value={f.fornecedor}
                onChange={(e) => mudar({ fornecedor: e.target.value })}
                placeholder="Empresa ou unidade"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="block space-y-1 max-sm:col-span-2">
              <span className={ROTULO}>Número (opcional)</span>
              <Input
                inputMode="numeric"
                value={f.numero}
                onChange={(e) => mudar({ numero: e.target.value })}
              />
            </label>
            <label className="block min-w-0 space-y-1">
              <span className={ROTULO}>Data</span>
              <Input type="date" value={f.data} onChange={(e) => mudar({ data: e.target.value })} />
            </label>
            <label className="block min-w-0 space-y-1">
              <span className={ROTULO}>Vencimento</span>
              <Input
                type="date"
                value={f.vencimento}
                onChange={(e) => mudar({ vencimento: e.target.value })}
              />
            </label>
          </div>

          {repetida ? (
            <Aviso titulo={`A CAPAL já trouxe uma nota com o número ${f.numero.trim()}`}>
              {formatDataBR(repetida.data)}, {nomeDoDono(painel, repetida.produtor_id, null)}. Se
              for a mesma compra, não lance de novo: ela contaria duas vezes.
            </Aviso>
          ) : null}

          <label className="block space-y-1">
            <span className={ROTULO}>Produto</span>
            <Input
              list={agricola ? lista : undefined}
              value={f.produto}
              onChange={(e) => mudar({ produto: e.target.value })}
              placeholder={agricola ? "Use o nome que está nas aplicações" : "O que foi comprado"}
              autoComplete="off"
            />
            <datalist id={lista}>
              {[...new Set(painel.produtos.map((p) => p.produto))].map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="block space-y-1">
              <span className={ROTULO}>Quantidade</span>
              <Input
                inputMode="decimal"
                value={f.quantidade}
                onChange={(e) => mudar({ quantidade: e.target.value })}
                placeholder="0,00"
              />
            </label>
            <label className="block space-y-1">
              <span className={ROTULO}>Unidade</span>
              <select
                className={SEL}
                value={f.unidade}
                onChange={(e) => mudar({ unidade: e.target.value })}
              >
                {unidades.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 max-sm:col-span-2">
              <span className={ROTULO}>Valor total (R$)</span>
              <Input
                inputMode="decimal"
                value={f.valor}
                onChange={(e) => mudar({ valor: e.target.value })}
                placeholder="0,00"
              />
            </label>
          </div>

          {agricola ? null : (
            <label className="block space-y-1">
              <span className={ROTULO}>Categoria</span>
              <select
                className={SEL}
                value={f.categoria}
                onChange={(e) => mudar({ categoria: e.target.value as typeof f.categoria })}
              >
                {CATEGORIAS_LOJA.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.rotulo}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block space-y-1">
            <span className={ROTULO}>Observação (opcional)</span>
            <Input value={f.observacao} onChange={(e) => mudar({ observacao: e.target.value })} />
          </label>

          {aviso ? (
            <p role="status" className="texto-pequeno font-medium text-ok">
              {aviso}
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
            {nota ? null : (
              <BotaoSalvar
                variante="secondary"
                aoSalvar={() => salvar(true)}
                disabled={concluido}
                className="h-10 px-4"
              >
                Salvar e lançar outro
              </BotaoSalvar>
            )}
            <BotaoSalvar
              type="submit"
              aoSalvar={() => salvar(false)}
              disabled={concluido}
              className="h-10 px-4"
            >
              Salvar nota
            </BotaoSalvar>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
