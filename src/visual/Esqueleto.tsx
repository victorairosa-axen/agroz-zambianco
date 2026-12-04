// Esqueletos de carregamento com brilho (porte do ObraOS): mostram o contorno da tela enquanto os dados chegam.

export function Esqueleto({
  altura = 12,
  largura = "100%",
  raio,
  className = "",
}: {
  altura?: number | undefined;
  largura?: number | string | undefined;
  raio?: number | undefined;
  className?: string | undefined;
}) {
  return (
    <span
      aria-hidden
      className={`sup-esqueleto block ${className}`}
      style={{ height: altura, width: largura, ...(raio != null ? { borderRadius: raio } : {}) }}
    />
  );
}

/** Fileira de cartões de indicador carregando. */
export function EsqueletoCartoes({
  quantos = 5,
  rotulo = "Carregando",
}: {
  quantos?: number | undefined;
  rotulo?: string | undefined;
}) {
  return (
    <div
      role="status"
      aria-label={rotulo}
      className="grid gap-3"
      style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}
    >
      {Array.from({ length: quantos }, (_, i) => (
        <div key={i} className="sup gap-2 px-3.5 py-3" style={{ ["--i" as string]: i }}>
          <Esqueleto altura={10} largura="45%" />
          <Esqueleto altura={22} largura="70%" />
          <Esqueleto altura={8} largura="55%" />
        </div>
      ))}
    </div>
  );
}

/** Tabela carregando (dentro de uma superfície). */
export function EsqueletoTabela({
  linhas = 6,
  colunas = 4,
  rotulo = "Carregando",
}: {
  linhas?: number | undefined;
  colunas?: number | undefined;
  rotulo?: string | undefined;
}) {
  return (
    <div role="status" aria-label={rotulo} className="sup sup--estatico gap-3 p-4">
      <Esqueleto altura={12} largura="28%" />
      {Array.from({ length: linhas }, (_, i) => (
        <div
          key={i}
          className="grid items-center gap-4"
          style={{ gridTemplateColumns: `2fr repeat(${Math.max(1, colunas - 1)}, 1fr)` }}
        >
          <Esqueleto altura={12} largura={`${72 - (i % 3) * 12}%`} />
          {Array.from({ length: Math.max(1, colunas - 1) }, (_, j) => (
            <Esqueleto
              key={j}
              altura={10}
              largura={j === colunas - 2 ? "60%" : "100%"}
              raio={j === colunas - 2 ? 999 : undefined}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
