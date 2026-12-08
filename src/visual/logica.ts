// Regras puras da base visual (testadas sem DOM).

// ---------- números ----------
export type Formato =
  "inteiro" | "decimal" | "moeda" | "centavos" | "percentual" | ((v: number) => string);

const inteiro = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Formata em pt-BR. `centavos` recebe inteiro em centavos (regra do repositório). */
export function formatarNumero(v: number, formato: Formato = "inteiro"): string {
  if (!Number.isFinite(v)) return "—";
  if (typeof formato === "function") return formato(v);
  switch (formato) {
    case "decimal":
      return decimal.format(v);
    case "moeda":
      return moeda.format(v).replace(/[\u00a0\u202f]/g, " ");
    case "centavos":
      return moeda.format(v / 100).replace(/[\u00a0\u202f]/g, " ");
    case "percentual":
      return `${decimal.format(v)}%`;
    default:
      return inteiro.format(v);
  }
}

const umaCasa = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

/**
 * Real abreviado para o KPI compacto do celular: "R$ 1,2 mi", "R$ 3,4 bi", "R$ 123,5 mil".
 * Abaixo de R$ 100 mil volta o valor cheio (cabe no cartão). O valor cheio vai no balão.
 */
export function abreviarMoeda(v: number): string {
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  const sinal = v < 0 ? "-" : "";
  if (a >= 1e9) return `${sinal}R$ ${umaCasa.format(a / 1e9)} bi`;
  if (a >= 1e6) return `${sinal}R$ ${umaCasa.format(a / 1e6)} mi`;
  if (a >= 1e5) return `${sinal}R$ ${umaCasa.format(a / 1e3)} mil`;
  return formatarNumero(v, "moeda");
}

/**
 * Versão curta de um texto em reais já formatado ("R$ 1.234.567,89" → "R$ 1,2 mi").
 * Devolve null quando o texto não é dinheiro ou quando a versão curta seria igual.
 */
export function abreviarTextoMoeda(texto: string): string | null {
  const m = /^(-?)\s*R\$\s*(-?)\s*([\d.]+(?:,\d+)?)$/.exec(
    texto.replace(/[\u00a0\u202f]/g, " ").trim(),
  );
  if (!m) return null;
  const v = Number((m[3] ?? "").replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(v)) return null;
  const negativo = m[1] === "-" || m[2] === "-";
  if (Math.abs(v) < 1e5) return null;
  return abreviarMoeda(negativo ? -v : v);
}

/** Quebra o texto em colunas para o odômetro: dígitos rolam, o resto troca com crossfade. */
export function partirDigitos(
  texto: string,
): { chave: string; digito: number | null; caractere: string }[] {
  const chars = [...texto];
  // Chave contada da direita: "1.234" -> "12.345" mantém as casas finais no lugar.
  return chars.map((c, i) => {
    const posDireita = chars.length - 1 - i;
    const d = c >= "0" && c <= "9" ? Number(c) : null;
    return { chave: `${d === null ? "s" : "d"}${posDireita}`, digito: d, caractere: c };
  });
}

// ---------- assistente em etapas ----------
export type EstadoAssistente = { atual: number; concluidas: number[]; direcao: 1 | -1 };

export const inicioAssistente = (): EstadoAssistente => ({ atual: 0, concluidas: [], direcao: 1 });

/** Avança só se a etapa atual for válida; a etapa vira concluída. Na última, não passa do fim. */
export function avancarEtapa(
  est: EstadoAssistente,
  total: number,
  valida: boolean,
): EstadoAssistente {
  if (!valida) return est;
  const concluidas = est.concluidas.includes(est.atual)
    ? est.concluidas
    : [...est.concluidas, est.atual].sort((a, b) => a - b);
  const atual = Math.min(est.atual + 1, total - 1);
  return { atual, concluidas, direcao: 1 };
}

/** Volta uma etapa. */
export function voltarEtapa(est: EstadoAssistente): EstadoAssistente {
  return est.atual === 0 ? est : { ...est, atual: est.atual - 1, direcao: -1 };
}

/** Ir direto a uma etapa: só para trás, ou para uma etapa já concluída, ou para a primeira não concluída. */
export function podeIrPara(est: EstadoAssistente, alvo: number): boolean {
  if (alvo === est.atual) return false;
  if (alvo < est.atual) return true;
  if (est.concluidas.includes(alvo)) return true;
  // à frente: só se todas as anteriores ao alvo estiverem concluídas
  for (let i = 0; i < alvo; i++) if (!est.concluidas.includes(i)) return false;
  return true;
}

export function irParaEtapa(est: EstadoAssistente, alvo: number): EstadoAssistente {
  if (!podeIrPara(est, alvo)) return est;
  return { ...est, atual: alvo, direcao: alvo > est.atual ? 1 : -1 };
}

/** Progresso de 0 a 100 (etapas concluídas sobre o total). */
export const progressoAssistente = (est: EstadoAssistente, total: number) =>
  total <= 0 ? 0 : Math.round((est.concluidas.length / total) * 100);

// ---------- botão salvar ----------
export type EstadoSalvar = "ocioso" | "salvando" | "salvo" | "erro";
export type EventoSalvar = "clicar" | "ok" | "falha" | "tempo";

/** Máquina do botão Salvar: clique durante "salvando" é ignorado; "salvo" e "erro" voltam ao ocioso. */
export function proximoEstadoSalvar(estado: EstadoSalvar, evento: EventoSalvar): EstadoSalvar {
  switch (estado) {
    case "ocioso":
      return evento === "clicar" ? "salvando" : estado;
    case "salvando":
      return evento === "ok" ? "salvo" : evento === "falha" ? "erro" : estado;
    case "salvo":
      return evento === "tempo" ? "ocioso" : evento === "clicar" ? "salvando" : estado;
    case "erro":
      return evento === "tempo" ? "ocioso" : evento === "clicar" ? "salvando" : estado;
  }
}
