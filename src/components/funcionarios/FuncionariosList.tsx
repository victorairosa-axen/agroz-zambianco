import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { Funcionario } from "@/types";
import { useAppStore, useEffectiveFazendaId } from "@/lib/store";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Edit2, Trash2, User, MoreHorizontal, BadgeCheck, BadgeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useState } from "react";
import { FuncionarioFormDialog } from "./FuncionarioFormDialog";

export function FuncionariosList() {
  const { activeFazendaId } = useAppStore();
  const effectiveFazendaId = useEffectiveFazendaId();
  const [editingFuncionario, setEditingFuncionario] = useState<Funcionario | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);

  const { data, isLoading, mutate } = useSWR<Funcionario[]>(
    effectiveFazendaId ? `/funcionarios?fazenda_id=${effectiveFazendaId}` : `/funcionarios`,
    apiFetch,
  );

  const handleDelete = async (id: string) => {
    if (!confirm("Deseja realmente excluir este funcionário?")) return;
    try {
      await apiFetch(`/funcionarios/${id}`, { method: "DELETE" });
      mutate();
    } catch (err) {
      alert("Erro ao excluir funcionário");
    }
  };

  if (!activeFazendaId) return null;

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[...Array(3)].map((_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 border border-dashed rounded-xl bg-muted/5">
        <User className="w-12 h-12 mb-4 opacity-20" />
        <p className="text-sm font-medium text-muted-foreground">
          Nenhum funcionário cadastrado nesta fazenda.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {data.map((func) => (
          <div
            key={func.id}
            className="group relative bg-card border border-border/60 p-5 rounded-2xl shadow-sm hover:shadow-md hover:border-sidebar-primary/30 transition-all duration-300"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center text-sidebar-primary ring-offset-background group-hover:ring-2 ring-sidebar-primary/20 transition-all">
                  <User className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-foreground truncate max-w-[180px]">{func.nome}</h3>
                  <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
                    {func.cargo || "Não definido"}
                  </p>
                </div>
              </div>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full">
                    <MoreHorizontal className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                  <DropdownMenuItem
                    onClick={() => {
                      setEditingFuncionario(func);
                      setIsEditDialogOpen(true);
                    }}
                  >
                    <Edit2 className="w-4 h-4 mr-2" /> Editar
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => handleDelete(func.id)}
                    className="text-destructive"
                  >
                    <Trash2 className="w-4 h-4 mr-2" /> Excluir
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <p className="text-[9px] uppercase font-bold text-muted-foreground/60 tracking-widest">
                  Salário Base
                </p>
                <p className="text-sm font-mono font-bold text-sidebar-primary">
                  {formatCurrency(func.salario_base)}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-[9px] uppercase font-bold text-muted-foreground/60 tracking-widest">
                  Admissão
                </p>
                <p className="text-sm font-medium">{formatDate(func.data_admissao)}</p>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-border/40 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {func.ativo ? (
                  <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-agro-green bg-agro-green/10 px-2 py-0.5 rounded-full">
                    <BadgeCheck className="w-3 h-3" /> Ativo
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                    <BadgeX className="w-3 h-3" /> Inativo
                  </span>
                )}
              </div>
              <p className="text-[10px] font-mono text-muted-foreground">{func.cpf}</p>
            </div>
          </div>
        ))}
      </div>

      <FuncionarioFormDialog
        isOpen={isEditDialogOpen}
        onClose={() => {
          setIsEditDialogOpen(false);
          setEditingFuncionario(null);
        }}
        funcionario={editingFuncionario}
        onSuccess={() => mutate()}
      />
    </div>
  );
}
