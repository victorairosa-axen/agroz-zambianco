import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { Funcionario } from "@/types";
import { useAppStore, useEffectiveFazendaId } from "@/lib/store";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Edit2, Trash2, User, MoreHorizontal } from "lucide-react";
import { Esqueleto, Selo } from "@/visual";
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
      <div
        className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
        role="status"
        aria-label="Carregando os funcionários"
      >
        {[...Array(3)].map((_, i) => (
          <div key={i} className="sup gap-4 p-5" style={{ ["--i" as string]: i }}>
            <div className="flex items-center gap-3">
              <Esqueleto altura={44} largura={44} raio={14} />
              <div className="flex-1 space-y-2">
                <Esqueleto altura={12} largura="60%" />
                <Esqueleto altura={9} largura="35%" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Esqueleto altura={22} largura="80%" />
              <Esqueleto altura={22} largura="70%" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="sup sup--estatico vazio border-dashed">
        <span className="vazio__icone bg-accent-soft text-accent-ink" aria-hidden>
          <User className="h-5 w-5" />
        </span>
        <p className="texto-corpo font-semibold text-ink-2">
          Nenhum funcionário cadastrado nesta fazenda.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.map((func, i) => (
          <div
            key={func.id}
            className="sup sup--interativo group p-5"
            style={{ ["--i" as string]: Math.min(i, 8) }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-accent-soft text-accent-ink transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100">
                  <User className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate font-display texto-corpo font-bold text-ink">
                    {func.nome}
                  </h3>
                  <p className="texto-micro font-semibold uppercase tracking-[.06em] text-ink-3">
                    {func.cargo || "Não definido"}
                  </p>
                </div>
              </div>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-full"
                    aria-label={`Ações de ${func.nome}`}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                  <DropdownMenuItem
                    onClick={() => {
                      setEditingFuncionario(func);
                      setIsEditDialogOpen(true);
                    }}
                  >
                    <Edit2 className="mr-2 h-4 w-4" /> Editar
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => handleDelete(func.id)}
                    className="text-destructive"
                  >
                    <Trash2 className="mr-2 h-4 w-4" /> Excluir
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-4">
              <div className="space-y-0.5">
                <dt className="texto-micro font-bold uppercase tracking-[.06em] text-ink-4">
                  Salário base
                </dt>
                <dd className="font-display texto-medio font-bold tabular text-ink">
                  {formatCurrency(func.salario_base)}
                </dd>
              </div>
              <div className="space-y-0.5">
                <dt className="texto-micro font-bold uppercase tracking-[.06em] text-ink-4">
                  Admissão
                </dt>
                <dd className="texto-corpo font-medium tabular text-ink-2">
                  {formatDate(func.data_admissao)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex items-center justify-between border-t border-[var(--sup-linha)] pt-3">
              <Selo tom={func.ativo ? "ok" : "neutro"}>{func.ativo ? "Ativo" : "Inativo"}</Selo>
              <p className="texto-mini tabular text-ink-4">{func.cpf}</p>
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
