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
import { Perfil, PapelUsuario } from "@/types";
import { AlertCircle } from "lucide-react";
import { BotaoSalvar } from "@/visual";

/** Tempo para o check de "Salvo" aparecer antes de o diálogo fechar. */
const MS_FECHAR = 650;

interface UsuarioFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  usuario?: Perfil | null;
  onSuccess: () => void;
}

const ROTULO = "texto-pequeno font-semibold text-ink-2";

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
    setConcluido(false);
  }, [usuario, isOpen]);

  const handleSubmit = async () => {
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
      setConcluido(true);
      fechar.current = setTimeout(onClose, MS_FECHAR);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao salvar usuário");
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{usuario ? "Editar Usuário" : "Novo Usuário"}</DialogTitle>
          <DialogDescription>
            {usuario
              ? "Altere o nome, o papel ou defina uma nova senha."
              : "O usuário poderá acessar o sistema com e-mail e senha."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => e.preventDefault()} className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="usuario-nome" className={ROTULO}>
              Nome completo
            </Label>
            <Input
              id="usuario-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Maria Souza"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="usuario-email" className={ROTULO}>
              E-mail
            </Label>
            <Input
              id="usuario-email"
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
              <Label htmlFor="usuario-senha" className={ROTULO}>
                {usuario ? "Nova senha (opcional)" : "Senha"}
              </Label>
              <Input
                id="usuario-senha"
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder={usuario ? "Manter atual" : "Mínimo 8 caracteres"}
                minLength={8}
                required={!usuario}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="usuario-papel" className={ROTULO}>
                Papel
              </Label>
              <Select value={papel} onValueChange={(v) => setPapel(v as PapelUsuario)}>
                <SelectTrigger id="usuario-papel">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAPEIS.map((p) => (
                    <SelectItem key={p.valor} value={p.valor}>
                      <span className="font-medium">{p.label}</span>
                      <span className="texto-mini text-ink-3"> — {p.descricao}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
              className="h-9 min-w-[150px] px-4"
            >
              Salvar usuário
            </BotaoSalvar>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
