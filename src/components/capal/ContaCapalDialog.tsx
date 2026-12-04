import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { apiFetch } from "@/lib/api";
import { cifrarSenha } from "@/lib/capal/contas";
import { AlertCircle, Lock } from "lucide-react";
import type { ContaCapal } from "./tipos";

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  conta: ContaCapal | null;
  aoSalvar: () => void;
}

/** Cadastro e alteração de uma matrícula. A senha é cifrada aqui, no navegador,
 *  com a chave pública do coletor; o servidor recebe só o texto cifrado. */
export function ContaCapalDialog({ aberto, aoFechar, conta, aoSalvar }: Props) {
  const [matricula, setMatricula] = useState("");
  const [titular, setTitular] = useState("");
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [ativa, setAtiva] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setMatricula(conta?.matricula ?? "");
    setTitular(conta?.titular ?? "");
    setUsuario(conta?.usuario ?? "");
    setAtiva(conta?.ativa ?? true);
    setSenha("");
    setErro(null);
  }, [conta, aberto]);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    setErro(null);
    try {
      const m = matricula.trim();
      let senha_cifrada: string | undefined;
      if (senha) {
        // chave lida na hora: se o coletor trocou de chave, a senha nova já sai certa
        const { chave } = await apiFetch<{ chave: string | null }>("/capal/chave-publica");
        if (!chave)
          throw new Error(
            "Chave do coletor não configurada no servidor: não dá para salvar senha ainda",
          );
        senha_cifrada = await cifrarSenha(chave, m, senha);
      }
      const dados = { titular, usuario, ativa, ...(senha_cifrada ? { senha_cifrada } : {}) };
      if (conta)
        await apiFetch(`/capal/contas/${conta.matricula}`, {
          method: "PATCH",
          body: JSON.stringify(dados),
        });
      else
        await apiFetch("/capal/contas", {
          method: "POST",
          body: JSON.stringify({ matricula: m, ...dados }),
        });
      setSenha("");
      aoSalvar();
      aoFechar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao salvar a conta");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={aoFechar}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display texto-subtitulo font-bold tracking-tight text-ink">
            {conta ? `Matrícula ${conta.matricula}` : "Nova matrícula CAPAL"}
          </DialogTitle>
          <DialogDescription>
            Acesso à Área do Cooperado. A senha é cifrada neste navegador e só abre no computador do
            coletor; depois de salva, ninguém a vê, nem aqui.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={salvar} className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="texto-micro font-bold uppercase tracking-[0.08em] text-ink-3">
                Matrícula
              </Label>
              <Input
                value={matricula}
                onChange={(e) => setMatricula(e.target.value.replace(/\D/g, ""))}
                inputMode="numeric"
                maxLength={10}
                required
                disabled={!!conta}
              />
            </div>
            <div className="space-y-2">
              <Label className="texto-micro font-bold uppercase tracking-[0.08em] text-ink-3">
                Usuário
              </Label>
              <Input
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                placeholder="Igual à matrícula"
                autoComplete="off"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="texto-micro font-bold uppercase tracking-[0.08em] text-ink-3">
              Titular
            </Label>
            <Input value={titular} onChange={(e) => setTitular(e.target.value)} maxLength={120} />
          </div>

          <div className="space-y-2">
            <Label className="texto-micro font-bold uppercase tracking-[0.08em] text-ink-3">
              {conta ? "Nova senha (opcional)" : "Senha"}
            </Label>
            <div className="relative">
              <Lock
                className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-3"
                aria-hidden
              />
              <Input
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder={conta?.tem_senha ? "Manter a atual" : "Senha da Área do Cooperado"}
                autoComplete="new-password"
                required={!conta || !conta.tem_senha}
                className="pl-8"
              />
            </div>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[var(--sup-linha)] bg-surface-sunk px-3 py-2.5">
            <span className="texto-pequeno font-medium text-ink">
              Coletar todo dia
              <span className="block texto-mini font-normal text-ink-3">
                Desligada, a matrícula fica pausada
              </span>
            </span>
            <Switch checked={ativa} onCheckedChange={setAtiva} />
          </label>

          {erro && (
            <div
              role="alert"
              className="campo-tremer flex items-center gap-2 rounded-xl border border-error/25 bg-error-soft p-3 texto-mini font-medium text-error-strong"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
              {erro}
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="ghost" onClick={aoFechar} disabled={salvando}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={salvando}
              className="min-w-[120px]"
              aria-busy={salvando || undefined}
            >
              {salvando ? (
                <>
                  <span aria-hidden className="btn-giro" /> Salvando…
                </>
              ) : (
                "Salvar"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
