// Financeiro — Fluxo de caixa e contas (port da tela Financeiro.dc.html)
// Abas: visão geral, extrato/classificação, contas a pagar (matriz + CAPAL),
// contas a receber, orçamentos, financiamentos, notas fiscais e importações.
// As abas ficam em @/components/financeiro/ (estado e derivações em useFinanceiro).

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LayoutGroup, motion } from "motion/react";
import { Plus, Upload } from "lucide-react";
import { FinanceiroCapal } from "@/components/capal/FinanceiroCapal";
import { Button } from "@/components/ui/button";
import { ABAS, ANO_REF, TITULOS } from "@/components/financeiro/comum";
import { CAMPO, ROTULO } from "@/components/financeiro/estilos";
import { useFinanceiro } from "@/components/financeiro/useFinanceiro";
import { AbaVisaoGeral } from "@/components/financeiro/AbaVisaoGeral";
import { AbaExtrato } from "@/components/financeiro/AbaExtrato";
import { AbaPagar } from "@/components/financeiro/AbaPagar";
import { AbaReceber } from "@/components/financeiro/AbaReceber";
import { AbaOrcamentos } from "@/components/financeiro/AbaOrcamentos";
import { AbaFinanciamentos } from "@/components/financeiro/AbaFinanciamentos";
import { AbaNotas } from "@/components/financeiro/AbaNotas";
import { AbaImportacoes } from "@/components/financeiro/AbaImportacoes";
import { NovoLancamento } from "@/components/financeiro/NovoLancamento";
import { MOLA, Selo } from "@/visual";
import { FiltroPeriodo } from "@/components/shared/FiltroPeriodo";
import { estadoInicial } from "@/components/shared/periodo";

export const Route = createFileRoute("/financeiro")({
  validateSearch: (search: Record<string, unknown>): { aba: string } => ({
    aba: typeof search["aba"] === "string" ? search["aba"] : "geral",
  }),
  component: FinanceiroFluxo,
});

function FinanceiroFluxo() {
  const navigate = useNavigate();
  const fin = useFinanceiro(navigate, Route.useSearch());
  if (fin.estado === "tela") return fin.tela;
  const { aba, filtros, irPara, semCategoria, setNovoAberto } = fin;
  // os dados vêm por ano (fluxo/dados?ano=): o filtro anda só entre os meses desse ano
  const anoDados = fin.D?.ano ?? ANO_REF;
  // a conta só filtra a lista do Extrato (R39); nas outras abas não teria efeito
  const filtrosVisiveis = filtros.filter((f) => f.k !== "conta" || aba === "extrato");

  return (
    <div className="tela-cheia min-h-full bg-ground pb-12 text-ink">
      {/* cabeçalho da tela */}
      <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-b border-[var(--sup-linha)] bg-surface/80 px-[clamp(14px,3vw,28px)] pt-4">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-4">
            Financeiro · {(ABAS.find((t) => t[0] === aba) ?? ABAS[0]!)[1]}
          </p>
          <h1 className="font-display text-[22px] font-bold leading-tight tracking-tight text-ink">
            {TITULOS[aba] ?? TITULOS["geral"]}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setNovoAberto(true)}>
            <Plus aria-hidden /> Lançamento
          </Button>
          <Button onClick={() => irPara("import")}>
            <Upload aria-hidden /> Importar arquivo
          </Button>
        </div>

        {/* abas: o cursor verde desliza até a aba ativa. No celular os botões ficam só na barra de baixo; o selo fica. */}
        <LayoutGroup id="financeiro-abas">
          <nav
            aria-label="Abas do Financeiro"
            className="-mx-1 flex w-full items-end gap-0.5 overflow-x-auto pt-1"
          >
            {ABAS.map(([id, label]) => {
              const ativa = aba === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => irPara(id)}
                  aria-current={ativa ? "page" : undefined}
                  className={`relative shrink-0 whitespace-nowrap px-3 pb-2.5 pt-2 texto-pequeno font-semibold transition-colors max-lg:hidden ${
                    ativa ? "text-ink" : "text-ink-3 hover:text-ink"
                  }`}
                >
                  {label}
                  {ativa ? (
                    <motion.span
                      layoutId="financeiro-aba-cursor"
                      className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-accent"
                      transition={MOLA}
                      aria-hidden
                    />
                  ) : null}
                </button>
              );
            })}
            <span className="ml-auto shrink-0 self-center pb-1.5 pl-3 max-lg:ml-0 max-lg:pb-3 max-lg:pl-1">
              {semCategoria ? (
                <Selo tom="warn" title="Lançamentos do extrato sem categoria">
                  Sem categoria: <b className="font-display tabular">{semCategoria}</b>
                </Selo>
              ) : (
                <Selo tom="ok">Extrato todo classificado</Selo>
              )}
            </span>
          </nav>
        </LayoutGroup>
      </header>

      <div className="flex flex-col gap-5 px-[clamp(14px,3vw,28px)] pt-5">
        {/* filtros */}
        {aba !== "capal" && (
          <div className="sup px-4 py-3.5">
            <div className="flex flex-wrap items-end gap-3.5">
              {filtrosVisiveis.map((f) =>
                f.k === "mes" ? (
                  <div key={f.k} className="flex min-w-0 max-w-full flex-col gap-1.5">
                    <span className={ROTULO}>Período</span>
                    <FiltroPeriodo
                      modos={["mes"]}
                      rotulo="Mês"
                      valor={{
                        ...estadoInicial("mes"),
                        mes: { ano: anoDados, mes: Number(f.value) },
                      }}
                      aoMudar={(novo) => f.onChange(String(novo.mes.mes))}
                      limitesMes={{
                        min: { ano: anoDados, mes: 1 },
                        max: { ano: anoDados, mes: 12 },
                      }}
                    />
                  </div>
                ) : (
                  <label key={f.k} className="flex min-w-[170px] flex-1 flex-col gap-1.5">
                    <span className={ROTULO}>{f.label}</span>
                    <select
                      value={f.value}
                      onChange={(e) => f.onChange(e.target.value)}
                      className={`${CAMPO} cursor-pointer`}
                    >
                      {f.opcoes.map((o) => (
                        <option key={o.v} value={o.v}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ),
              )}
            </div>
          </div>
        )}

        {/* ============ VISÃO GERAL ============ */}
        {aba === "geral" && <AbaVisaoGeral fin={fin} />}

        {/* ============ EXTRATO ============ */}
        {aba === "extrato" && <AbaExtrato fin={fin} />}

        {/* ============ CONTAS A PAGAR ============ */}
        {aba === "pagar" && <AbaPagar fin={fin} />}

        {/* ============ CONTAS A RECEBER ============ */}
        {aba === "receber" && <AbaReceber fin={fin} />}

        {/* ============ CAPAL ============ */}
        {aba === "capal" && <FinanceiroCapal />}

        {/* ============ ORÇAMENTOS ============ */}
        {aba === "orcamento" && <AbaOrcamentos fin={fin} />}

        {/* ============ FINANCIAMENTOS ============ */}
        {aba === "financ" && <AbaFinanciamentos fin={fin} />}

        {/* ============ NOTAS FISCAIS ============ */}
        {aba === "notas" && <AbaNotas fin={fin} />}

        {/* ============ IMPORTAÇÕES ============ */}
        {aba === "import" && <AbaImportacoes fin={fin} />}
      </div>

      {/* ============ PAINEL NOVO LANÇAMENTO ============ */}
      <NovoLancamento fin={fin} />
    </div>
  );
}
