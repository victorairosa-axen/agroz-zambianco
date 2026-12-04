// Grade editável no estilo planilha, usada pelas abas de Produção.
//
// O que faz dela uma planilha, e não um formulário:
//   * a célula vira campo ao receber foco — não há "modo de edição";
//   * Enter desce, Shift+Enter sobe, Tab anda na linha, setas navegam;
//   * sair da célula grava; Esc desfaz o que estava sendo digitado;
//   * a última linha é sempre vazia: digitar nela cria o registro;
//   * colar um bloco copiado do Excel preenche várias linhas de uma vez.

import { useCallback, useMemo, useRef, useState } from "react";

// Cores da tela: os mesmos valores dos tokens de src/styles.css (redesign, onda 1).
// Ficam em hexadecimal porque gráficos e mapas recebem a cor por atributo.
export const C = {
  fundo: "#F4F2ED",
  tinta: "#1C1917",
  borda: "#E3DFD7",
  bordaSuave: "#EEEAE3",
  cinza: "#857D73",
  cinzaEscuro: "#4A443E",
  verde: "#3D7A4F",
  verdeSuave: "#CFE0D3",
  vermelho: "#B94040",
  ambar: "#A8641C",
  ambarClaro: "#E0A64B",
  azul: "#2C5F8A",
  cartao: "#fff",
  campo: "#FAF9F6",
  foco: "#E6F0E8",
};
// números e títulos: Space Grotesk com algarismos tabulares (token --font-mono)
export const mono = "var(--font-mono)";

// os conversores vivem em formato.ts (sem JSX) para poderem ser testados sozinhos
export { dataBr, fmtNum, paraData, paraNumero } from "./formato";
import { fmtNum } from "./formato";

// ---------- tipos ----------

export type TipoColuna = "texto" | "numero" | "data" | "opcoes";

export interface Coluna<T> {
  chave: string;
  titulo: string;
  tipo?: TipoColuna; // padrão: texto
  opcoes?: string[]; // para tipo "opcoes"
  decimais?: number; // para tipo "numero"
  largura?: number;
  alinhar?: "left" | "right";
  somavel?: boolean; // entra na linha de total
  /** Texto editável da célula. Ausente = coluna calculada (só leitura). */
  editar?: (linha: T) => string;
  /** Exibição quando a célula não está em foco. Padrão: o próprio editar(). */
  exibir?: (linha: T) => string;
  /** Valor numérico para o total do rodapé. */
  somar?: (linha: T) => number;
  dica?: (linha: T) => string | undefined;
}

interface Props<T> {
  colunas: Coluna<T>[];
  linhas: T[];
  chaveLinha: (linha: T) => string;
  /** Grava uma célula. Recebe o texto cru digitado. */
  aoEditar: (linha: T, chave: string, texto: string) => Promise<void>;
  /** Cria a partir da linha vazia do rodapé. Devolver false cancela a limpeza. */
  aoCriar?: (valores: Record<string, string>) => Promise<boolean | void>;
  /** Campos sem os quais a linha nova não pode ser criada. */
  obrigatorios?: string[];
  aoExcluir?: (linha: T) => Promise<void>;
  /** Colagem de bloco: matriz de textos a partir da coluna/linha em foco. */
  aoColar?: (matriz: string[][], colunaInicial: string, indiceLinha: number) => Promise<void>;
  corLinha?: (linha: T) => string | undefined;
  aoClicarLinha?: (linha: T) => void;
  vazio?: string;
  alturaMax?: number;
  somenteLeitura?: boolean;
}

// ---------- estilos ----------

const th: React.CSSProperties = {
  textAlign: "left",
  padding: "9px 10px",
  fontSize: 9,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  color: C.cinza,
  fontWeight: 600,
  whiteSpace: "nowrap",
  background: C.campo,
  position: "sticky",
  top: 0,
  zIndex: 2,
  borderBottom: `1px solid ${C.borda}`,
};

