// Peças comuns das telas CAPAL, na base visual do redesign (onda 6): superfícies,
// selos por tom, números em Space Grotesk tabular e tabelas densas.

import type { ReactNode } from "react";
import { motion } from "motion/react";
import { AlertCircle, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { ROTULO_SITUACAO, situacaoDaMatricula, type StatusMatricula } from "@/lib/capal/situacao";
import { BarraSelecao, EXPO, Esqueleto, Selo as SeloBase, type Tom } from "@/visual";
import { LINHAS_ANIMADAS, TOM_SITUACAO } from "./estilo";

export function Selo({
  tom,
  children,
  titulo,
}: {
  tom: Tom;
  children: ReactNode;
  titulo?: string | undefined;
}) {
  return (
    <SeloBase tom={tom} title={titulo}>
      {children}
    </SeloBase>
  );
}

export function SeloSituacao({
  s,
  agora,
}: {
  s: StatusMatricula & { ultima_erro?: string | null };
  agora?: Date;
}) {
  const sit = situacaoDaMatricula(s, agora);
  const r = ROTULO_SITUACAO[sit];
  return (
    <Selo
      tom={TOM_SITUACAO[sit]}
      titulo={sit === "falha" || sit === "parcial" ? (s.ultima_erro ?? undefined) : undefined}
    >
      {r.rotulo}
    </Selo>
  );
}

export function Cartao({
  titulo,
  sub,
  children,
  acoes,
}: {
  titulo: string;
  sub?: ReactNode;
  children: ReactNode;
  acoes?: ReactNode;
}) {
  return (
    <section className="sup sup--estatico overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sup-linha)] px-4 py-3">
        <div>
          <h2 className="font-display texto-grande font-semibold leading-tight text-ink">
            {titulo}
          </h2>
          {sub && <p className="mt-0.5 texto-pequeno text-ink-3">{sub}</p>}
        </div>
        {acoes}
      </div>
      {children}
    </section>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return (
    <div className="vazio">
      <span className="vazio__icone" aria-hidden>
        <Inbox size={20} />
      </span>
      <p className="max-w-md texto-pequeno text-ink-3">{children}</p>
    </div>
  );
}

/** Tabela carregando: contorno das linhas com brilho. */
export function Carregando({ linhas = 5 }: { linhas?: number | undefined }) {
  return (
    <div role="status" aria-label="Carregando" className="flex flex-col gap-3 p-4">
      <span className="sr-only">Carregando…</span>
      <Esqueleto altura={12} largura="28%" />
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="grid grid-cols-[2fr_1fr_1fr_1fr] items-center gap-4">
          <Esqueleto altura={12} largura={`${72 - (i % 3) * 12}%`} />
          <Esqueleto altura={10} />
          <Esqueleto altura={10} />
          <Esqueleto altura={10} largura="60%" raio={999} />
        </div>
      ))}
    </div>
  );
}

export function Erro({ erro }: { erro: unknown }) {
  if (!erro) return null;
  return (
    <div
      role="alert"
      className="m-4 flex items-center gap-2 rounded-xl border border-error/25 bg-error-soft p-3 texto-mini font-medium text-error-strong"
    >
      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
      {erro instanceof Error ? erro.message : "Não foi possível carregar."}
    </div>
  );
}

export const cabeca = "bg-surface-sunk text-left";
export const th =
  "px-3 py-2.5 texto-micro font-bold uppercase tracking-[0.08em] text-ink-3 whitespace-nowrap";
export const td = "px-3 py-2 texto-pequeno text-ink-2";
export const num = "font-display text-right tabular-nums text-ink";
export const linha = "tab-linha border-b border-[var(--sup-linha)]";

/**
 * Linha de tabela: as primeiras entram com um leve deslize; dali em diante, linha comum
 * (tabelas de até 5.000 títulos não animam linha a linha). "Reduzir movimento" corta o deslize.
 */
export function LinhaTabela({
  indice,
  className,
  children,
}: {
  indice: number;
  className?: string | undefined;
  children: ReactNode;
}) {
  const cls = cn(linha, className);
  if (indice >= LINHAS_ANIMADAS) return <tr className={cls}>{children}</tr>;
  return (
    <motion.tr
      className={cls}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...EXPO, delay: Math.min(indice, LINHAS_ANIMADAS) * 0.015 }}
    >
      {children}
    </motion.tr>
  );
}

export function SubAbas<T extends string>({
  abas,
  atual,
  aoTrocar,
  rotulo = "Seções",
}: {
  abas: [T, string][];
  atual: T;
  aoTrocar: (a: T) => void;
  rotulo?: string | undefined;
}) {
  return (
    <div className="overflow-x-auto border-b border-[var(--sup-linha)] px-3 py-2.5">
      <BarraSelecao
        opcoes={abas.map(([id, r]) => ({ id, rotulo: r }))}
        ativa={atual}
        aoTrocar={aoTrocar}
        rotulo={rotulo}
        tamanho="sm"
      />
    </div>
  );
}

/** Mostra os campos de um item da CAPAL cujo formato ainda não foi mapeado. */
export function CamposBrutos({ dados }: { dados: Record<string, unknown> }) {
  // "_lista" e afins são marcas do leitor, não campos da CAPAL
  const pares = Object.entries(dados).filter(
    ([k, v]) => !k.startsWith("_") && v !== null && v !== "" && typeof v !== "object",
  );
  return (
    <span className="texto-micro text-ink-3">
      {pares.slice(0, 6).map(([k, v]) => (
        <span key={k} className="mr-3 whitespace-nowrap">
          {k}: <b className="font-display text-ink">{String(v)}</b>
        </span>
      ))}
    </span>
  );
}
