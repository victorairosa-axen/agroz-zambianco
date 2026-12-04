// Grade colorida dos talhões (onda 7 do redesign): o verde fica mais forte conforme a área,
// na mesma escala `--heat-*` da base visual. Só aparência; não muda dado nenhum.

export type CorTalhao = { fundo: string; texto: string; borda: string };

const NIVEIS: CorTalhao[] = [
  { fundo: "var(--heat-1)", texto: "var(--ink)", borda: "rgba(47,99,64,.14)" },
  { fundo: "var(--heat-2)", texto: "var(--ink)", borda: "rgba(47,99,64,.2)" },
  { fundo: "var(--heat-3)", texto: "#ffffff", borda: "rgba(47,99,64,.3)" },
  { fundo: "var(--heat-4)", texto: "#ffffff", borda: "rgba(47,99,64,.4)" },
];

/** Nível 1 a 4 pela área do talhão em relação ao maior da fazenda. */
export function nivelDoTalhao(area: number, maior: number): number {
  if (!(maior > 0) || !(area > 0)) return 0;
  const fracao = Math.min(1, area / maior);
  return Math.min(3, Math.floor(fracao * 4 - 1e-9));
}

export function corDoTalhao(area: number, maior: number): CorTalhao {
  return NIVEIS[nivelDoTalhao(area, maior)] ?? NIVEIS[0]!;
}
