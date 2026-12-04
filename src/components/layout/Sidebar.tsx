import { Link, useLocation } from "@tanstack/react-router";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import {
  BarChart3,
  Calculator,
  ChevronDown,
  FileText,
  Map,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Sprout,
  Tractor,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { EXPO, MOLA, MOLA_SUAVE, SAIDA } from "@/visual/movimento";

const ABAS_FINANCEIRO = [
  { name: "Visão geral", aba: "geral" },
  { name: "Extrato e classificação", aba: "extrato" },
  { name: "Contas a pagar", aba: "pagar" },
  { name: "Contas a receber", aba: "receber" },
  { name: "CAPAL", aba: "capal" },
  { name: "Orçamentos", aba: "orcamento" },
  { name: "Financiamentos", aba: "financ" },
  { name: "Notas fiscais", aba: "notas" },
  { name: "Importações", aba: "import" },
];

const ABAS_PRODUCAO = [
  { name: "Visão geral", aba: "geral" },
  { name: "Planejamento", aba: "planejamento" },
  { name: "Orçamento e preparo", aba: "orcamento" },
  { name: "Coleta", aba: "coleta" },
  { name: "Frete", aba: "frete" },
  { name: "Grãos CAPAL", aba: "capal" },
  { name: "Cronograma financeiro", aba: "cronograma" },
  { name: "Importações", aba: "import" },
];

const NAV_ITEMS = [
  { name: "Dashboard", href: "/dashboard", icon: BarChart3 },
  { name: "Financeiro", href: "/financeiro", icon: Calculator },
  { name: "Produção", href: "/producao", icon: Sprout },
  { name: "Patrimônio", href: "/patrimonio", icon: Map },
  { name: "Estoque", href: "/estoque", icon: Package },
  { name: "NF-e Recebidas", href: "/nfe", icon: FileText },
  { name: "Usuários", href: "/usuarios", icon: ShieldCheck },
  { name: "Ajustes", href: "/ajustes", icon: Settings },
] as const;

type Sub = { name: string; to: "/financeiro" | "/producao" | "/funcionarios"; aba?: string };

const SUBS: Partial<Record<string, Sub[]>> = {
  "/financeiro": [
    ...ABAS_FINANCEIRO.map((s) => ({ name: s.name, to: "/financeiro" as const, aba: s.aba })),
    { name: "Funcionários", to: "/funcionarios" },
  ],
  "/producao": ABAS_PRODUCAO.map((s) => ({ name: s.name, to: "/producao" as const, aba: s.aba })),
};

/**
 * Menu lateral (onda 1 do redesign): trilho escuro que recolhe para os ícones, item ativo com
 * um cursor que desliza (mola) e subabas que abrem só na seção ativa (ou pela seta).
 * Com "reduzir movimento" o MotionConfig do app corta as transformações.
 */
export function Sidebar({
  aoNavegar,
  recolhido = false,
  aoAlternar,
}: {
  aoNavegar?: (() => void) | undefined;
  recolhido?: boolean | undefined;
  aoAlternar?: (() => void) | undefined;
} = {}) {
  const location = useLocation();
  const pathname = location.pathname;
  const abaAtual = (location.search as { aba?: string }).aba ?? "geral";
  const [abertas, setAbertas] = useState<Record<string, boolean>>({});

  const secaoAtiva = (href: string) =>
    pathname === href ||
    pathname.startsWith(`${href}/`) ||
    (href === "/financeiro" && pathname === "/funcionarios");

  return (
    <aside
      className="flex h-full w-full flex-col bg-sidebar text-sidebar-foreground"
      aria-label="Menu principal"
    >
      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b border-sidebar-border",
          recolhido ? "justify-center px-2" : "gap-3 px-5",
        )}
      >
        <span className="inline-grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[color-mix(in_oklab,var(--accent)_22%,transparent)] text-[var(--ink-on-nav)]">
          <Tractor className="h-5 w-5" aria-hidden />
        </span>
        {!recolhido && (
          <span className="font-display text-[15px] font-bold uppercase tracking-[0.08em] text-sidebar-foreground">
            Agro ERP
          </span>
        )}
      </div>

      <LayoutGroup id="menu-lateral">
        <nav className={cn("flex-1 overflow-y-auto py-4", recolhido ? "px-2" : "px-3")}>
          <ul className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const ativo = secaoAtiva(item.href);
              const Icon = item.icon;
              const subs = SUBS[item.href];
              const aberta = !recolhido && !!subs && (abertas[item.href] ?? ativo);
              const sub = subs?.find((s) =>
                s.aba ? pathname.startsWith(s.to) && abaAtual === s.aba : pathname === s.to,
              );
              return (
                <li key={item.name}>
                  <div className="relative flex items-center">
                    {ativo && (
                      <motion.span
                        layoutId="menu-cursor"
                        className="absolute inset-0 rounded-xl bg-sidebar-accent shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]"
                        transition={MOLA}
                        aria-hidden
                      />
                    )}
                    {ativo && (
                      <motion.span
                        layoutId="menu-marca"
                        className="absolute bottom-2 left-0 top-2 w-[3px] rounded-full bg-[var(--ink-on-nav)]"
                        transition={MOLA}
                        aria-hidden
                      />
                    )}
                    <Link
                      onClick={aoNavegar}
                      to={item.href}
                      title={recolhido ? item.name : undefined}
                      aria-current={ativo ? "page" : undefined}
                      className={cn(
                        "relative z-[1] flex min-h-10 flex-1 items-center rounded-xl text-sm font-semibold transition-colors",
                        recolhido ? "justify-center px-0" : "gap-3 px-3",
                        ativo
                          ? "text-white"
                          : "text-[var(--ink-nav)] hover:bg-white/[0.04] hover:text-white",
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-[18px] w-[18px] shrink-0",
                          ativo && "text-[var(--ink-on-nav)]",
                        )}
                        aria-hidden
                      />
                      {!recolhido && <span className="truncate">{item.name}</span>}
                    </Link>
                    {subs && !recolhido && (
                      <button
                        type="button"
                        onClick={() => setAbertas((a) => ({ ...a, [item.href]: !aberta }))}
                        aria-expanded={aberta}
                        aria-label={`${aberta ? "Recolher" : "Abrir"} as abas de ${item.name}`}
                        className="relative z-[1] mr-1 inline-grid h-7 w-7 place-items-center rounded-lg text-[var(--ink-nav)] hover:bg-white/[0.06] hover:text-white"
                      >
                        <motion.span animate={{ rotate: aberta ? 0 : -90 }} transition={MOLA}>
                          <ChevronDown className="h-4 w-4" aria-hidden />
                        </motion.span>
                      </button>
                    )}
                  </div>

                  <AnimatePresence initial={false}>
                    {aberta && subs && (
                      <motion.ul
                        key="subs"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{
                          height: "auto",
                          opacity: 1,
                          transition: { ...MOLA_SUAVE, opacity: EXPO },
                        }}
                        exit={{ height: 0, opacity: 0, transition: SAIDA }}
                        className="relative ml-[22px] overflow-hidden border-l border-white/10 pl-2"
                      >
                        {subs.map((s) => {
                          const subAtivo = s === sub;
                          return (
                            <li key={s.name} className="relative my-0.5">
                              {subAtivo && (
                                <motion.span
                                  layoutId={`sub-cursor-${item.href}`}
                                  className="absolute inset-0 rounded-lg bg-white/[0.07]"
                                  transition={MOLA}
                                  aria-hidden
                                />
                              )}
                              <Link
                                onClick={aoNavegar}
                                to={s.to}
                                {...(s.aba ? { search: { aba: s.aba } } : {})}
                                aria-current={subAtivo ? "page" : undefined}
                                className={cn(
                                  "relative z-[1] block rounded-lg px-3 py-1.5 text-[13px] transition-colors",
                                  subAtivo
                                    ? "font-semibold text-white"
                                    : "text-[var(--ink-nav)] hover:text-white",
                                )}
                              >
                                {s.name}
                              </Link>
                            </li>
                          );
                        })}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </li>
              );
            })}
          </ul>
        </nav>
      </LayoutGroup>

      <div
        className={cn(
          "flex shrink-0 items-center border-t border-sidebar-border",
          recolhido ? "flex-col gap-2 px-2 py-3" : "gap-3 px-4 py-3",
        )}
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sidebar-primary text-xs font-bold uppercase text-sidebar-primary-foreground">
          ZA
        </div>
        {!recolhido && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-sidebar-foreground">Zambianco</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-nav)]">
              Administrador
            </p>
          </div>
        )}
        {aoAlternar && (
          <button
            type="button"
            onClick={aoAlternar}
            aria-label={recolhido ? "Abrir o menu" : "Recolher o menu"}
            title={recolhido ? "Abrir o menu" : "Recolher o menu"}
            className="inline-grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--ink-nav)] hover:bg-white/[0.06] hover:text-white"
          >
            {recolhido ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden />
            )}
          </button>
        )}
      </div>
    </aside>
  );
}
