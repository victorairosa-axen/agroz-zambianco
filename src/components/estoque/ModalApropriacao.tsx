import { useState } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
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
  const [dataMov, setDataMov] = useState(new Date().toISOString().split("T")[0]);
  const [obs, setObs] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: insumos } = useSWR<Insumo[]>("/insumos", apiFetch);
  const { data: talhoes } = useSWR<Talhao[]>(
    activeFazendaId ? `/talhoes?fazenda_id=${activeFazendaId}` : null,
    apiFetch,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFazendaId) return;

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
        }),
      });
      onSuccess();
      onClose();
      setInsumoId("");
      setTalhaoId("");
      setQuantidade("");
      setObs("");
      setDataMov(new Date().toISOString().split("T")[0]);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro desconhecido ao apropriar insumo";
      setErrorMsg(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="text-xl uppercase tracking-wide">Apropriar Insumo</DialogTitle>
          <DialogDescription>
            Registre o consumo de um insumo no campo para dar baixa no estoque.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          <div className="space-y-2">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground font-semibold">
              Insumo
            </Label>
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
            <Label className="text-xs uppercase tracking-wide text-muted-foreground font-semibold">
              Talhão de Destino
            </Label>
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
              <Label className="text-xs uppercase tracking-wide text-muted-foreground font-semibold">
                Quantidade
              </Label>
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
              <Label className="text-xs uppercase tracking-wide text-muted-foreground font-semibold">
                Data
              </Label>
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
            <Label className="text-xs uppercase tracking-wide text-muted-foreground font-semibold">
              Observações
            </Label>
            <Input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Opcional..." />
          </div>

          {errorMsg && (
            <div className="bg-destructive/10 border border-destructive/20 p-3 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
              <p className="text-xs text-destructive font-medium">{errorMsg}</p>
            </div>
          )}

          <DialogFooter className="mt-6 pt-4 border-t border-border">
            <Button variant="outline" type="button" onClick={onClose} disabled={submitting}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={submitting || !insumoId || !quantidade}
              className="font-semibold uppercase tracking-wide bg-primary text-primary-foreground"
            >
              {submitting ? "Salvando..." : "Confirmar Apropriação"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
