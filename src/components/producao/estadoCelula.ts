// Estado de gravação de cada célula da grade (só visual): salvando → salvo (some sozinho)
// ou erro (fica até a próxima gravação da mesma célula). Sem JSX, para ser testado sozinho.
//
// Cada gravação recebe um número ("vez"). A resposta de uma gravação antiga não apaga
// o estado de uma mais nova da mesma célula (ex.: sair, voltar e sair de novo rápido).

export type EstadoCelula = "salvando" | "salvo" | "erro";
export type MarcaCelula = { estado: EstadoCelula; vez: number };
export type MapaCelulas = Readonly<Record<string, MarcaCelula>>;
export type EventoCelula = { tipo: "inicio" | "ok" | "falha" | "apagar"; vez: number };

export function marcarCelula(mapa: MapaCelulas, id: string, ev: EventoCelula): MapaCelulas {
  if (ev.tipo === "inicio") return { ...mapa, [id]: { estado: "salvando", vez: ev.vez } };
  const atual = mapa[id];
  if (!atual || atual.vez !== ev.vez) return mapa;
  if (ev.tipo === "ok") return { ...mapa, [id]: { estado: "salvo", vez: ev.vez } };
  if (ev.tipo === "falha") return { ...mapa, [id]: { estado: "erro", vez: ev.vez } };
  // apagar: só o "salvo" some; o erro continua à vista
  if (atual.estado !== "salvo") return mapa;
  const resto = { ...mapa };
  delete resto[id];
  return resto;
}

/** A gravação devolve `false` quando a API recusou (o aviso já saiu); o resto conta como ok. */
export const resultadoGravacao = (r: unknown): "ok" | "falha" => (r === false ? "falha" : "ok");
