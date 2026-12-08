import { ChevronLeft, ChevronRight } from "lucide-react";
import { useId } from "react";
import { BarraSelecao } from "@/visual/Pilulas";
import {
  MODOS_PADRAO,
  ROTULO_MODO,
  andarAno,
  andarMes,
  intervaloDoEstado,
  podeAndarMes,
  resumoPeriodo,
  rotuloMes,
  trocarModo,
  type EstadoPeriodo,
  type LimitesAno,
  type LimitesMes,
  type ModoPeriodo,
} from "./periodo";

/**
 * Filtro de data único, no padrão das pílulas da CAPAL: Mês (‹ ›), 30 dias, Ano e Escolher datas.
 * Cada tela escolhe os modos que o servidor dela aceita (telas só de mês passam `modos={["mes"]}`).
 * No celular as pílulas e o seletor de mês ficam numa linha só, que rola de lado.
 */
export function FiltroPeriodo({
  valor,
  aoMudar,
  modos = MODOS_PADRAO,
  limitesMes,
  limitesAno,
  rotulo = "Período",
  mostrarResumo = false,
  hoje,
  className,
}: {
  valor: EstadoPeriodo;
  aoMudar: (novo: EstadoPeriodo) => void;
  modos?: readonly ModoPeriodo[] | undefined;
  limitesMes?: LimitesMes | undefined;
  limitesAno?: LimitesAno | undefined;
  rotulo?: string | undefined;
  /** Mostra "01/12/2026 a 31/12/2026" abaixo das pílulas. */
  mostrarResumo?: boolean | undefined;
  hoje?: string | undefined;
  className?: string | undefined;
}) {
  const idDe = useId();
  const idAte = useId();
  const opcoes = modos.map((m) => ({ id: m, rotulo: ROTULO_MODO[m] }));
  const trocar = (m: ModoPeriodo) => {
    const novo = trocarModo(valor, m);
    // ao voltar para Mês/Ano, respeita os limites da tela
    aoMudar({
      ...novo,
      mes: andarMes(novo.mes, 0, limitesMes),
      ano: andarAno(novo.ano, 0, limitesAno),
    });
  };

  return (
    <div className={`filtro-periodo${className ? ` ${className}` : ""}`}>
      <div className="filtro-periodo__linha" role="group" aria-label={rotulo}>
        {modos.length > 1 ? (
          <BarraSelecao
            opcoes={opcoes}
            ativa={valor.modo}
            aoTrocar={trocar}
            rotulo={`${rotulo}: tipo`}
          />
        ) : null}
        {valor.modo === "mes" ? (
          <Passo
            rotulo={rotuloMes(valor.mes)}
            nome="mês"
            anterior={podeAndarMes(valor.mes, -1, limitesMes)}
            seguinte={podeAndarMes(valor.mes, 1, limitesMes)}
            aoAndar={(p) => aoMudar({ ...valor, mes: andarMes(valor.mes, p, limitesMes) })}
          />
        ) : valor.modo === "ano" ? (
          <Passo
            rotulo={String(valor.ano)}
            nome="ano"
            anterior={andarAno(valor.ano, -1, limitesAno) !== valor.ano}
            seguinte={andarAno(valor.ano, 1, limitesAno) !== valor.ano}
            aoAndar={(p) => aoMudar({ ...valor, ano: andarAno(valor.ano, p, limitesAno) })}
          />
        ) : null}
      </div>
      {valor.modo === "livre" ? (
        <div className="filtro-periodo__datas">
          <label htmlFor={idDe} className="filtro-periodo__campo">
            <span>De</span>
            <input
              id={idDe}
              type="date"
              aria-label="Data inicial"
              value={valor.livre.inicio}
              max={valor.livre.fim || undefined}
              onChange={(e) =>
                aoMudar({ ...valor, livre: { ...valor.livre, inicio: e.target.value } })
              }
            />
          </label>
          <label htmlFor={idAte} className="filtro-periodo__campo">
            <span>Até</span>
            <input
              id={idAte}
              type="date"
              aria-label="Data final"
              value={valor.livre.fim}
              min={valor.livre.inicio || undefined}
              onChange={(e) =>
                aoMudar({ ...valor, livre: { ...valor.livre, fim: e.target.value } })
              }
            />
          </label>
        </div>
      ) : null}
      {mostrarResumo ? (
        <p className="filtro-periodo__resumo" aria-live="polite">
          {resumoPeriodo(intervaloDoEstado(valor, hoje))}
        </p>
      ) : null}
    </div>
  );
}

function Passo({
  rotulo,
  nome,
  anterior,
  seguinte,
  aoAndar,
}: {
  rotulo: string;
  nome: "mês" | "ano";
  anterior: boolean;
  seguinte: boolean;
  aoAndar: (passo: -1 | 1) => void;
}) {
  return (
    <div className="filtro-periodo__passo">
      <button
        type="button"
        aria-label={nome === "mês" ? "Mês anterior" : "Ano anterior"}
        disabled={!anterior}
        onClick={() => aoAndar(-1)}
      >
        <ChevronLeft className="size-4" aria-hidden />
      </button>
      <span className="filtro-periodo__valor" aria-live="polite">
        {rotulo}
      </span>
      <button
        type="button"
        aria-label={nome === "mês" ? "Próximo mês" : "Próximo ano"}
        disabled={!seguinte}
        onClick={() => aoAndar(1)}
      >
        <ChevronRight className="size-4" aria-hidden />
      </button>
    </div>
  );
}
