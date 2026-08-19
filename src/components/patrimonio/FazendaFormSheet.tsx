import { useState, useEffect } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/api";
import { Fazenda } from "@/types";
import { AlertCircle, Loader2 } from "lucide-react";

interface FazendaFormSheetProps {
  isOpen: boolean;
  onClose: () => void;
  fazenda?: Fazenda | null;
  onSuccess: () => void;
}

export function FazendaFormSheet({ isOpen, onClose, fazenda, onSuccess }: FazendaFormSheetProps) {
  const [nome, setNome] = useState("");
  const [localizacao, setLocalizacao] = useState("");
  const [area, setArea] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (fazenda) {
      setNome(fazenda.nome);
      setLocalizacao(fazenda.localizacao);
      setArea(fazenda.area_total_hectares.toString());
    } else {
      setNome("");
      setLocalizacao("");
      setArea("");
    }
    setError(null);
  }, [fazenda, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const payload = {
      nome,
      localizacao,
      area_total_hectares: Number(area),
    };

    try {
      if (fazenda) {
        await apiFetch(`/fazendas/${fazenda.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/fazendas", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao salvar fazenda";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={isOpen} onOpenChange={onClose}>
      <SheetContent className="sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="text-xl uppercase tracking-wide">
            {fazenda ? "Editar Fazenda" : "Nova Fazenda"}
          </SheetTitle>
          <SheetDescription>
            {fazenda
              ? "Atualize os dados da sua propriedade."
              : "Cadastre uma nova propriedade rural no sistema."}
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="space-y-6 py-6">
          <div className="space-y-2">
            <Label
              htmlFor="nome"
              className="text-xs uppercase tracking-wide font-semibold text-muted-foreground"
            >
              Nome da Fazenda
            </Label>
            <Input
              id="nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Fazenda Bela Vista"
              required
            />
          </div>

          <div className="space-y-2">
            <Label
              htmlFor="localizacao"
              className="text-xs uppercase tracking-wide font-semibold text-muted-foreground"
            >
              Localização / Cidade
            </Label>
            <Input
              id="localizacao"
              value={localizacao}
              onChange={(e) => setLocalizacao(e.target.value)}
              placeholder="Ex: Sorriso - MT"
              required
            />
          </div>

          <div className="space-y-2">
            <Label
              htmlFor="area"
              className="text-xs uppercase tracking-wide font-semibold text-muted-foreground"
            >
              Área Total (Hectares)
            </Label>
            <Input
              id="area"
              type="number"
              step="0.01"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="0.00"
              required
              className="font-mono"
            />
          </div>

          {error && (
            <div className="bg-destructive/10 border border-destructive/20 p-3 rounded-md flex items-start gap-2 text-destructive text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <SheetFooter>
            <Button variant="outline" type="button" onClick={onClose} disabled={submitting}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="font-semibold uppercase tracking-wide bg-primary text-primary-foreground min-w-[120px]"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {fazenda ? "Salvar Alterações" : "Criar Fazenda"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
