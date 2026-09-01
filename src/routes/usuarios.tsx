// Gestão de usuários do sistema — lista os perfis (tabela public.perfis),
// cria usuários no Supabase Auth, altera papel/senha e ativa/desativa acesso.

import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import useSWR from "swr";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { Perfil, PapelUsuario } from "@/types";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { UsuarioFormDialog } from "@/components/usuarios/UsuarioFormDialog";
import { ShieldCheck, UserPlus, Pencil, Ban, CheckCircle2, AlertCircle } from "lucide-react";

export const Route = createFileRoute("/usuarios")({
  component: UsuariosPage,
});

const PAPEL_BADGE: Record<PapelUsuario, { label: string; classe: string }> = {
  admin: { label: "Admin", classe: "text-agro-amber bg-agro-amber/10" },
  gestor: { label: "Gestor", classe: "text-agro-blue bg-agro-blue/10" },
  operador: { label: "Operador", classe: "text-muted-foreground bg-muted" },
};

function UsuariosPage() {
  const { data: usuarios, isLoading, error, mutate } = useSWR<Perfil[]>("/usuarios", apiFetch);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Perfil | null>(null);
  const [desativando, setDesativando] = useState<Perfil | null>(null);

  const handleEdit = (u: Perfil) => {
    setEditing(u);
    setIsFormOpen(true);
  };

  const handleNovo = () => {
    setEditing(null);
    setIsFormOpen(true);
  };

  const handleReativar = async (u: Perfil) => {
    try {
      await apiFetch(`/usuarios/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ ativo: true }),
      });
      toast.success(`Acesso de ${u.nome} reativado`);
      mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao reativar usuário");
    }
  };

  const confirmarDesativar = async () => {
    if (!desativando) return;
    try {
      await apiFetch(`/usuarios/${desativando.id}`, {
        method: "PATCH",
        body: JSON.stringify({ ativo: false }),
      });
      toast.success(`Acesso de ${desativando.nome} desativado`);
      mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao desativar usuário");
    } finally {
      setDesativando(null);
    }
  };

  return (
    <div className="space-y-6 pb-12 flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-sidebar-primary/10 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-sidebar-primary" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground tracking-wide uppercase">
              Gestão de Usuários
            </h2>
            <p className="text-xs text-muted-foreground font-medium">
              Acessos ao sistema, papéis e permissões
            </p>
          </div>
        </div>
        <Button
          onClick={handleNovo}
          className="gap-2 font-bold uppercase tracking-wide bg-sidebar-primary text-sidebar-primary-foreground shadow-md hover:shadow-lg transition-all"
        >
          <UserPlus className="w-4 h-4" /> Novo Usuário
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error instanceof Error ? error.message : "Não foi possível carregar os usuários."}
        </div>
      )}

      <div className="rolagem-x flex-1 min-h-0 overflow-auto rounded-xl border border-border bg-card">
        {isLoading ? (
          <div className="p-4 space-y-4">
            <Skeleton className="w-full h-12" />
            <Skeleton className="w-full h-12" />
            <Skeleton className="w-full h-12" />
          </div>
        ) : !usuarios || usuarios.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground text-sm font-medium">
            Nenhum usuário cadastrado. Use &quot;Novo Usuário&quot; para criar o primeiro acesso.
          </div>
        ) : (
          <table className="w-full min-w-[760px] text-sm text-left">
            <thead className="text-xs uppercase tracking-wide text-muted-foreground bg-muted sticky top-0">
              <tr>
                <th className="py-3 px-4 font-semibold">Nome</th>
                <th className="py-3 px-4 font-semibold">E-mail</th>
                <th className="py-3 px-4 font-semibold text-center">Papel</th>
                <th className="py-3 px-4 font-semibold text-center">Status</th>
                <th className="py-3 px-4 font-semibold">Criado em</th>
                <th className="py-3 px-4 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => {
                const badge = PAPEL_BADGE[u.papel] ?? PAPEL_BADGE.operador;
                return (
                  <tr
                    key={u.id}
                    className="border-b border-border hover:bg-muted/30 transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-foreground">{u.nome}</td>
                    <td className="py-3 px-4 text-muted-foreground">{u.email}</td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${badge.classe}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                          u.ativo
                            ? "text-agro-green bg-agro-green/10"
                            : "text-destructive bg-destructive/10"
                        }`}
                      >
                        {u.ativo ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-muted-foreground font-mono text-xs">
                      {new Date(u.created_at).toLocaleDateString("pt-BR")}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(u)}
                          className="h-8 gap-1.5 text-xs font-bold uppercase"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Editar
                        </Button>
                        {u.ativo ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDesativando(u)}
                            className="h-8 gap-1.5 text-xs font-bold uppercase text-destructive hover:text-destructive"
                          >
                            <Ban className="w-3.5 h-3.5" /> Desativar
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleReativar(u)}
                            className="h-8 gap-1.5 text-xs font-bold uppercase text-agro-green hover:text-agro-green"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Reativar
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <UsuarioFormDialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        usuario={editing}
        onSuccess={() => {
          toast.success(editing ? "Usuário atualizado" : "Usuário criado");
          mutate();
        }}
      />

      <AlertDialog open={!!desativando} onOpenChange={(open) => !open && setDesativando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desativar acesso de {desativando?.nome}?</AlertDialogTitle>
            <AlertDialogDescription>
              O usuário não conseguirá mais entrar no sistema. O histórico é preservado e o acesso
              pode ser reativado a qualquer momento.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="uppercase font-bold text-xs">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmarDesativar}
              className="uppercase font-bold text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Desativar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
