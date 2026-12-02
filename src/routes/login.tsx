import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Tractor } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Entrar · Zambianco Agro ERP" }] }),
  component: LoginPage,
});

/** Só aceita voltar para um caminho interno do app. */
function destinoSeguro(volta: string | null): string {
  if (!volta || !volta.startsWith("/") || volta.startsWith("//") || volta.startsWith("/login"))
    return "/dashboard";
  return volta;
}

function LoginPage() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [entrando, setEntrando] = useState(false);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setEntrando(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: senha,
    });
    if (error) {
      setErro(
        error.message === "Invalid login credentials"
          ? "E-mail ou senha incorretos"
          : `Não foi possível entrar: ${error.message}`,
      );
      setEntrando(false);
      return;
    }
    const volta = new URLSearchParams(window.location.search).get("volta");
    window.location.assign(destinoSeguro(volta));
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 font-sans">
      <form
        onSubmit={entrar}
        className="w-full max-w-sm space-y-5 rounded-xl border border-border bg-card p-8 shadow-sm"
      >
        <div className="flex items-center gap-3">
          <Tractor className="h-7 w-7 text-agro-green" />
          <div>
            <p className="text-lg font-semibold text-foreground">Agro ERP</p>
            <p className="text-sm text-muted-foreground">Zambianco · entre para continuar</p>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="senha">Senha</Label>
          <Input
            id="senha"
            type="password"
            autoComplete="current-password"
            required
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </div>
        {erro && (
          <p role="alert" className="text-sm text-destructive">
            {erro}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={entrando}>
          {entrando ? "Entrando…" : "Entrar"}
        </Button>
        <p className="text-xs text-muted-foreground">
          Sem acesso? Peça a um administrador para criar o seu usuário em Usuários.
        </p>
      </form>
    </div>
  );
}
