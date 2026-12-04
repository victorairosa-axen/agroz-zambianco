// Gestão de usuários do sistema — lista os perfis (tabela public.perfis),
// cria usuários no Supabase Auth, altera papel/senha e ativa/desativa acesso.

import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import useSWR from "swr";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { Perfil, PapelUsuario } from "@/types";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { ENTRADA, ESCALONADO, EsqueletoTabela, Selo, type Tom } from "@/visual";

export const Route = createFileRoute("/usuarios")({
  component: UsuariosPage,
});

const PAPEL_BADGE: Record<PapelUsuario, { label: string; tom: Tom }> = {
  admin: { label: "Admin", tom: "accent" },
  gestor: { label: "Gestor", tom: "info" },
  operador: { label: "Operador", tom: "neutro" },
};

/** Mínimo de letras do motivo: só confirma a intenção, o motivo não é gravado. */
const MOTIVO_MINIMO = 3;

function UsuariosPage() {
  const { data: usuarios, isLoading, error, mutate } = useSWR<Perfil[]>("/usuarios", apiFetch);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Perfil | null>(null);
  const [desativando, setDesativando] = useState<Perfil | null>(null);
  const [motivo, setMotivo] = useState("");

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
      setMotivo("");
    }
  };

  const total = usuarios?.length ?? 0;
  const ativos = usuarios?.filter((u) => u.ativo).length ?? 0;
  const admins = usuarios?.filter((u) => u.papel === "admin").length ?? 0;

  return (
    <div className="flex h-full flex-col space-y-5 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent-ink">
            <ShieldCheck className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h2 className="font-display texto-subtitulo font-bold tracking-tight text-ink">
              Gestão de Usuários
            </h2>
            <p className="texto-pequeno text-ink-3">Acessos ao sistema, papéis e permissões</p>
          </div>
        </div>
        <Button onClick={handleNovo} className="gap-2">
          <UserPlus className="h-4 w-4" aria-hidden /> Novo Usuário
        </Button>
      </div>

      {usuarios && usuarios.length > 0 ? (
        <div className="flex flex-wrap gap-2" aria-label="Resumo dos acessos">
          <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[var(--sup-borda)] bg-surface px-3 texto-pequeno text-ink-3">
            <b className="font-display tabular text-ink">{total}</b> usuários
          </span>
          <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[var(--sup-borda)] bg-surface px-3 texto-pequeno text-ink-3">
            <b className="font-display tabular text-ink">{ativos}</b> com acesso ativo
          </span>
          <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[var(--sup-borda)] bg-surface px-3 texto-pequeno text-ink-3">
            <b className="font-display tabular text-ink">{admins}</b> admin
          </span>
        </div>
      ) : null}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[var(--error)]/25 bg-error-soft p-3 texto-pequeno font-medium text-error-strong"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
          {error instanceof Error ? error.message : "Não foi possível carregar os usuários."}
        </div>
      )}

      {isLoading ? (
        <EsqueletoTabela linhas={4} colunas={6} rotulo="Carregando os usuários" />
      ) : !usuarios || usuarios.length === 0 ? (
        <div className="sup sup--estatico vazio">
          <span className="vazio__icone bg-accent-soft text-accent-ink" aria-hidden>
            <UserPlus className="h-5 w-5" />
          </span>
          <p className="texto-corpo font-semibold text-ink-2">Nenhum usuário cadastrado.</p>
          <p className="texto-pequeno text-ink-3">
            Use &quot;Novo Usuário&quot; para criar o primeiro acesso.
          </p>
        </div>
      ) : (
        <div className="sup sup--estatico rolagem-x min-h-0 overflow-auto">
          <table className="w-full min-w-[760px] text-left texto-pequeno">
            <thead className="sticky top-0 z-[1] bg-surface-sunk/95 backdrop-blur-sm">
              <tr className="border-b border-[var(--sup-linha)]">
                {["Nome", "E-mail", "Papel", "Status", "Criado em", "Ações"].map((t, i) => (
                  <th
                    key={t}
                    className={`px-4 py-2.5 texto-micro font-bold uppercase tracking-[.06em] text-ink-3 ${
                      i === 2 || i === 3 ? "text-center" : i === 5 ? "text-right" : ""
                    }`}
                  >
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <motion.tbody variants={ESCALONADO(0.035)} initial="oculto" animate="visivel">
              {usuarios.map((u) => {
                const badge = PAPEL_BADGE[u.papel] ?? PAPEL_BADGE.operador;
                return (
                  <motion.tr
                    key={u.id}
                    variants={ENTRADA}
                    className="tab-linha border-b border-[var(--sup-linha)] last:border-0"
                  >
                    <td className="px-4 py-3 font-semibold text-ink">{u.nome}</td>
                    <td className="px-4 py-3 text-ink-3">{u.email}</td>
                    <td className="px-4 py-3 text-center">
                      <Selo tom={badge.tom}>{badge.label}</Selo>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Selo tom={u.ativo ? "ok" : "neutro"}>{u.ativo ? "Ativo" : "Inativo"}</Selo>
                    </td>
                    <td className="px-4 py-3 tabular text-ink-3">
                      {new Date(u.created_at).toLocaleDateString("pt-BR")}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(u)}
                          className="h-8 gap-1.5"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden /> Editar
                        </Button>
                        {u.ativo ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDesativando(u)}
                            className="h-8 gap-1.5 text-error hover:bg-error-soft hover:text-error-strong"
                          >
                            <Ban className="h-3.5 w-3.5" aria-hidden /> Desativar
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleReativar(u)}
                            className="h-8 gap-1.5 text-accent-ink hover:bg-accent-soft hover:text-accent-ink"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Reativar
                          </Button>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                );
              })}
            </motion.tbody>
          </table>
        </div>
      )}

      <UsuarioFormDialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        usuario={editing}
        onSuccess={() => {
          toast.success(editing ? "Usuário atualizado" : "Usuário criado");
          mutate();
        }}
      />

      <AlertDialog
        open={!!desativando}
        onOpenChange={(open) => {
          if (!open) {
            setDesativando(null);
            setMotivo("");
          }
        }}
      >
        <AlertDialogContent className="dialogo max-w-md rounded-2xl border-[var(--sup-borda)] bg-surface">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-lg font-semibold tracking-tight text-ink">
              Desativar acesso de {desativando?.nome}?
            </AlertDialogTitle>
            <AlertDialogDescription className="texto-pequeno text-ink-3">
              O usuário não conseguirá mais entrar no sistema. O histórico é preservado e o acesso
              pode ser reativado a qualquer momento.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="motivo-desativar" className="texto-pequeno font-semibold text-ink-2">
              Motivo da desativação
            </Label>
            <Input
              id="motivo-desativar"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex.: saiu da equipe"
              autoComplete="off"
              aria-describedby="motivo-desativar-ajuda"
            />
            <p id="motivo-desativar-ajuda" className="texto-mini text-ink-4">
              Só para confirmar. O motivo não fica gravado no sistema.
            </p>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmarDesativar}
              disabled={motivo.trim().length < MOTIVO_MINIMO}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Desativar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
