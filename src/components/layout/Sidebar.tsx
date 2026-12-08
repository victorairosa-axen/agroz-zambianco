import { Link, useLocation } from "@tanstack/react-router";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { ChevronDown, PanelLeftClose, PanelLeftOpen, Tractor } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { EXPO, MOLA, MOLA_SUAVE, SAIDA } from "@/visual/movimento";
import { GRUPOS } from "./menu";

/** Iniciais para o selo da conta (duas letras do e-mail). */
function iniciais(email: string | null) {
  const nome = (email ?? "").split("@")[0] ?? "";
  const partes = nome.split(/[._-]+/).filter(Boolean);
  const duas = partes.length >= 2 ? `${partes[0]![0]}${partes[1]![0]}` : nome.slice(0, 2) || "?";
  return duas.toUpperCase();
}

/**
 * Menu lateral: trilho escuro que recolhe para os ícones, grupos com título, item ativo com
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
  const abaNaUrl = (location.search as { aba?: unknown }).aba;
  const [abertas, setAbertas] = useState<Record<string, boolean>>({});
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setEmail(data.session?.user.email ?? null))
      .catch(() => setEmail(null));
  }, []);

  const secaoAtiva = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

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
        <nav className={cn("flex-1 overflow-y-auto py-3", recolhido ? "px-2" : "px-3")}>
          {GRUPOS.map((grupo, g) => (
            <div key={grupo.titulo ?? "inicio"} className={g > 0 ? "mt-3" : undefined}>
              {grupo.titulo &&
                (recolhido ? (
                  <div className="mx-2 mb-2 border-t border-white/10" aria-hidden />
                ) : (
                  <p
                    id={`menu-grupo-${g}`}
                    className="mb-1 px-3 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--ink-nav)] opacity-70"
                  >
                    {grupo.titulo}
                  </p>
                ))}
              <ul
                className="space-y-0.5"
                {...(grupo.titulo && !recolhido
                  ? { "aria-labelledby": `menu-grupo-${g}` }
                  : grupo.titulo
                    ? { "aria-label": grupo.titulo }
                    : {})}
              >
                {grupo.itens.map((item) => {
                  const ativo = secaoAtiva(item.href);
                  const Icon = item.icon;
                  const subs = item.subs;
                  const aberta = !recolhido && !!subs && (abertas[item.href] ?? ativo);
                  // Aba ativa: a da URL, se for uma das subabas; senão, a primeira (padrão da tela).
                  const abaAtiva =
                    pathname === item.href && subs
                      ? (subs.find((s) => s.aba === abaNaUrl) ?? subs[0])
                      : undefined;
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
                              const subAtivo = s === abaAtiva;
                              return (
                                <li key={s.aba} className="relative my-0.5">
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
                                    to={item.href}
                                    search={{ aba: s.aba }}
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
            </div>
          ))}
        </nav>
      </LayoutGroup>

      <div
        className={cn(
          "flex shrink-0 items-center border-t border-sidebar-border",
          recolhido ? "flex-col gap-2 px-2 py-3" : "gap-3 px-4 py-3",
        )}
      >
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sidebar-primary text-xs font-bold uppercase text-sidebar-primary-foreground"
          title={email ?? undefined}
          aria-hidden
        >
          {iniciais(email)}
        </div>
        {!recolhido && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-sidebar-foreground">Zambianco Agro</p>
            <p className="truncate text-[11px] text-[var(--ink-nav)]">
              {email ?? "Conta conectada"}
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
