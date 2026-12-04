import type { CSSProperties, ElementType, ReactNode } from "react";

/**
 * Superfície (cartão claro com vidro, padrão ObraOS na paleta da Hive). Entrada escalonada pelo
 * `indice`; `interativo` sobe levemente no hover; `estatico` dispensa a entrada (listas longas).
 */
export function Superficie({
  titulo,
  subtitulo,
  icone,
  acoes,
  rodape,
  interativo,
  estatico,
  indice = 0,
  como: Como = "section",
  className = "",
  style,
  children,
  rotulo,
}: {
  titulo?: ReactNode | undefined;
  subtitulo?: ReactNode | undefined;
  icone?: ReactNode | undefined;
  acoes?: ReactNode | undefined;
  rodape?: ReactNode | undefined;
  interativo?: boolean | undefined;
  estatico?: boolean | undefined;
  indice?: number | undefined;
  como?: ElementType | undefined;
  className?: string | undefined;
  style?: CSSProperties | undefined;
  rotulo?: string | undefined;
  children?: ReactNode | undefined;
}) {
  const cls = [
    "sup",
    interativo ? "sup--interativo" : "",
    estatico ? "sup--estatico" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <Como className={cls} style={{ ["--i" as string]: indice, ...style }} aria-label={rotulo}>
      {titulo || acoes ? (
        <div className="sup__cabecalho">
          {icone ? (
            <span className="sup__icone bg-accent-soft text-accent-ink" aria-hidden>
              {icone}
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            {titulo ? (
              <h3 className="font-display texto-grande font-semibold leading-tight text-ink">
                {titulo}
              </h3>
            ) : null}
            {subtitulo ? <p className="mt-0.5 texto-pequeno text-ink-3">{subtitulo}</p> : null}
          </div>
          {acoes ? <div className="flex shrink-0 items-center gap-2">{acoes}</div> : null}
        </div>
      ) : null}
      {children !== undefined ? (
        <div className={titulo || acoes ? "sup__conteudo" : "sup__conteudo pt-3.5"}>{children}</div>
      ) : null}
      {rodape ? <div className="sup__rodape">{rodape}</div> : null}
    </Como>
  );
}
