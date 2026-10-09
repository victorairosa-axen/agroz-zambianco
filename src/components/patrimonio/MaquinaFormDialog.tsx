import { useState, useEffect } from "react";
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
import { apiFetch } from "@/lib/api";
import { Maquina } from "@/types";
import { AlertCircle, Loader2 } from "lucide-react";

interface MaquinaFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  fazendaId: string;
  maquina?: Maquina | null;
  onSuccess: () => void;
}

export const COMBUSTIVEIS_PADRAO = ["Diesel S10", "Diesel S500", "Gasolina", "Etanol", "Flex", "Outro"];

const TIPOS_MAQUINA = [
  "Trator",
  "Colheitadeira",
  "Pulverizador",
  "Semeadora",
  "Caminhão",
  "Utilitário",
  "Outros",
];

export function MaquinaFormDialog({
  isOpen,
  onClose,
  fazendaId,
  maquina,
  onSuccess,
}: MaquinaFormDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState("");
  const [valorInicial, setValorInicial] = useState("");
  const [depreciacaoPercentual, setDepreciacaoPercentual] = useState("10");
  const [depreciacaoIntervaloKm, setDepreciacaoIntervaloKm] = useState("5000");
  const [extra, setExtra] = useState<Record<string, string>>({});
  const setE = (k: string, v: string) => setExtra((e) => ({ ...e, [k]: v }));

  useEffect(() => {
    if (maquina) {
      setNome(maquina.nome);
      setTipo(maquina.tipo);
      setValorInicial(maquina.valor_inicial.toString());
      setDepreciacaoPercentual(maquina.depreciacao_percentual.toString());
      setDepreciacaoIntervaloKm(maquina.depreciacao_intervalo_km.toString());
      setExtra({
        patrimonio: maquina.patrimonio ?? "",
        marca: maquina.marca ?? "",
        modelo: maquina.modelo ?? "",
        placa: maquina.placa ?? "",
        ano_fabricacao: maquina.ano_fabricacao?.toString() ?? "",
        horimetro_atual: maquina.horimetro_atual?.toString() ?? "0",
        ativo: maquina.ativo === false ? "false" : "true",
        observacoes: maquina.observacoes ?? "",
        combustivel_padrao: maquina.combustivel_padrao ?? "",
      });
    } else {
      setExtra({ ativo: "true", horimetro_atual: "0" });
      setNome("");
      setTipo("");
      setValorInicial("");
      setDepreciacaoPercentual("10");
      setDepreciacaoIntervaloKm("5000");
    }
    setError(null);
  }, [maquina, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        fazenda_id: fazendaId,
        nome,
        tipo,
        valor_inicial: parseFloat(valorInicial),
        depreciacao_percentual: parseFloat(depreciacaoPercentual),
        depreciacao_intervalo_km: parseFloat(depreciacaoIntervaloKm),
        patrimonio: extra["patrimonio"] || null,
        marca: extra["marca"] || null,
        modelo: extra["modelo"] || null,
        placa: extra["placa"] || null,
        ano_fabricacao: extra["ano_fabricacao"] ? parseInt(extra["ano_fabricacao"]) : null,
        horimetro_atual: parseFloat(extra["horimetro_atual"] || "0") || 0,
        ativo: extra["ativo"] !== "false",
        observacoes: extra["observacoes"] || null,
        combustivel_padrao: extra["combustivel_padrao"] || null,
      };

      const endpoint = maquina ? `/patrimonio/maquinas/${maquina.id}` : "/patrimonio/maquinas";
      const method = maquina ? "PATCH" : "POST";

      await apiFetch(endpoint, {
        method,
        body: JSON.stringify(payload),
      });

      onSuccess();
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao salvar máquina";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="uppercase tracking-tight font-bold">
            {maquina ? "Editar Máquina" : "Nova Máquina"}
          </DialogTitle>
          <DialogDescription>Cadastre ou atualize o maquinário da fazenda.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 py-4">
          <div className="space-y-2">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">
              Nome da Máquina
            </Label>
            <Input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Trator Case IH 230"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">Tipo</Label>
              <Select value={tipo} onValueChange={setTipo} required>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_MAQUINA.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">
                Valor Inicial (R$)
              </Label>
              <Input
                type="number"
                step="0.01"
                value={valorInicial}
                onChange={(e) => setValorInicial(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">
                Depreciação (%)
              </Label>
              <Input
                type="number"
                step="0.1"
                value={depreciacaoPercentual}
                onChange={(e) => setDepreciacaoPercentual(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">
                Intervalo Deprec. (KM)
              </Label>
              <Input
                type="number"
                value={depreciacaoIntervaloKm}
                onChange={(e) => setDepreciacaoIntervaloKm(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {[
              ["patrimonio", "Patrimônio / identificação"],
              ["placa", "Placa"],
              ["marca", "Marca"],
              ["modelo", "Modelo"],
              ["ano_fabricacao", "Ano"],
              ["horimetro_atual", "Horímetro atual (h)"],
            ].map(([k = "", rot]) => (
              <div key={k} className="space-y-2">
                <Label className="text-[10px] uppercase font-bold text-muted-foreground">{rot}</Label>
                <Input
                  type={k === "ano_fabricacao" || k === "horimetro_atual" ? "number" : "text"}
                  step={k === "horimetro_atual" ? "0.1" : undefined}
                  value={extra[k] ?? ""}
                  onChange={(e) => setE(k!, e.target.value)}
                />
              </div>
            ))}
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">Situação</Label>
              <Select value={extra["ativo"] ?? "true"} onValueChange={(v) => setE("ativo", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="true">Ativa</SelectItem>
                  <SelectItem value="false">Inativa</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">Combustível padrão</Label>
              <Select value={extra["combustivel_padrao"] || "nenhum"} onValueChange={(v) => setE("combustivel_padrao", v === "nenhum" ? "" : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="nenhum">Não definido</SelectItem>
                  {COMBUSTIVEIS_PADRAO.map((c) => <SelectItem key={c} value={c}>{c === "Diesel S500" ? "Diesel S500 (comum)" : c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">Informações operacionais</Label>
              <Input value={extra["observacoes"] ?? ""} onChange={(e) => setE("observacoes", e.target.value)} />
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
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
              className="uppercase font-bold text-xs bg-sidebar-primary text-sidebar-primary-foreground min-w-[120px]"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Salvar Máquina"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
