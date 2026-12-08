import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Spark } from "./graficos";
import { Balao, usePressionar } from "./Balao";
import { abreviarTextoMoeda, formatarNumero, type Formato } from "./logica";
import { NumeroAnimado } from "./NumeroAnimado";

export type Delta = { texto: string; bom: boolean } | null;

export type KpiProps = {
  rotulo: string;
  /** Texto pronto, ou número (com `formato`) para os dígitos rolarem. */
  valor: ReactNode;
  formato?: Formato | undefined;
  delta?: Delta | undefined;
  tom?: "padrao" | "ia" | undefined;
  carregando?: boolean | undefined;
  /** Ícone em chip suave ao lado do rótulo (padrão ObraOS). */
  icone?: LucideIcon | undefined;
  /** Texto de apoio abaixo do valor. */
  apoio?: ReactNode | undefined;
  /** Mini-gráfico de tendência no rodapé. */
  serie?: number[] | undefined;
  /** Posição na grade, para a entrada escalonada. */
  indice?: number | undefined;
};

/** "+20,0% vs. período anterior" → seta, número em pílula e o resto como apoio. */
function partirDelta(
  texto: string,
): { numero: string; resto: string; sentido: "sobe" | "desce" } | null {
  const m = /^([+−-])([\d.,]+%)\s*(.*)$/.exec(texto);
  if (!m) return null;
  return { numero: `${m[1]}${m[2]}`, resto: m[3] ?? "", sentido: m[1] === "+" ? "sobe" : "desce" };
}

/** Indicador: rótulo em sobrelinha, número grande (Space Grotesk tabular), variação em pílula, tendência opcional. */
export function KpiCartao({
  rotulo,
  valor,
  formato,
  delta,
  tom = "padrao",
  carregando,
  icone: Icone,
  apoio,
  serie,
  indice = 0,
}: KpiProps) {
  const partes = delta ? partirDelta(delta.texto) : null;
  const corIcone = tom === "ia" ? "bg-ia-soft text-ia" : "bg-accent-soft text-accent-ink";
  const numerico = typeof valor === "number" && formato !== undefined;
  const chaveValor =
    typeof valor === "string" || typeof valor === "number" ? String(valor) : undefined;
  // No celular, dinheiro grande vira "R$ 1,2 mi" (o valor cheio aparece ao segurar o dedo).
  const textoCheio = numerico
    ? formatarNumero(valor, formato)
    : typeof valor === "string"
      ? valor
      : null;
  const curto = !carregando && textoCheio ? abreviarTextoMoeda(textoCheio) : null;
  return (
    <div
      className={`sup kpi${tom === "ia" ? " kpi--ia" : ""}`}
      role="group"
      aria-label={rotulo}
      style={{ ["--i" as string]: indice }}
    >
      <div className="kpi__topo">
        {Icone ? (
          <span
            className={`sup__icone ${corIcone}`}
            style={{ width: 24, height: 24, borderRadius: 8 }}
            aria-hidden
          >
            <Icone size={14} strokeWidth={2} />
          </span>
        ) : null}
        <span className="kpi__rotulo" title={rotulo}>
          {rotulo}
        </span>
      </div>
      {carregando ? (
        <span aria-hidden className="sup-esqueleto block h-[30px] w-24" />
      ) : numerico ? (
        <span className={`kpi__valor kpi__valor--vivo${curto ? " kpi__cheio" : ""}`}>
          <NumeroAnimado valor={valor} formato={formato} />
        </span>
      ) : (
        <span
          key={chaveValor}
          className={`kpi__valor${curto ? " kpi__cheio" : ""}`}
          title={typeof valor === "string" ? valor : undefined}
        >
          {valor}
        </span>
      )}
      {curto && textoCheio ? <ValorCurto curto={curto} cheio={textoCheio} /> : null}
      {delta || apoio ? (
        <div className="kpi__rodape">
          {delta && partes ? (
            <>
              <span
                className={`kpi__variacao ${delta.bom ? "kpi__variacao--bom" : "kpi__variacao--ruim"}`}
              >
                {partes.sentido === "sobe" ? (
                  <ArrowUpRight size={12} aria-hidden />
                ) : (
                  <ArrowDownRight size={12} aria-hidden />
                )}
                {partes.numero}
              </span>
              {partes.resto ? <span className="kpi__apoio">{partes.resto}</span> : null}
            </>
          ) : delta ? (
            <span className="kpi__apoio">{delta.texto}</span>
          ) : null}
          {apoio ? <span className="kpi__apoio">{apoio}</span> : null}
        </div>
      ) : null}
      {serie && serie.length > 1 && !carregando ? (
        <Spark valores={serie} altura={26} cor={tom === "ia" ? "var(--ia)" : "var(--accent)"} />
      ) : null}
    </div>
  );
}

/** Valor abreviado (só no celular, pelo CSS). Segurar ou passar o mouse mostra o valor cheio. */
function ValorCurto({ curto, cheio }: { curto: string; cheio: string }) {
  const { aberto, id, alvo, props } = usePressionar<HTMLSpanElement>();
  return (
    <>
      <span {...props} key={curto} className="kpi__valor kpi__curto">
        <span aria-hidden>{curto}</span>
        <span className="sr-only">{cheio}</span>
      </span>
      <Balao alvo={alvo} aberto={aberto} id={id}>
        {cheio}
      </Balao>
    </>
  );
}
