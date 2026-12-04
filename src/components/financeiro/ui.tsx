// Peças visuais das abas do Financeiro (redesign, ondas 3 e 4). Só aparência e estado de tela.
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { HeatStrip, MOLA_RAPIDA, Selo, type EstadoSalvar } from "@/visual";
import { dataBr } from "./comum";
import { ESCALA_ATRASO, brl } from "./estilos";

/** Cartão de seção: superfície com cabeçalho (título, apoio, ações) e corpo livre (tabela encosta nas bordas). */
export function Cartao({
  titulo,
  subtitulo,
  acoes,
  children,
  indice = 0,
  className = "",
  rotulo,
}: {
  titulo?: ReactNode | undefined;
  subtitulo?: ReactNode | undefined;
  acoes?: ReactNode | undefined;
  children?: ReactNode | undefined;
  indice?: number | undefined;
  className?: string | undefined;
  rotulo?: string | undefined;
}) {
  return (
    <section
      className={`sup ${className.includes("overflow-") ? "" : "overflow-hidden"} ${className}`}
      style={{ ["--i" as string]: indice }}
      aria-label={rotulo}
    >
      {titulo || acoes ? (
        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-[var(--sup-linha)] px-5 py-4">
          <div className="min-w-0">
            {titulo ? (
              <h2 className="font-display text-[15px] font-semibold leading-tight text-ink">
                {titulo}
              </h2>
            ) : null}
            {subtitulo ? <p className="mt-0.5 texto-pequeno text-ink-3">{subtitulo}</p> : null}
          </div>
          {acoes ? <div className="flex flex-wrap items-center gap-2">{acoes}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

/** Ícone pequeno do estado de salvamento de uma linha ou célula (girando, check desenhado, erro). */
export function IndicadorSalvar({
  estado,
  rotulo = "Salvamento",
}: {
  estado: EstadoSalvar | undefined;
  rotulo?: string | undefined;
}) {
  const atual = estado ?? "ocioso";
  return (
    <span
      className="inline-grid size-4 shrink-0 place-items-center"
      role="status"
      aria-live="polite"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {atual === "salvando" ? (
          <motion.span
            key="salvando"
            className="inline-grid place-items-center text-ink-3"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={MOLA_RAPIDA}
          >
            <span aria-hidden className="btn-giro" />
            <span className="sr-only">{rotulo}: salvando</span>
          </motion.span>
        ) : atual === "salvo" ? (
          <motion.span
            key="salvo"
            className="inline-grid place-items-center text-ok"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={MOLA_RAPIDA}
          >
            <svg aria-hidden width="14" height="14" viewBox="0 0 16 16" fill="none">
              <motion.path
                d="M3 8.5 6.5 12 13 4.5"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
            <span className="sr-only">{rotulo}: salvo</span>
          </motion.span>
        ) : atual === "erro" ? (
          <motion.span
            key="erro"
            className="inline-grid place-items-center text-error"
            title="Não foi salvo; tente de novo"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={MOLA_RAPIDA}
          >
            <X size={14} strokeWidth={2.6} aria-hidden />
            <span className="sr-only">{rotulo}: não foi salvo</span>
          </motion.span>
        ) : null}
      </AnimatePresence>
    </span>
  );
}

interface TituloPendente {
  id: string;
  data_vencimento: string | null;
  valor_pendente: number;
  situacao: string;
}

const SEMANAS = 13;
const DIA = 86400000;

/** Títulos vencidos agrupados por semana de vencimento (só leitura, a partir dos pendentes). */
function agruparAtrasos(titulos: TituloPendente[], hoje: Date) {
  const base = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const semanas = new Array<number>(SEMANAS).fill(0);
  let antigos = 0;
  let total = 0;
  let qtd = 0;
  let maiorAtraso = 0;
  for (const t of titulos) {
    if (!t.data_vencimento || t.situacao === "cancelado") continue;
    const pend = Number(t.valor_pendente) || 0;
    if (pend <= 0) continue;
    const venc = Date.parse(`${t.data_vencimento.slice(0, 10)}T00:00:00Z`);
    const dias = Math.floor((base - venc) / DIA);
    if (!(dias > 0)) continue;
    qtd++;
    total += pend;
    maiorAtraso = Math.max(maiorAtraso, dias);
    const semana = Math.floor((dias - 1) / 7);
    if (semana >= SEMANAS) antigos += pend;
    else semanas[SEMANAS - 1 - semana]! += pend;
  }
  const rotulos = semanas.map((_, i) => {
    const s = SEMANAS - 1 - i;
    const fim = new Date(base - (s * 7 + 1) * DIA).toISOString();
    const ini = new Date(base - (s * 7 + 7) * DIA).toISOString();
    return `Vencidos de ${dataBr(ini)} a ${dataBr(fim)}`;
  });
  return { semanas, rotulos, antigos, total, qtd, maiorAtraso };
}

/**
 * Faixa de calor dos atrasos: títulos importados ainda pendentes e já vencidos, por semana de
 * vencimento (13 semanas). Lê a mesma rota da lista de títulos; não grava nada.
 */
export function FaixaAtrasos({ tipo }: { tipo: "pagar" | "receber" }) {
  const { data, error } = useSWR<TituloPendente[]>(
    `/financeiro/titulos?tipo=${tipo}&visao=pendentes`,
    apiFetch,
  );
  const a = data ? agruparAtrasos(data, new Date()) : null;
  const nome = tipo === "pagar" ? "a pagar" : "a receber";
  return (
    <Cartao
      titulo={`Atrasos ${nome}`}
      subtitulo="Títulos importados vencidos e ainda pendentes, por semana de vencimento"
      acoes={
        a ? (
          a.qtd ? (
            <Selo tom={a.maiorAtraso > 30 ? "error" : "warn"}>
              {a.qtd} {a.qtd === 1 ? "título vencido" : "títulos vencidos"}
            </Selo>
          ) : (
            <Selo tom="ok">Nenhum título vencido</Selo>
          )
        ) : null
      }
    >
      <div className="flex flex-col gap-3 px-5 py-4">
        {error ? (
          <p className="texto-pequeno text-ink-3">Não foi possível ler os títulos agora.</p>
        ) : !a ? (
          <span aria-hidden className="sup-esqueleto block h-6 w-full" />
        ) : (
          <>
            <div style={ESCALA_ATRASO}>
              <HeatStrip
                valores={a.semanas}
                rotulos={a.rotulos}
                rotulo={`Valor ${nome} vencido por semana, das últimas ${SEMANAS} semanas`}
                altura={24}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 texto-mini text-ink-3">
              <span>há {SEMANAS} semanas</span>
              <span className="font-display tabular text-ink-2">
                {brl(a.total)} vencidos
                {a.maiorAtraso ? ` · maior atraso ${a.maiorAtraso} dias` : ""}
                {a.antigos ? ` · ${brl(a.antigos)} há mais de ${SEMANAS} semanas` : ""}
              </span>
              <span>esta semana</span>
            </div>
          </>
        )}
      </div>
    </Cartao>
  );
}
