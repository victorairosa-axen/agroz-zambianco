import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Tractor, Wallet, Wheat } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BarsH, Donut, HeatStrip, KpiCartao, Selo } from "@/visual";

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

// Vitrine da tela de entrada: DADOS DE EXEMPLO, fixos e fictícios (nada vem do banco).
const EXEMPLO = {
  saldo: [182, 176, 191, 205, 198, 214, 231, 226, 240, 252, 248, 263],
  colheita: [
    { rotulo: "Soja", valor: 62, cor: "var(--accent)" },
    { rotulo: "Milho", valor: 28, cor: "var(--heat-3)" },
    { rotulo: "Trigo", valor: 10, cor: "var(--heat-2)" },
  ],
  chuva: [2, 0, 1, 3, 4, 2, 0, 0, 1, 2, 4, 3, 1, 0],
  talhoes: [
    { rotulo: "Talhão Norte", valor: 64 },
    { rotulo: "Talhão Sede", valor: 58 },
    { rotulo: "Talhão Baixada", valor: 51 },
  ],
};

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
    <div className="grid min-h-screen bg-ground font-sans lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="flex items-center justify-center px-4 py-10">
        <form
          onSubmit={entrar}
          className="sup w-full max-w-sm space-y-5 p-8"
          aria-label="Entrar no sistema"
        >
          <div className="flex items-center gap-3">
            <span className="inline-grid h-11 w-11 place-items-center rounded-2xl bg-accent-soft text-accent-ink">
              <Tractor className="h-6 w-6" aria-hidden />
            </span>
            <div>
              <p className="font-display text-xl font-bold tracking-tight text-ink">Agro ERP</p>
              <p className="text-sm text-ink-3">Zambianco · entre para continuar</p>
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
            <p role="alert" className="campo-erro campo-tremer">
              {erro}
            </p>
          )}
          <Button type="submit" className="h-10 w-full" disabled={entrando}>
            {entrando ? (
              <>
                <span aria-hidden className="btn-giro" /> Entrando…
              </>
            ) : (
              "Entrar"
            )}
          </Button>
          <p className="text-xs text-ink-3">
            Sem acesso? Peça a um administrador para criar o seu usuário em Usuários.
          </p>
        </form>
      </div>

      {/* vitrine bento, só a partir do tablet largo; dados fictícios */}
      <aside
        className="relative hidden overflow-hidden border-l border-[var(--sup-linha)] bg-[radial-gradient(120%_80%_at_80%_0%,var(--accent-soft),transparent_60%)] p-10 lg:flex lg:items-center lg:justify-center"
        aria-label="Vitrine com dados de exemplo"
      >
        <div className="grid w-full max-w-2xl grid-cols-6 gap-4">
          <div className="col-span-6 flex items-center justify-between">
            <p className="font-display text-2xl font-bold tracking-tight text-ink">
              A safra inteira num lugar só
            </p>
            <Selo tom="neutro">Dados de exemplo</Selo>
          </div>
          <div className="col-span-3">
            <KpiCartao
              rotulo="Saldo do mês"
              valor={263400}
              formato="moeda"
              icone={Wallet}
              delta={{ texto: "+6,0% vs. mês anterior", bom: true }}
              serie={EXEMPLO.saldo}
              indice={0}
            />
          </div>
          <div className="col-span-3">
            <KpiCartao
              rotulo="Produtividade média"
              valor={58.4}
              formato="decimal"
              icone={Wheat}
              apoio="sc/ha na safra"
              serie={[51, 53, 52, 55, 56, 58.4]}
              indice={1}
            />
          </div>
          <div
            className="sup col-span-3 flex-row items-center gap-4 p-4"
            style={{ ["--i" as string]: 2 }}
          >
            <Donut
              segmentos={EXEMPLO.colheita}
              rotulo="Área por cultura"
              tamanho={112}
              espessura={14}
              centro={
                <span className="text-lg font-bold text-ink">
                  1.240
                  <br />
                  <span className="text-[11px] font-semibold text-ink-3">ha</span>
                </span>
              }
            />
            <ul className="space-y-1.5 text-sm text-ink-2">
              {EXEMPLO.colheita.map((c) => (
                <li key={c.rotulo} className="flex items-center gap-2">
                  <span className="legenda__marca" style={{ background: c.cor }} />
                  {c.rotulo} <b className="font-display text-ink">{c.valor}%</b>
                </li>
              ))}
            </ul>
          </div>
          <div className="sup col-span-3 gap-3 p-4" style={{ ["--i" as string]: 3 }}>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">
              Produtividade por talhão (sc/ha)
            </p>
            <BarsH itens={EXEMPLO.talhoes} maximo={70} tom="accent" />
          </div>
          <div className="sup col-span-6 gap-2 p-4" style={{ ["--i" as string]: 4 }}>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">
              Chuva nas últimas duas semanas
            </p>
            <HeatStrip valores={EXEMPLO.chuva} rotulo="Chuva por dia" altura={22} />
          </div>
        </div>
      </aside>
    </div>
  );
}
