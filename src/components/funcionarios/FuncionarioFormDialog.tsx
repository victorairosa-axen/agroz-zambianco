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
import { Funcionario } from "@/types";
import { useAppStore } from "@/lib/store";
import { AlertCircle, Loader2 } from "lucide-react";

interface FuncionarioFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  funcionario?: Funcionario | null;
  onSuccess: () => void;
}

const CARGOS = [
  "Gerente",
  "Operador de Máquinas",
  "Auxiliar de Campo",
  "Agrônomo",
  "Administrativo",
  "Outros",
];

export function FuncionarioFormDialog({
  isOpen,
  onClose,
  funcionario,
  onSuccess,
}: FuncionarioFormDialogProps) {
  const { activeFazendaId } = useAppStore();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nome, setNome] = useState("");
  const [cpf, setCpf] = useState("");
  const [cargo, setCargo] = useState("");
  const [salarioBase, setSalarioBase] = useState("");
  const [dataAdmissao, setDataAdmissao] = useState(new Date().toISOString().split("T")[0]);

  useEffect(() => {
    if (funcionario) {
      setNome(funcionario.nome);
      setCpf(funcionario.cpf);
      setCargo(funcionario.cargo);
      setSalarioBase(funcionario.salario_base.toString());
      setDataAdmissao(funcionario.data_admissao);
    } else {
      setNome("");
      setCpf("");
      setCargo("");
      setSalarioBase("");
      setDataAdmissao(new Date().toISOString().split("T")[0]);
    }
    setError(null);
  }, [funcionario, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFazendaId) {
      setError("Selecione uma fazenda ativa no topo da página.");
      return;
    }
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        fazenda_id: activeFazendaId,
        nome,
        cpf,
        cargo,
        salario_base: parseFloat(salarioBase),
        data_admissao: dataAdmissao,
        ativo: true,
      };

      const endpoint = funcionario ? `/funcionarios/${funcionario.id}` : "/funcionarios";
      const method = funcionario ? "PATCH" : "POST";

      await apiFetch(endpoint, {
        method,
        body: JSON.stringify(payload),
      });

      onSuccess();
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao salvar funcionário";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="uppercase tracking-tight font-bold">
            {funcionario ? "Editar Funcionário" : "Novo Funcionário"}
          </DialogTitle>
          <DialogDescription>Cadastre as informações básicas do colaborador.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          <div className="space-y-2">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">
              Nome Completo
            </Label>
            <Input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: João da Silva"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">CPF</Label>
              <Input
                value={cpf}
                onChange={(e) => setCpf(e.target.value)}
                placeholder="000.000.000-00"
                required
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">Cargo</Label>
              <Select value={cargo} onValueChange={setCargo} required>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  {CARGOS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">
                Salário Base (R$)
              </Label>
              <Input
                type="number"
                step="0.01"
                value={salarioBase}
                onChange={(e) => setSalarioBase(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">
                Data Admissão
              </Label>
              <Input
                type="date"
                value={dataAdmissao}
                onChange={(e) => setDataAdmissao(e.target.value)}
                required
              />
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
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Salvar Funcionário"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
