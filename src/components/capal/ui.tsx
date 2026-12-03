// Peças comuns das telas CAPAL (mesmo tema do app: cartões, selos, números em mono).

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ROTULO_SITUACAO, situacaoDaMatricula, type StatusMatricula } from "@/lib/capal/situacao";

export function Selo({
  classe,
  children,
  titulo,
}: {
  classe: string;
  children: ReactNode;
  titulo?: string | undefined;
}) {
  return (
    <span
      title={titulo}
      className={cn(
        "inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide",
        classe,
      )}
    >
      {children}
    </span>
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
      classe={r.classe}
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
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-[13px] font-bold uppercase tracking-wide">{titulo}</h2>
          {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
        </div>
        {acoes}
      </div>
      {children}
    </section>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <div className="p-10 text-center text-sm text-muted-foreground">{children}</div>;
}

export function Erro({ erro }: { erro: unknown }) {
  if (!erro) return null;
  return (
    <div className="m-4 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-xs font-medium text-destructive">
      {erro instanceof Error ? erro.message : "Não foi possível carregar."}
    </div>
  );
}

export const th =
  "px-3 py-2.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground";
export const td = "px-3 py-2 text-[12.5px]";
export const num = "font-mono text-right tabular-nums";

export function SubAbas<T extends string>({
  abas,
  atual,
  aoTrocar,
}: {
  abas: [T, string][];
  atual: T;
  aoTrocar: (a: T) => void;
}) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b border-border">
      {abas.map(([id, rotulo]) => (
        <button
          key={id}
          type="button"
          onClick={() => aoTrocar(id)}
          className={cn(
            "whitespace-nowrap px-3 py-2 text-[12.5px]",
            atual === id
              ? "font-bold text-agro-green shadow-[inset_0_-2px_0_currentColor]"
              : "text-muted-foreground",
          )}
        >
          {rotulo}
        </button>
      ))}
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
    <span className="text-[11px] text-muted-foreground">
      {pares.slice(0, 6).map(([k, v]) => (
        <span key={k} className="mr-3 whitespace-nowrap">
          {k}: <b className="font-mono text-foreground">{String(v)}</b>
        </span>
      ))}
    </span>
  );
}
