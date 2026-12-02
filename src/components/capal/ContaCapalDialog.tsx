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
import { AlertCircle, Loader2, Lock } from "lucide-react";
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
          <DialogTitle className="uppercase tracking-tight font-bold">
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
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">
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
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">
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
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Titular</Label>
            <Input value={titular} onChange={(e) => setTitular(e.target.value)} maxLength={120} />
          </div>

          <div className="space-y-2">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">
              {conta ? "Nova senha (opcional)" : "Senha"}
            </Label>
            <div className="relative">
              <Lock className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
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

          <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
            <span className="text-sm">
              Coletar todo dia
              <span className="block text-xs text-muted-foreground">
                Desligada, a matrícula fica pausada
              </span>
            </span>
            <Switch checked={ativa} onCheckedChange={setAtiva} />
          </label>

          {erro && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {erro}
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={aoFechar}
              disabled={salvando}
              className="uppercase font-bold text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={salvando}
              className="uppercase font-bold text-xs bg-sidebar-primary text-sidebar-primary-foreground min-w-[120px]"
            >
              {salvando ? <Loader2 className="w-4 h-4 animate-spin" /> : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
