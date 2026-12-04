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
import { Perfil, PapelUsuario } from "@/types";
import { AlertCircle, Loader2 } from "lucide-react";

interface UsuarioFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  usuario?: Perfil | null;
  onSuccess: () => void;
}

const PAPEIS: { valor: PapelUsuario; label: string; descricao: string }[] = [
  { valor: "admin", label: "Administrador", descricao: "Dados e gestão de usuários" },
  { valor: "gestor", label: "Gestor", descricao: "Lê, grava e apaga dados" },
  { valor: "operador", label: "Operador", descricao: "Lê, grava e apaga dados" },
];

export function UsuarioFormDialog({ isOpen, onClose, usuario, onSuccess }: UsuarioFormDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [papel, setPapel] = useState<PapelUsuario>("operador");

  useEffect(() => {
    if (usuario) {
      setNome(usuario.nome);
      setEmail(usuario.email);
      setPapel(usuario.papel);
    } else {
      setNome("");
      setEmail("");
      setPapel("operador");
    }
    setSenha("");
    setError(null);
  }, [usuario, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      if (usuario) {
        const payload: Record<string, unknown> = { nome, papel };
        if (senha) payload["senha"] = senha;
        await apiFetch(`/usuarios/${usuario.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/usuarios", {
          method: "POST",
          body: JSON.stringify({ nome, email, senha, papel }),
        });
      }
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao salvar usuário");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="uppercase tracking-tight font-bold">
            {usuario ? "Editar Usuário" : "Novo Usuário"}
          </DialogTitle>
          <DialogDescription>
            {usuario
              ? "Altere o nome, o papel ou defina uma nova senha."
              : "O usuário poderá acessar o sistema com e-mail e senha."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          <div className="space-y-2">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">
              Nome Completo
            </Label>
            <Input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Maria Souza"
              required
            />
          </div>

          <div className="space-y-2">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">E-mail</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="maria@zambianco.com.br"
              required
              disabled={!!usuario}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">
                {usuario ? "Nova senha (opcional)" : "Senha"}
              </Label>
              <Input
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder={usuario ? "Manter atual" : "Mínimo 8 caracteres"}
                minLength={8}
                required={!usuario}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">Papel</Label>
              <Select value={papel} onValueChange={(v) => setPapel(v as PapelUsuario)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAPEIS.map((p) => (
                    <SelectItem key={p.valor} value={p.valor}>
                      <span className="font-medium">{p.label}</span>
                      <span className="text-muted-foreground text-xs"> — {p.descricao}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Salvar Usuário"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
