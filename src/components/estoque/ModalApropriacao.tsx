import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { hojeISO } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppStore } from "@/lib/store";
import { Talhao } from "@/types";
import { AlertCircle } from "lucide-react";
import { BotaoSalvar } from "@/visual";

/** Tempo para o "Salvo" aparecer no botão antes de o diálogo fechar. */
const MS_FECHAR = 650;
const ROTULO = "texto-micro font-semibold uppercase tracking-[.06em] text-ink-3";

interface Insumo {
  id: string;
  nome: string;
  unidade_medida: string;
}

interface ModalApropriacaoProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function ModalApropriacao({ isOpen, onClose, onSuccess }: ModalApropriacaoProps) {
  const { activeFazendaId } = useAppStore();

  const [insumoId, setInsumoId] = useState("");
  const [talhaoId, setTalhaoId] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [dataMov, setDataMov] = useState(hojeISO());
  const [obs, setObs] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Depois de salvar, o botão fica travado até o diálogo fechar (sem apropriar de novo).
  const [concluido, setConcluido] = useState(false);
  // R32: um envio por vez, e uma chave por apropriação. A rota recusa a mesma chave
  // duas vezes (clique duplo, Enter repetido); a chave só muda depois de gravar.
  const enviando = useRef(false);
  const chaveEnvio = useRef(crypto.randomUUID());
  const abertoAnterior = useRef(false);
  const fechar = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (isOpen && !abertoAnterior.current) chaveEnvio.current = crypto.randomUUID();
    abertoAnterior.current = isOpen;
  }, [isOpen]);
  useEffect(
    () => () => {
      if (fechar.current) clearTimeout(fechar.current);
    },
    [],
  );

  const { data: insumos } = useSWR<Insumo[]>("/insumos", apiFetch);
  const { data: talhoes } = useSWR<Talhao[]>(
    activeFazendaId ? `/talhoes?fazenda_id=${activeFazendaId}` : null,
    apiFetch,
  );

  /** Mesma chamada de antes; o botão mostra salvando → salvo ou o erro. */
  const handleSubmit = async () => {
    if (!activeFazendaId || enviando.current || concluido) return;
    enviando.current = true;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      await apiFetch("/estoque/apropriar", {
        method: "POST",
        body: JSON.stringify({
          fazenda_id: activeFazendaId,
          talhao_id: talhaoId && talhaoId !== "geral" ? talhaoId : null,
          insumo_id: insumoId,
          quantidade: Number(quantidade),
          data_movimentacao: dataMov,
          obs: obs || null,
          chave_envio: chaveEnvio.current,
        }),
      });
      onSuccess();
      setConcluido(true);
      fechar.current = setTimeout(() => {
        onClose();
        setConcluido(false);
        chaveEnvio.current = crypto.randomUUID();
        setInsumoId("");
        setTalhaoId("");
        setQuantidade("");
        setObs("");
        setDataMov(hojeISO());
      }, MS_FECHAR);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro desconhecido ao apropriar insumo";
      setErrorMsg(message);
      throw err;
    } finally {
      enviando.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="font-display tracking-tight">Apropriar insumo</DialogTitle>
          <DialogDescription>
            Registre o consumo de um insumo no campo para dar baixa no estoque.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => e.preventDefault()} className="space-y-4 py-4">
          <div className="space-y-2">
            <Label className={ROTULO}>Insumo</Label>
            <Select value={insumoId} onValueChange={setInsumoId} required>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o insumo" />
              </SelectTrigger>
              <SelectContent>
                {insumos?.map((ins) => (
                  <SelectItem key={ins.id} value={ins.id}>
                    {ins.nome} ({ins.unidade_medida})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className={ROTULO}>Talhão de Destino</Label>
            <Select value={talhaoId} onValueChange={setTalhaoId}>
              <SelectTrigger>
                <SelectValue placeholder="Fazenda Geral (Sem Talhão)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="geral">Fazenda Geral</SelectItem>
                {talhoes?.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className={ROTULO}>Quantidade</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                placeholder="0.00"
                className="font-mono"
              />
            </div>
            <div className="space-y-2">
              <Label className={ROTULO}>Data</Label>
              <Input
                type="date"
                required
                value={dataMov}
                onChange={(e) => setDataMov(e.target.value)}
                className="font-mono"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label className={ROTULO}>Observações</Label>
            <Input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Opcional..." />
          </div>

          {errorMsg && (
            <div
              key={errorMsg}
              role="alert"
              className="campo-tremer flex items-start gap-2 rounded-lg border border-error bg-error-soft p-3"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error-strong" aria-hidden />
              <p className="campo-erro">{errorMsg}</p>
            </div>
          )}

          <DialogFooter className="mt-6 border-t border-[var(--sup-linha)] pt-4">
            <Button variant="outline" type="button" onClick={onClose} disabled={submitting}>
              Cancelar
            </Button>
            <BotaoSalvar
              type="submit"
              aoSalvar={handleSubmit}
              disabled={concluido || !activeFazendaId || !insumoId || !quantidade}
              className="h-10 px-4"
            >
              Confirmar apropriação
            </BotaoSalvar>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
