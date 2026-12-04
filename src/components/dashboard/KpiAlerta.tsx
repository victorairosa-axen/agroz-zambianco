import { AlertCircle } from "lucide-react";
import { BarraProgresso, NumeroAnimado } from "@/visual";
import { tomDoAlerta } from "./logica";

const TEXTO_TOM = {
  accent: "Dentro do orçamento",
  warn: "Atenção: perto do limite",
  error: "Acima do orçado",
} as const;

/**
 * Nível de alerta (onda 2): mesmo cartão dos outros indicadores, com o trilho de gasto sobre o
 * orçado no lugar do mini-gráfico. Verde até 80%, âmbar (atenção) até 100%, vermelho acima.
 */
export function KpiAlerta({
  percentual,
  carregando,
  indice,
}: {
  percentual: number | null;
  carregando: boolean;
  indice: number;
}) {
  const tom = tomDoAlerta(percentual);
  const corIcone =
    tom === "accent"
      ? "bg-accent-soft text-accent-ink"
      : tom === "warn"
        ? "bg-warn-soft text-warn"
        : "bg-error-soft text-error-strong";
  return (
    <div
      className="sup kpi"
      role="group"
      aria-label="Nível de Alerta"
      style={{ ["--i" as string]: indice }}
    >
      <div className="kpi__topo">
        <span
          className={`sup__icone ${corIcone}`}
          style={{ width: 24, height: 24, borderRadius: 8 }}
          aria-hidden
        >
          <AlertCircle size={14} strokeWidth={2} />
        </span>
        <span className="kpi__rotulo">Nível de Alerta</span>
      </div>
      {carregando ? (
        <span aria-hidden className="sup-esqueleto block h-[30px] w-24" />
      ) : (
        <span className="kpi__valor kpi__valor--vivo">
          <NumeroAnimado valor={percentual ?? 0} formato="percentual" />
        </span>
      )}
      <div className="kpi__rodape">
        <span className="kpi__apoio">
          {carregando ? " " : percentual === null ? "Sem orçamento no filtro" : TEXTO_TOM[tom]}
        </span>
      </div>
      <div className="mt-auto pt-1.5">
        <BarraProgresso
          valor={carregando ? 0 : (percentual ?? 0)}
          tom={tom}
          altura={6}
          rotulo="Gasto sobre o orçado"
        />
      </div>
    </div>
  );
}
