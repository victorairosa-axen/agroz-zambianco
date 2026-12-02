// Ajustes do sistema. Primeira seção: Contas CAPAL (acesso à Área do Cooperado
// por matrícula, usado pelo coletor diário). Nenhuma tela mostra a senha.

import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import useSWR from "swr";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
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
import { ContaCapalDialog } from "@/components/capal/ContaCapalDialog";
import { dataHora, type ContaCapal, type RespostaContas } from "@/components/capal/tipos";
import { ROTULO_SITUACAO, situacaoDaMatricula } from "@/lib/capal/situacao";
import {
  AlertCircle,
  CheckCircle2,
  Pause,
  Pencil,
  Play,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  Wifi,
  XCircle,
} from "lucide-react";

export const Route = createFileRoute("/ajustes")({
  component: AjustesPage,
});

function Selo({ classe, children }: { classe: string; children: React.ReactNode }) {
  return (
    <span
      className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${classe}`}
    >
      {children}
    </span>
  );
}

function SeloSenha({ c }: { c: ContaCapal }) {
  if (!c.tem_senha) return <Selo classe="text-agro-amber bg-agro-amber/10">Sem senha</Selo>;
  if (c.senha_chave_antiga)
    return <Selo classe="text-destructive bg-destructive/10">Digite de novo</Selo>;
  return <Selo classe="text-agro-green bg-agro-green/10">Cadastrada</Selo>;
}

function UltimoTeste({ c }: { c: ContaCapal }) {
  if (c.teste_solicitado_em && (!c.ultimo_teste_em || c.ultimo_teste_em < c.teste_solicitado_em))
    return <span className="text-xs text-agro-blue">Aguardando o coletor…</span>;
  if (!c.ultimo_teste_em) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span className="flex items-center gap-1.5 text-xs" title={c.ultimo_teste_erro ?? undefined}>
      {c.ultimo_teste_ok ? (
        <CheckCircle2 className="w-3.5 h-3.5 text-agro-green" />
      ) : (
        <XCircle className="w-3.5 h-3.5 text-destructive" />
      )}
      <span className="text-muted-foreground font-mono">{dataHora(c.ultimo_teste_em)}</span>
      {!c.ultimo_teste_ok && c.ultimo_teste_erro && (
        <span className="text-destructive truncate max-w-[180px]">{c.ultimo_teste_erro}</span>
      )}
    </span>
  );
}

function AjustesPage() {
  const { data, isLoading, error, mutate } = useSWR<RespostaContas>("/capal/contas", apiFetch, {
    refreshInterval: (d) => (d?.contas.some((c) => c.teste_solicitado_em) ? 15000 : 0),
  });
  const [formAberto, setFormAberto] = useState(false);
  const [editando, setEditando] = useState<ContaCapal | null>(null);
  const [removendo, setRemovendo] = useState<ContaCapal | null>(null);

  const acao = async (fn: () => Promise<unknown>, sucesso: string) => {
    try {
      await fn();
      toast.success(sucesso);
      mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível concluir");
    }
  };

  const alternar = (c: ContaCapal) =>
    acao(
      () =>
        apiFetch(`/capal/contas/${c.matricula}`, {
          method: "PATCH",
          body: JSON.stringify({ ativa: !c.ativa }),
        }),
      c.ativa ? `Matrícula ${c.matricula} pausada` : `Matrícula ${c.matricula} ligada`,
    );
  const testar = (c: ContaCapal) =>
    acao(
      () => apiFetch(`/capal/contas/${c.matricula}/testar`, { method: "POST" }),
      "Teste pedido: o coletor tenta entrar na próxima passada",
    );
  const confirmarRemocao = () => {
    const c = removendo;
    setRemovendo(null);
    if (c)
      acao(
        () => apiFetch(`/capal/contas/${c.matricula}`, { method: "DELETE" }),
        `Acesso da matrícula ${c.matricula} removido`,
      );
  };

  const contas = data?.contas ?? [];

  return (
    <div className="space-y-6 pb-12 flex flex-col h-full">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-sidebar-primary/10 flex items-center justify-center">
          <Settings className="w-5 h-5 text-sidebar-primary" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-foreground tracking-wide uppercase">Ajustes</h2>
          <p className="text-xs text-muted-foreground font-medium">
            Integrações e acessos do sistema
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wide">Contas CAPAL</h3>
            <p className="text-xs text-muted-foreground">
              Uma linha por matrícula. O coletor entra na Área do Cooperado uma vez por dia e traz
              extrato, títulos, saldos, grãos, vendas futuras, romaneios e compras.
            </p>
          </div>
          <Button
            onClick={() => {
              setEditando(null);
              setFormAberto(true);
            }}
            className="gap-2 font-bold uppercase tracking-wide bg-sidebar-primary text-sidebar-primary-foreground"
          >
            <Plus className="w-4 h-4" /> Nova matrícula
          </Button>
        </div>

        <div className="flex items-start gap-2 px-4 py-3 text-xs text-muted-foreground border-b border-border">
          <ShieldCheck className="w-4 h-4 shrink-0 text-agro-green" />A senha é cifrada no seu
          navegador com a chave do computador do coletor e só abre lá. O sistema guarda apenas o
          texto cifrado; nenhuma tela nem rota devolve a senha.
        </div>

        {data && !data.chave_configurada && (
          <div className="flex items-center gap-2 m-4 p-3 rounded-lg bg-agro-amber/10 border border-agro-amber/20 text-agro-amber text-xs font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            Chave do coletor ainda não configurada no servidor. Dá para cadastrar a matrícula depois
            que ela for instalada.
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 m-4 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error instanceof Error ? error.message : "Não foi possível carregar as contas."}
          </div>
        )}

        <div className="rolagem-x overflow-auto">
          {isLoading ? (
            <div className="p-4 space-y-3">
              <Skeleton className="w-full h-10" />
              <Skeleton className="w-full h-10" />
            </div>
          ) : !contas.length ? (
            <div className="p-10 text-center text-muted-foreground text-sm">
              Nenhuma matrícula cadastrada. Use &quot;Nova matrícula&quot;.
            </div>
          ) : (
            <table className="w-full min-w-[900px] text-sm text-left">
              <thead className="text-xs uppercase tracking-wide text-muted-foreground bg-muted">
                <tr>
                  <th className="py-3 px-4 font-semibold">Matrícula</th>
                  <th className="py-3 px-4 font-semibold">Titular</th>
                  <th className="py-3 px-4 font-semibold">Usuário</th>
                  <th className="py-3 px-4 font-semibold text-center">Senha</th>
                  <th className="py-3 px-4 font-semibold text-center">Coleta</th>
                  <th className="py-3 px-4 font-semibold">Último teste</th>
                  <th className="py-3 px-4 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {contas.map((c) => {
                  const sit = ROTULO_SITUACAO[situacaoDaMatricula(c)];
                  return (
                    <tr key={c.matricula} className="border-b border-border hover:bg-muted/30">
                      <td className="py-3 px-4 font-mono font-semibold">{c.matricula}</td>
                      <td className="py-3 px-4">{c.titular ?? "—"}</td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {c.usuario ?? c.matricula}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <SeloSenha c={c} />
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Selo classe={sit.classe}>{sit.rotulo}</Selo>
                      </td>
                      <td className="py-3 px-4">
                        <UltimoTeste c={c} />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditando(c);
                              setFormAberto(true);
                            }}
                            className="h-8 gap-1.5 text-xs font-bold uppercase"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Editar
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={!c.tem_senha}
                            onClick={() => testar(c)}
                            className="h-8 gap-1.5 text-xs font-bold uppercase"
                          >
                            <Wifi className="w-3.5 h-3.5" /> Testar
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => alternar(c)}
                            className="h-8 gap-1.5 text-xs font-bold uppercase"
                          >
                            {c.ativa ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                            {c.ativa ? "Pausar" : "Ligar"}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setRemovendo(c)}
                            className="h-8 gap-1.5 text-xs font-bold uppercase text-destructive hover:text-destructive"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remover
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <ContaCapalDialog
        aberto={formAberto}
        aoFechar={() => setFormAberto(false)}
        conta={editando}
        aoSalvar={() => {
          toast.success(editando ? "Conta atualizada" : "Matrícula cadastrada");
          mutate();
        }}
      />

      <AlertDialog open={!!removendo} onOpenChange={(open) => !open && setRemovendo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remover o acesso da matrícula {removendo?.matricula}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              O coletor deixa de entrar nessa matrícula e a senha cifrada é apagada. Extrato,
              títulos e histórico de coletas já gravados continuam. Para só suspender, use
              &quot;Pausar&quot;.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="uppercase font-bold text-xs">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmarRemocao}
              className="uppercase font-bold text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
