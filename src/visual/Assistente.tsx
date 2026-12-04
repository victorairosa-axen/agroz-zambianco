import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import { useState, type ReactNode } from "react";
import { BotaoAcao as Button } from "./BotaoAcao";
import {
  avancarEtapa,
  inicioAssistente,
  irParaEtapa,
  podeIrPara,
  progressoAssistente,
  voltarEtapa,
  type EstadoSalvar,
} from "./logica";
import { MOLA, MOLA_SUAVE } from "./movimento";

export type EtapaAssistente = {
  id: string;
  titulo: string;
  descricao?: string | undefined;
  conteudo: ReactNode;
  /** Validação da etapa: `true` libera; um texto bloqueia e aparece como erro. */
  validar?: (() => true | string) | undefined;
};

/**
 * Assistente em etapas (referências: Visa wizard, GOV.UK): valida etapa por etapa, etapas
 * concluídas ficam clicáveis, barra de progresso com mola e troca de conteúdo deslizando no
 * sentido do avanço. Abaixo de 640 px o cabeçalho vira "Etapa 2 de 4" com pontos.
 */
export function Assistente({
  etapas,
  aoConcluir,
  rotuloConcluir = "Concluir",
  rotulo,
}: {
  etapas: EtapaAssistente[];
  aoConcluir: () => Promise<unknown> | unknown;
  rotuloConcluir?: string | undefined;
  rotulo: string;
}) {
  const [est, setEst] = useState(inicioAssistente);
  const [erro, setErro] = useState<string | null>(null);
  const [salvar, setSalvar] = useState<EstadoSalvar>("ocioso");
  const total = etapas.length;
  const etapa = etapas[est.atual];
  const ultima = est.atual === total - 1;
  const progresso = Math.max(
    progressoAssistente(est, total),
    Math.round((est.atual / total) * 100),
  );

  function validarAtual(): boolean {
    const r = etapa?.validar?.() ?? true;
    setErro(r === true ? null : r);
    return r === true;
  }

  async function seguir() {
    if (!validarAtual()) return;
    if (!ultima) {
      setEst((e) => avancarEtapa(e, total, true));
      return;
    }
    setSalvar("salvando");
    try {
      await aoConcluir();
      setEst((e) => avancarEtapa(e, total, true));
      setSalvar("salvo");
    } catch {
      setSalvar("erro");
    }
  }

  if (!etapa) return null;
  return (
    <section className="assist" aria-label={rotulo}>
      <ol className="assist__etapas">
        {etapas.map((e, i) => {
          const feita = est.concluidas.includes(i);
          const atual = i === est.atual;
          const clicavel = podeIrPara(est, i);
          return (
            <li
              key={e.id}
              className={`assist__etapa${atual ? " is-atual" : ""}${feita ? " is-feita" : ""}`}
            >
              <button
                type="button"
                disabled={!clicavel}
                aria-current={atual ? "step" : undefined}
                onClick={() => {
                  setErro(null);
                  setEst((s) => irParaEtapa(s, i));
                }}
              >
                <span className="assist__num">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {feita && !atual ? (
                      <motion.span
                        key="ok"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0 }}
                        transition={MOLA}
                      >
                        <Check size={12} strokeWidth={3} />
                      </motion.span>
                    ) : (
                      <motion.span
                        key="n"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0 }}
                        transition={MOLA}
                      >
                        {i + 1}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </span>
                <span className="assist__titulo">{e.titulo}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="assist__compacto" aria-hidden>
        Etapa {est.atual + 1} de {total} · <strong>{etapa.titulo}</strong>
      </p>
      <div className="trilho assist__progresso" style={{ height: 4 }}>
        <motion.div
          className="trilho__barra"
          style={{ background: "var(--accent)" }}
          animate={{ width: `${progresso}%` }}
          transition={MOLA_SUAVE}
        />
      </div>

      <div className="assist__corpo">
        <AnimatePresence mode="wait" initial={false} custom={est.direcao}>
          <motion.div
            key={etapa.id}
            custom={est.direcao}
            initial={{ opacity: 0, x: est.direcao * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: est.direcao * -24 }}
            transition={MOLA}
          >
            {etapa.descricao ? (
              <p className="mb-3 texto-pequeno text-ink-3">{etapa.descricao}</p>
            ) : null}
            {etapa.conteudo}
          </motion.div>
        </AnimatePresence>
        <AnimatePresence>
          {erro ? (
            <motion.p
              role="alert"
              className="campo-erro mt-3"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={MOLA}
            >
              {erro}
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="assist__rodape">
        <Button
          variante="ghost"
          disabled={est.atual === 0 || salvar === "salvando"}
          onClick={() => {
            setErro(null);
            setEst(voltarEtapa);
          }}
        >
          Voltar
        </Button>
        <Button
          variante="primary"
          estado={ultima ? salvar : undefined}
          onClick={() => void seguir()}
        >
          {ultima ? rotuloConcluir : "Continuar"}
        </Button>
      </div>
    </section>
  );
}

export type EstadoEtapa = "feito" | "atual" | "pendente" | "erro";

/** Situação em etapas para caber numa linha de tabela (contrato, crédito, reserva). */
export function EtapasCompactas({
  etapas,
  rotulo,
}: {
  etapas: { rotulo: string; estado: EstadoEtapa }[];
  rotulo?: string | undefined;
}) {
  const atual = etapas.find((e) => e.estado === "atual" || e.estado === "erro");
  const feitas = etapas.filter((e) => e.estado === "feito").length;
  const resumo =
    rotulo ?? `${feitas} de ${etapas.length} etapas${atual ? `; agora: ${atual.rotulo}` : ""}`;
  return (
    <span className="etc" role="img" aria-label={resumo} title={resumo}>
      {etapas.map((e, i) => (
        <span key={e.rotulo} className={`etc__passo etc__passo--${e.estado}`} title={e.rotulo}>
          {i > 0 ? <span className="etc__liga" aria-hidden /> : null}
          <motion.span
            className="etc__ponto"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ ...MOLA, delay: i * 0.05 }}
          />
        </span>
      ))}
    </span>
  );
}
