// "Segurar para ver o nome": regra pura (testada sem DOM) usada pela barra de baixo e pelos KPIs.
// Toque curto navega; segurar ~400 ms mostra o balão e engole o clique; arrastar (rolar) cancela.
// Com mouse, o balão aparece no hover; com teclado, no foco visível.

export const ATRASO_PRESSAO = 400;
/** Quanto o dedo pode andar (px) antes de virar rolagem e cancelar o segurar. */
export const TOLERANCIA_MOVIMENTO = 10;
/** Quanto o balão fica na tela depois que o dedo sai. */
export const BALAO_DEPOIS_MS = 1500;

export type FasePressao = "parado" | "pressionando" | "segurando";

export type EstadoPressao = {
  fase: FasePressao;
  origem: { x: number; y: number } | null;
  /** Balão visível. */
  balao: boolean;
  /** O próximo clique vem de um segurar: não navega. */
  engolirClique: boolean;
  /** Mouse em cima ou foco de teclado. */
  hover: boolean;
};

export type EventoPressao =
  | { tipo: "apertar"; x: number; y: number }
  | { tipo: "mover"; x: number; y: number }
  | { tipo: "tempo" }
  | { tipo: "soltar" }
  | { tipo: "cancelar" }
  | { tipo: "clique" }
  | { tipo: "entrar" }
  | { tipo: "sair" }
  | { tipo: "esconder" };

export const PRESSAO_INICIAL: EstadoPressao = {
  fase: "parado",
  origem: null,
  balao: false,
  engolirClique: false,
  hover: false,
};

export function reduzirPressao(estado: EstadoPressao, ev: EventoPressao): EstadoPressao {
  switch (ev.tipo) {
    case "apertar":
      return {
        ...estado,
        fase: "pressionando",
        origem: { x: ev.x, y: ev.y },
        engolirClique: false,
      };
    case "mover": {
      if (estado.fase !== "pressionando" || !estado.origem) return estado;
      const andou = Math.hypot(ev.x - estado.origem.x, ev.y - estado.origem.y);
      // passou da tolerância: a pessoa está rolando a barra, não segurando o botão
      return andou > TOLERANCIA_MOVIMENTO ? { ...estado, fase: "parado", origem: null } : estado;
    }
    case "tempo":
      return estado.fase === "pressionando"
        ? { ...estado, fase: "segurando", balao: true, engolirClique: true }
        : estado;
    case "soltar":
      if (estado.fase === "segurando")
        return { ...estado, fase: "parado", origem: null, balao: true, engolirClique: true };
      return { ...estado, fase: "parado", origem: null, engolirClique: false };
    case "cancelar":
      return { ...estado, fase: "parado", origem: null, balao: estado.hover, engolirClique: false };
    case "clique":
      return { ...estado, engolirClique: false };
    case "entrar":
      return { ...estado, hover: true, balao: true };
    case "sair":
      return { ...estado, hover: false, balao: estado.fase === "segurando" };
    case "esconder":
      return estado.fase === "segurando" ? estado : { ...estado, balao: estado.hover };
  }
}

/** O clique que chegou agora deve navegar? (falso logo depois de um segurar) */
export const cliqueNavega = (estado: EstadoPressao) => !estado.engolirClique;