const celulaBase: React.CSSProperties = {
  width: "100%",
  border: "1px solid transparent",
  borderRadius: 5,
  padding: "5px 6px",
  fontSize: 12.5,
  color: C.tinta,
  background: "transparent",
  outline: "none",
  fontFamily: "inherit",
};

// ---------- componente ----------

export function Grade<T>({
  colunas,
  linhas,
  chaveLinha,
  aoEditar,
  aoCriar,
  obrigatorios = [],
  aoExcluir,
  aoColar,
  corLinha,
  aoClicarLinha,
  vazio = "Nenhum lançamento ainda.",
  alturaMax = 560,
  somenteLeitura = false,
}: Props<T>) {
  const [nova, setNova] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState<string | null>(null);
  const corpoRef = useRef<HTMLTableSectionElement>(null);

  const editaveis = useMemo(() => colunas.filter((c) => c.editar), [colunas]);

  /** Move o foco pela grade. O blur da célula atual grava sozinho. */
  const mover = useCallback((li: number, ci: number) => {
    const alvo = corpoRef.current?.querySelector<HTMLElement>(`[data-l="${li}"][data-c="${ci}"]`);
    alvo?.focus();
    if (alvo instanceof HTMLInputElement) alvo.select();
  }, []);

  function teclado(e: React.KeyboardEvent<HTMLElement>, li: number, ci: number, original: string) {
    const campo = e.currentTarget as HTMLInputElement;
    if (e.key === "Escape") {
      campo.value = original;
      campo.blur();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      mover(li + (e.shiftKey ? -1 : 1), ci);
      return;
    }
    // as setas só navegam quando o cursor já está na ponta do texto —
    // dentro da palavra elas continuam andando entre os caracteres
    const naPonta = (inicio: boolean) =>
      campo.selectionStart === campo.selectionEnd &&
      campo.selectionStart === (inicio ? 0 : campo.value.length);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      mover(li + 1, ci);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      mover(li - 1, ci);
    } else if (e.key === "ArrowLeft" && naPonta(true)) {
      e.preventDefault();
      mover(li, ci - 1);
    } else if (e.key === "ArrowRight" && naPonta(false)) {
      e.preventDefault();
      mover(li, ci + 1);
    }
  }

  async function gravar(linha: T, coluna: Coluna<T>, texto: string, original: string) {
    if (texto === original) return;
    const id = `${chaveLinha(linha)}:${coluna.chave}`;
    setSalvando(id);
    try {
      await aoEditar(linha, coluna.chave, texto);
    } finally {
      setSalvando(null);
    }
  }

  async function colar(e: React.ClipboardEvent, colunaInicial: string, indiceLinha: number) {
    const texto = e.clipboardData.getData("text/plain");
    // uma célula só segue o caminho normal de digitação
    if (!aoColar || (!texto.includes("\t") && !texto.trim().includes("\n"))) return;
    e.preventDefault();
    const matriz = texto
      .replace(/\r/g, "")
      .replace(/\n+$/, "")
      .split("\n")
      .map((l) => l.split("\t"));
    await aoColar(matriz, colunaInicial, indiceLinha);
  }

  function campoDe(
    coluna: Coluna<T>,
    valor: string,
    li: number,
    ci: number,
    aoGravar: (texto: string) => void,
    chaveDom: string,
  ) {
    const comum = {
      "data-l": li,
      "data-c": ci,
      key: `${chaveDom}:${valor}`, // remonta quando o valor muda no servidor
      defaultValue: valor,
      onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => teclado(e, li, ci, valor),
      onPaste: (e: React.ClipboardEvent) => colar(e, coluna.chave, li),
      style: {
        ...celulaBase,
        textAlign: (coluna.alinhar ?? (coluna.tipo === "numero" ? "right" : "left")) as
          "left" | "right",
        fontFamily: coluna.tipo === "numero" || coluna.tipo === "data" ? mono : "inherit",
      },
    };

    const aoFocar = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
      e.currentTarget.style.background = "#fff";
      e.currentTarget.style.borderColor = C.verde;
    };
    const aoSair = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
      e.currentTarget.style.background = "transparent";
      e.currentTarget.style.borderColor = "transparent";
    };

    if (coluna.tipo === "opcoes") {
      return (
        <select
          {...comum}
          onChange={(e) => aoGravar(e.currentTarget.value)}
          onFocus={aoFocar}
          onBlur={aoSair}
          style={{ ...comum.style, cursor: "pointer" }}
        >
          <option value=""></option>
          {(coluna.opcoes ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    }
    return (
      <input
        {...comum}
        onFocus={aoFocar}
        onBlur={(e) => {
          aoSair(e);
          aoGravar(e.currentTarget.value);
        }}
      />
    );
  }

  const totais = colunas.map((c) =>
    c.somavel && c.somar ? linhas.reduce((a, l) => a + (c.somar!(l) || 0), 0) : null,
  );
  const temTotal = totais.some((t) => t !== null);
  const podeCriar =
    aoCriar && !somenteLeitura && obrigatorios.every((campo) => (nova[campo] ?? "").trim() !== "");

  async function criar() {
    if (!podeCriar) return;
    const ok = await aoCriar!(nova);
    if (ok !== false) setNova({});
  }

  return (
    <div style={{ maxHeight: alturaMax, overflow: "auto" }}>
      <table style={{ width: "100%", minWidth: 720, fontSize: 12.5, borderCollapse: "collapse" }}>
        <thead>
          <tr>
            {colunas.map((c) => (
              <th
                key={c.chave}
                style={{
                  ...th,
                  width: c.largura,
                  textAlign: c.alinhar ?? (c.tipo === "numero" ? "right" : "left"),
                }}
              >
                {c.titulo}
              </th>
            ))}
            {aoExcluir && !somenteLeitura && <th style={{ ...th, width: 36 }} />}
          </tr>
        </thead>

        <tbody ref={corpoRef}>
          {linhas.map((linha, li) => {
            const id = chaveLinha(linha);
            return (
              <tr
                key={id}
                style={{ borderTop: "1px solid #F1EDE6", background: corLinha?.(linha) ?? "#fff" }}
              >
                {colunas.map((coluna) => {
                  const editavel = coluna.editar && !somenteLeitura;
                  const valor = coluna.editar?.(linha) ?? "";
                  const texto = coluna.exibir?.(linha) ?? valor;
                  const ciEdit = editaveis.indexOf(coluna);
                  return (
                    <td
                      key={coluna.chave}
                      title={coluna.dica?.(linha)}
                      onClick={editavel ? undefined : () => aoClicarLinha?.(linha)}
                      style={{
                        padding: editavel ? "3px 4px" : "9px 10px",
                        textAlign: coluna.alinhar ?? (coluna.tipo === "numero" ? "right" : "left"),
                        fontFamily:
                          coluna.tipo === "numero" || coluna.tipo === "data" ? mono : "inherit",
                        color: editavel ? C.tinta : C.cinzaEscuro,
                        cursor: editavel ? "text" : aoClicarLinha ? "pointer" : "default",
                        opacity: salvando === `${id}:${coluna.chave}` ? 0.45 : 1,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {editavel
                        ? campoDe(
                            coluna,
                            valor,
                            li,
                            ciEdit,
                            (t) => gravar(linha, coluna, t, valor),
                            id,
                          )
                        : texto}
                    </td>
                  );
                })}
                {aoExcluir && !somenteLeitura && (
                  <td style={{ padding: "3px 6px", textAlign: "center" }}>
                    <button
                      onClick={() => aoExcluir(linha)}
                      title="Excluir linha"
                      style={{
                        border: "none",
                        background: "transparent",
                        cursor: "pointer",
                        color: C.cinza,
                        fontSize: 15,
                        lineHeight: 1,
                        padding: "3px 5px",
                      }}
                    >
                      ×
                    </button>
                  </td>
                )}
              </tr>
            );
          })}

          {/* linha sempre vazia no fim — digitar nela cria o registro */}
          {aoCriar && !somenteLeitura && (
            <tr style={{ borderTop: `2px solid ${C.bordaSuave}`, background: C.campo }}>
              {colunas.map((coluna) => (
                <td key={coluna.chave} style={{ padding: "3px 4px" }}>
                  {coluna.editar &&
                    (coluna.tipo === "opcoes" ? (
                      <select
                        value={nova[coluna.chave] ?? ""}
                        onChange={(e) => setNova({ ...nova, [coluna.chave]: e.target.value })}
                        style={{
                          ...celulaBase,
                          cursor: "pointer",
                          background: "#fff",
                          borderColor: C.borda,
                        }}
                      >
                        <option value=""></option>
                        {(coluna.opcoes ?? []).map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        value={nova[coluna.chave] ?? ""}
                        placeholder={obrigatorios.includes(coluna.chave) ? "obrigatório" : ""}
                        onChange={(e) => setNova({ ...nova, [coluna.chave]: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            criar();
                          }
                        }}
                        onPaste={(e) => colar(e, coluna.chave, linhas.length)}
                        style={{
                          ...celulaBase,
                          background: "#fff",
                          borderColor: C.borda,
                          textAlign: (coluna.alinhar ??
                            (coluna.tipo === "numero" ? "right" : "left")) as "left" | "right",
                          fontFamily:
                            coluna.tipo === "numero" || coluna.tipo === "data" ? mono : "inherit",
                        }}
                      />
                    ))}
                </td>
              ))}
              {aoExcluir && (
                <td style={{ padding: "3px 6px", textAlign: "center" }}>
                  <button
                    onClick={criar}
                    disabled={!podeCriar}
                    title="Adicionar linha (Enter)"
                    style={{
                      border: "none",
                      background: "transparent",
                      cursor: podeCriar ? "pointer" : "not-allowed",
                      color: podeCriar ? C.verde : "#CFC8BE",
                      fontSize: 16,
                      lineHeight: 1,
                      padding: "3px 5px",
                      fontWeight: 700,
                    }}
                  >
                    +
                  </button>
                </td>
              )}
            </tr>
          )}
        </tbody>

        {temTotal && (
          <tfoot>
            <tr style={{ borderTop: `2px solid ${C.borda}`, background: C.campo }}>
              {colunas.map((c, i) => (
                <td
                  key={c.chave}
                  style={{
                    padding: "10px 10px",
                    fontWeight: 700,
                    fontFamily: mono,
                    textAlign: c.alinhar ?? (c.tipo === "numero" ? "right" : "left"),
                    position: "sticky",
                    bottom: 0,
                    background: C.campo,
                  }}
                >
                  {i === 0
                    ? `${linhas.length} linhas`
                    : totais[i] !== null
                      ? fmtNum(totais[i], c.decimais ?? 2)
                      : ""}
                </td>
              ))}
              {aoExcluir && !somenteLeitura && (
                <td style={{ position: "sticky", bottom: 0, background: C.campo }} />
              )}
            </tr>
          </tfoot>
        )}
      </table>

      {linhas.length === 0 && (
        <div style={{ padding: 26, textAlign: "center", color: C.cinza, fontSize: 12.5 }}>
          {vazio}
        </div>
      )}
    </div>
  );
}

/** Faixa de ajuda com os atalhos — mesma linguagem em todas as abas. */
export function AjudaGrade({ extra }: { extra?: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 14,
        padding: "9px 18px",
        borderTop: `1px solid ${C.bordaSuave}`,
        fontSize: 11,
        color: C.cinza,
      }}
    >
      <span>
        <b style={{ color: C.cinzaEscuro }}>Enter</b> desce ·{" "}
        <b style={{ color: C.cinzaEscuro }}>Tab</b> anda na linha ·{" "}
        <b style={{ color: C.cinzaEscuro }}>setas</b> navegam
      </span>
      <span>
        <b style={{ color: C.cinzaEscuro }}>Esc</b> desfaz a célula
      </span>
      <span>Sair da célula grava</span>
      <span>
        <b style={{ color: C.cinzaEscuro }}>Ctrl+V</b> cola um bloco do Excel
      </span>
      {extra && <span>{extra}</span>}
    </div>
  );
}
