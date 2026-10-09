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
import { AlertCircle, Loader2 } from "lucide-react";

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="uppercase tracking-tight font-bold text-agro-blue">
            Registrar Quilometragem
          </DialogTitle>
          <DialogDescription>
            Adicione um novo evento de uso ou atualização de KM.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">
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
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">Data</Label>
              <Input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">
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
            <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-medium">
              {error}
            </div>
          )}

          <DialogFooter className="pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={submitting}
              className="uppercase font-bold text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="uppercase font-bold text-xs bg-agro-blue text-white min-w-[120px]"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Registrar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
