// Ajustes do sistema. Primeira seção: Contas CAPAL (acesso à Área do Cooperado
// por matrícula, usado pelo coletor diário). Nenhuma tela mostra a senha.

import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import useSWR from "swr";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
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
import { LinhaTabela, Selo } from "@/components/capal/ui";
import { TOM_SITUACAO } from "@/components/capal/estilo";
import { BotaoAcao, BotaoSalvar, Esqueleto } from "@/visual";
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

function SeloSenha({ c }: { c: ContaCapal }) {
  if (!c.tem_senha) return <Selo tom="warn">Sem senha</Selo>;
  if (c.senha_chave_antiga) return <Selo tom="error">Digite de novo</Selo>;
  return <Selo tom="ok">Cadastrada</Selo>;
}

/** O coletor ainda não respondeu ao último pedido de teste. */
const aguardandoTeste = (c: ContaCapal) =>
  !!c.teste_solicitado_em && (!c.ultimo_teste_em || c.ultimo_teste_em < c.teste_solicitado_em);

function UltimoTeste({ c }: { c: ContaCapal }) {
  if (aguardandoTeste(c)) return <Selo tom="info">Aguardando o coletor…</Selo>;
  if (!c.ultimo_teste_em) return <span className="texto-mini text-ink-4">—</span>;
  return (
    <span className="flex items-center gap-1.5 texto-mini" title={c.ultimo_teste_erro ?? undefined}>
      {c.ultimo_teste_ok ? (
        <CheckCircle2 className="h-3.5 w-3.5 text-ok" aria-label="Acesso ok" />
      ) : (
        <XCircle className="h-3.5 w-3.5 text-error" aria-label="Acesso recusado" />
      )}
      <span className="font-display tabular-nums text-ink-3">{dataHora(c.ultimo_teste_em)}</span>
      {!c.ultimo_teste_ok && c.ultimo_teste_erro && (
        <span className="max-w-[180px] truncate text-error-strong">{c.ultimo_teste_erro}</span>
      )}
    </span>
  );
}

/**
 * "Testar" em três estados: pedir (Testar), pedido em envio (girando, depois o check) e
 * aguardando o coletor, enquanto o teste pedido não volta. Clicar de novo pede outro teste.
 */
function BotaoTestar({ c, aoTestar }: { c: ContaCapal; aoTestar: () => Promise<boolean> }) {
  const pedir = async () => {
    if (!(await aoTestar())) throw new Error("teste não pedido");
  };
  return (
    <BotaoSalvar
      variante="secondary"
      tamanho="sm"
      disabled={!c.tem_senha}
      aoSalvar={pedir}
      className="min-w-[96px] whitespace-nowrap [&_svg]:shrink-0"
    >
      {aguardandoTeste(c) ? (
        <>
          <span aria-hidden className="btn-giro" /> Aguardando o coletor
        </>
      ) : (
        <>
          <Wifi className="h-3.5 w-3.5" aria-hidden /> Testar
        </>
      )}
    </BotaoSalvar>
  );
}

