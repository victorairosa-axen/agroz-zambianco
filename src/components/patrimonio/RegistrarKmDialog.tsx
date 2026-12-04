import { useState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api";
import { hojeISO } from "@/lib/utils";
import { AlertCircle } from "lucide-react";
import { BotaoSalvar } from "@/visual";

interface RegistrarKmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  maquinaId: string;
  onSuccess: () => void;
}

export function RegistrarKmDialog({
  isOpen,
  onClose,
  maquinaId,
  onSuccess,
}: RegistrarKmDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [km, setKm] = useState("");
  const [data, setData] = useState(hojeISO());
  const [obs, setObs] = useState("");

  // Lança o erro de volta para o BotaoSalvar mostrar "Tentar de novo"; a mensagem fica no formulário.
  const registrar = async () => {
    setSubmitting(true);
    setError(null);

    try {
      await apiFetch(`/patrimonio/maquinas/${maquinaId}/registrar-km`, {
        method: "POST",
        body: JSON.stringify({
          km_registrado: parseFloat(km),
          data_registro: data,
          obs: obs || null,
        }),
      });

      setKm("");
      setObs("");
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao registrar quilometragem";
      setError(message);
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar quilometragem</DialogTitle>
          <DialogDescription>
            Adicione um novo evento de uso ou atualização de KM.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            registrar().catch(() => undefined);
          }}
          className="space-y-4 py-4"
        >
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="texto-micro uppercase font-bold tracking-[.06em] text-ink-3">
                Novo KM
              </Label>
              <Input
                type="number"
                value={km}
                onChange={(e) => setKm(e.target.value)}
                placeholder="0"
                required
              />
            </div>
            <div className="space-y-2">
              <Label className="texto-micro uppercase font-bold tracking-[.06em] text-ink-3">
                Data
              </Label>
              <Input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="texto-micro uppercase font-bold tracking-[.06em] text-ink-3">
              Observações (Opcional)
            </Label>
            <Textarea
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Ex: Manutenção preventiva realizada."
              rows={3}
            />
          </div>

          {error && (
            <div role="alert" className="campo-erro campo-tremer flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden /> {error}
            </div>
          )}

          <DialogFooter className="pt-4">
            <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
              Cancelar
            </Button>
            <BotaoSalvar type="submit" aoSalvar={registrar} className="h-9 min-w-[120px]">
              Registrar
            </BotaoSalvar>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
