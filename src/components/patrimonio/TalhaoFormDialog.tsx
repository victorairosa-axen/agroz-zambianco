import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api";
import { Talhao } from "@/types";
import { AlertCircle, Loader2 } from "lucide-react";

interface TalhaoFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  fazendaId: string;
  talhao?: Talhao | null;
  onSuccess: () => void;
}

export function TalhaoFormDialog({
  isOpen,
  onClose,
  fazendaId,
  talhao,
  onSuccess,
}: TalhaoFormDialogProps) {
  const [nome, setNome] = useState("");
  const [area, setArea] = useState("");
  const [coordenadas, setCoordenadas] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (talhao) {
      setNome(talhao.nome);
      setArea(talhao.area_hectares.toString());
      setCoordenadas(JSON.stringify(talhao.coordenadas, null, 2));
    } else {
      setNome("");
      setArea("");
      setCoordenadas(`{
  "type": "Polygon",
  "coordinates": [
    [
      [-46.6333, -23.5505],
      [-46.6335, -23.5505],
      [-46.6335, -23.5507],
      [-46.6333, -23.5507],
      [-46.6333, -23.5505]
    ]
  ]
}`);
    }
    setError(null);
  }, [talhao, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    let coordsObj;
    try {
      coordsObj = JSON.parse(coordenadas);
    } catch (err) {
      setError("Formato GeoJSON inválido. Verifique se o JSON está correto.");
      setSubmitting(false);
      return;
    }

    const payload = {
      fazenda_id: fazendaId,
      nome,
      area_hectares: Number(area),
      coordenadas: coordsObj,
    };

    try {
      if (talhao) {
        await apiFetch(`/talhoes/${talhao.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/talhoes", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      onSuccess();
      onClose();
    } catch {
      setError("Erro ao salvar talhão");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChangeHandler}>
      <DialogContent className="sm:max-w-lg overflow-y-auto max-h-[90vh]">
        <DialogHeader>
          <DialogTitle className="text-xl uppercase tracking-wide font-semibold">
            {talhao ? "Editar Talhão" : "Novo Talhão"}
          </DialogTitle>
          <DialogDescription>
            Defina o nome, área e coordenadas geográficas do talhão da fazenda.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6 py-4">
          <div className="space-y-2">
            <Label
              htmlFor="nome-talhao"
              className="text-xs uppercase tracking-wide font-semibold text-muted-foreground"
            >
              Nome do Talhão
            </Label>
            <Input
              id="nome-talhao"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: T-01 - Soja Principal"
              required
            />
          </div>

          <div className="space-y-2">
            <Label
              htmlFor="area-talhao"
              className="text-xs uppercase tracking-wide font-semibold text-muted-foreground"
            >
              Área (Hectares)
            </Label>
            <Input
              id="area-talhao"
              type="number"
              step="0.01"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="0.00"
              required
              className="font-mono"
            />
          </div>

          <div className="space-y-2">
            <div className="flex justify-between items-center mb-1">
              <Label
                htmlFor="geo-talhao"
                className="text-xs uppercase tracking-wide font-semibold text-muted-foreground"
              >
                Coordenadas (GeoJSON Polygon)
              </Label>
              <span className="text-[10px] text-muted-foreground italic font-mono">
                [long, lat] format
              </span>
            </div>
            <Textarea
              id="geo-talhao"
              value={coordenadas}
              onChange={(e) => setCoordenadas(e.target.value)}
              rows={8}
              className="font-mono text-xs bg-muted/20"
              required
            />
            <p className="text-[10px] text-muted-foreground leading-tight">
              Nota: Certifique-se de que o primeiro e o último ponto da lista de coordenadas sejam
              idênticos para fechar o polígono.
            </p>
          </div>

          {error && (
            <div className="bg-destructive/10 border border-destructive/20 p-3 rounded-md flex items-start gap-2 text-destructive text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" type="button" onClick={onClose} disabled={submitting}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="font-semibold uppercase tracking-wide bg-primary text-primary-foreground min-w-[120px]"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {talhao ? "Salvar Alterações" : "Criar Talhão"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );

  function onOpenChangeHandler(open: boolean) {
    if (!open && !submitting) onClose();
  }
}