function AjustesPage() {
  const { data, isLoading, error, mutate } = useSWR<RespostaContas>("/capal/contas", apiFetch, {
    refreshInterval: (d) => (d?.contas.some((c) => c.teste_solicitado_em) ? 15000 : 0),
  });
  const [formAberto, setFormAberto] = useState(false);
  const [editando, setEditando] = useState<ContaCapal | null>(null);
  const [removendo, setRemovendo] = useState<ContaCapal | null>(null);

  /** Mesmos avisos de antes; devolve se deu certo (o botão Testar mostra o estado). */
  const acao = async (fn: () => Promise<unknown>, sucesso: string) => {
    try {
      await fn();
      toast.success(sucesso);
      mutate();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível concluir");
      return false;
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
    <div className="flex h-full flex-col space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <span className="inline-grid h-10 w-10 place-items-center rounded-2xl bg-accent-soft text-accent-ink">
          <Settings className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <h2 className="font-display texto-subtitulo font-bold tracking-tight text-ink">
            Ajustes
          </h2>
          <p className="texto-mini font-medium text-ink-3">Integrações e acessos do sistema</p>
        </div>
      </div>

      <section className="sup sup--estatico overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sup-linha)] p-4">
          <div className="min-w-0 flex-1">
            <h3 className="font-display texto-grande font-semibold text-ink">Contas CAPAL</h3>
            <p className="mt-0.5 max-w-3xl texto-mini text-ink-3">
              Uma linha por matrícula. O coletor entra na Área do Cooperado uma vez por dia e traz
              extrato, títulos, saldos, grãos, vendas futuras, romaneios e compras.
            </p>
          </div>
          <BotaoAcao
            variante="primary"
            onClick={() => {
              setEditando(null);
              setFormAberto(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden /> Nova matrícula
          </BotaoAcao>
        </div>

        <div className="flex items-start gap-2 border-b border-[var(--sup-linha)] bg-[rgba(28,25,23,.018)] px-4 py-3 texto-mini text-ink-3">
          <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden />A senha é cifrada no
          seu navegador com a chave do computador do coletor e só abre lá. O sistema guarda apenas o
          texto cifrado; nenhuma tela nem rota devolve a senha.
        </div>

        {data && !data.chave_configurada && (
          <div
            role="status"
            className="m-4 flex items-center gap-2 rounded-xl border border-warn/25 bg-warn-soft p-3 texto-mini font-medium text-warn"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
            Chave do coletor ainda não configurada no servidor. Dá para cadastrar a matrícula depois
            que ela for instalada.
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="m-4 flex items-center gap-2 rounded-xl border border-error/25 bg-error-soft p-3 texto-mini font-medium text-error-strong"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
            {error instanceof Error ? error.message : "Não foi possível carregar as contas."}
          </div>
        )}

        <div className="rolagem-x overflow-auto">
          {isLoading ? (
            <div role="status" aria-label="Carregando" className="space-y-3 p-4">
              <Esqueleto altura={40} />
              <Esqueleto altura={40} />
            </div>
          ) : !contas.length ? (
            <div className="vazio">
              <p className="texto-pequeno text-ink-3">
                Nenhuma matrícula cadastrada. Use &quot;Nova matrícula&quot;.
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[980px] text-left texto-pequeno">
              <thead className="bg-surface-sunk texto-micro font-bold uppercase tracking-[0.08em] text-ink-3">
                <tr>
                  <th className="px-3 py-3">Matrícula</th>
                  <th className="px-3 py-3">Titular</th>
                  <th className="px-3 py-3">Usuário</th>
                  <th className="px-3 py-3 text-center">Senha</th>
                  <th className="px-3 py-3 text-center">Coleta</th>
                  <th className="px-3 py-3">Último teste</th>
                  <th className="px-3 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {contas.map((c, i) => {
                  const situacao = situacaoDaMatricula(c);
                  const sit = ROTULO_SITUACAO[situacao];
                  return (
                    <LinhaTabela key={c.matricula} indice={i}>
                      <td className="px-3 py-3 font-display font-semibold text-ink">
                        {c.matricula}
                      </td>
                      <td className="px-3 py-3 text-ink">{c.titular ?? "—"}</td>
                      <td className="px-3 py-3 text-ink-3">{c.usuario ?? c.matricula}</td>
                      <td className="px-3 py-3 text-center">
                        <SeloSenha c={c} />
                      </td>
                      <td className="px-3 py-3 text-center">
                        <Selo tom={TOM_SITUACAO[situacao]}>{sit.rotulo}</Selo>
                      </td>
                      <td className="px-3 py-3">
                        <UltimoTeste c={c} />
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-1 whitespace-nowrap [&_svg]:shrink-0">
                          <BotaoAcao
                            variante="ghost"
                            tamanho="sm"
                            onClick={() => {
                              setEditando(c);
                              setFormAberto(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden /> Editar
                          </BotaoAcao>
                          <BotaoTestar c={c} aoTestar={() => testar(c)} />
                          <BotaoAcao variante="ghost" tamanho="sm" onClick={() => alternar(c)}>
                            {c.ativa ? (
                              <Pause className="h-3.5 w-3.5" aria-hidden />
                            ) : (
                              <Play className="h-3.5 w-3.5" aria-hidden />
                            )}
                            {c.ativa ? "Pausar" : "Ligar"}
                          </BotaoAcao>
                          <BotaoAcao
                            variante="ghost"
                            tamanho="sm"
                            onClick={() => setRemovendo(c)}
                            className="text-error-strong hover:bg-error-soft"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remover
                          </BotaoAcao>
                        </div>
                      </td>
                    </LinhaTabela>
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
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmarRemocao}
              className="bg-error text-white hover:brightness-95"
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
