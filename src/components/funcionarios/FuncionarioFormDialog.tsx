import { useState, useEffect, useRef } from "react";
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
import { hojeISO } from "@/lib/utils";
import { Funcionario } from "@/types";
import { useAppStore } from "@/lib/store";
import { AlertCircle } from "lucide-react";
import { BotaoSalvar } from "@/visual";

/** Tempo para o check de "Salvo" aparecer antes de o diálogo fechar. */
const MS_FECHAR = 650;
const ROTULO = "texto-pequeno font-semibold text-ink-2";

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
  const [dataAdmissao, setDataAdmissao] = useState(hojeISO());
  // Depois de salvar, o botão mostra o check e o diálogo fecha logo em seguida (sem salvar de novo).
  const [concluido, setConcluido] = useState(false);
  const fechar = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (fechar.current) clearTimeout(fechar.current);
    },
    [],
  );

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
      setDataAdmissao(hojeISO());
    }
    setError(null);
    setConcluido(false);
  }, [funcionario, isOpen]);

  const handleSubmit = async () => {
    if (!activeFazendaId) {
      const aviso = "Selecione uma fazenda ativa no topo da página.";
      setError(aviso);
      throw new Error(aviso);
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
      setConcluido(true);
      fechar.current = setTimeout(onClose, MS_FECHAR);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao salvar funcionário";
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
          <DialogTitle>{funcionario ? "Editar Funcionário" : "Novo Funcionário"}</DialogTitle>
          <DialogDescription>Cadastre as informações básicas do colaborador.</DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => e.preventDefault()} className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="funcionario-nome" className={ROTULO}>
              Nome completo
            </Label>
            <Input
              id="funcionario-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: João da Silva"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="funcionario-cpf" className={ROTULO}>
                CPF
              </Label>
              <Input
                id="funcionario-cpf"
                value={cpf}
                onChange={(e) => setCpf(e.target.value)}
                placeholder="000.000.000-00"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="funcionario-cargo" className={ROTULO}>
                Cargo
              </Label>
              <Select value={cargo} onValueChange={setCargo} required>
                <SelectTrigger id="funcionario-cargo">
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
              <Label htmlFor="funcionario-salario" className={ROTULO}>
                Salário base (R$)
              </Label>
              <Input
                id="funcionario-salario"
                type="number"
                step="0.01"
                value={salarioBase}
                onChange={(e) => setSalarioBase(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="funcionario-admissao" className={ROTULO}>
                Data de admissão
              </Label>
              <Input
                id="funcionario-admissao"
                type="date"
                value={dataAdmissao}
                onChange={(e) => setDataAdmissao(e.target.value)}
                required
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="campo-tremer flex items-center gap-2 rounded-xl border border-[var(--error)]/25 bg-error-soft p-3 texto-pequeno font-medium text-error-strong"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
              {error}
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
              Cancelar
            </Button>
            <BotaoSalvar
              type="submit"
              aoSalvar={handleSubmit}
              disabled={concluido}
              className="h-9 min-w-[170px] px-4"
            >
              Salvar funcionário
            </BotaoSalvar>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
