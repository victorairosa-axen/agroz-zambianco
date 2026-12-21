// Grade editável no estilo planilha, usada pelas abas de Produção.
//
// O que faz dela uma planilha, e não um formulário:
//   * a célula vira campo ao receber foco — não há "modo de edição";
//   * Enter desce, Shift+Enter sobe, Tab anda na linha, setas navegam;
//   * sair da célula grava; Esc desfaz o que estava sendo digitado;
//   * a última linha é sempre vazia: digitar nela cria o registro;
//   * colar um bloco copiado do Excel preenche várias linhas de uma vez;
//   * com `sugerir`, as colunas de texto abrem uma lista do que já foi usado
//     (Tab aceita e anda, ↑↓ escolhem, Enter aceita, Esc fecha); sem sugestão,
//     as teclas fazem o mesmo de sempre.
//
// Redesign (onda 5): só a aparência mudou. Cada célula mostra o próprio estado de gravação
// (girando, check que some, ou erro que fica) e a linha ganha cor pela situação.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Check, Plus, X } from "lucide-react";
import { MOLA_RAPIDA, MOLA_SUAVE, SAIDA, escalonar } from "@/visual/movimento";
import {
  marcarCelula,
  resultadoGravacao,
  type EstadoCelula,
  type MapaCelulas,
} from "./estadoCelula";
import {
  acaoDaTecla,
  itemAceito,
  moverDestaque,
  soVazios,
  trechoDestacado,
  type Sugestao,
} from "@/lib/producao/sugestoes";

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

/** Situação que pinta a célula ou a linha: âmbar pede atenção, vermelho é problema. */
export type TomSituacao = "warn" | "error" | "ok";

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
  /** Cor do texto da célula pela situação (ex.: umidade alta, divergência). Só visual. */
  tom?: (linha: T) => TomSituacao | undefined;
}

interface Props<T> {
  colunas: Coluna<T>[];
  linhas: T[];
  chaveLinha: (linha: T) => string;
  /** Grava uma célula. Recebe o texto cru digitado. Devolver false marca a célula com erro. */
  aoEditar: (linha: T, chave: string, texto: string) => Promise<void | boolean>;
  /** Cria a partir da linha vazia do rodapé. Devolver false cancela a limpeza. */
  aoCriar?: (valores: Record<string, string>) => Promise<boolean | void>;
  /** Campos sem os quais a linha nova não pode ser criada. */
  obrigatorios?: string[];
  aoExcluir?: (linha: T) => Promise<void>;
  /** Colagem de bloco: matriz de textos a partir da coluna/linha em foco. */
  aoColar?: (matriz: string[][], colunaInicial: string, indiceLinha: number) => Promise<void>;
  corLinha?: (linha: T) => string | undefined;
  /** Situação da linha inteira: fundo suave e filete à esquerda na cor do tom. */
  situacao?: (linha: T) => { tom: TomSituacao; dica: string } | undefined;
  aoClicarLinha?: (linha: T) => void;
  vazio?: string;
  alturaMax?: number;
  somenteLeitura?: boolean;
  /** Autocompletar das colunas de texto: o que sugerir para o texto digitado.
   *  Lista vazia = sem lista, e as teclas seguem como sempre. Filtra na hora,
   *  sem consulta por tecla (a referência já está carregada). */
  sugerir?: (chave: string, texto: string) => Sugestao[];
  /** Ao aceitar uma sugestão: valores para outras células da mesma linha
   *  (ex.: o último uso do produto). A grade só preenche as que estão vazias.
   *  `atuais` traz o que a linha já tem na tela (ex.: o fornecedor digitado). */
  aoAceitarSugestao?: (
    chave: string,
    valor: string,
    atuais: Record<string, string>,
  ) => { valores: Record<string, string>; origem: string } | undefined;
}

/** Lista de sugestões aberta sob uma célula. */
interface ListaAberta {
  /** `${idLinha}:${chave}`, ou `nova:${chave}` na linha vazia do rodapé */
  celula: string;
  idLinha: string | null;
  chave: string;
  itens: Sugestao[];
  digitado: string;
  ativo: number;
  caixa: { left: number; top: number; bottom: number; width: number };
}

const caixaDe = (campo: HTMLElement) => {
  const r = campo.getBoundingClientRect();
  return { left: r.left, top: r.top, bottom: r.bottom, width: r.width };
};

/** Marca discreta da célula preenchida pelo último uso: azul com sublinhado pontilhado. */
const estiloSugerido: React.CSSProperties = {
  color: C.azul,
  textDecoration: "underline dotted",
  textDecorationColor: "color-mix(in oklab, #2C5F8A 55%, transparent)",
  textUnderlineOffset: 3,
};

// ---------- estilos ----------

const COR_TOM: Record<TomSituacao, string> = {
  warn: "var(--warn)",
  error: "var(--error)",
  ok: "var(--ok)",
};
const FUNDO_TOM: Record<TomSituacao, string> = {
  warn: "color-mix(in oklab, var(--warn-soft) 55%, transparent)",
  error: "color-mix(in oklab, var(--error-soft) 60%, transparent)",
  ok: "color-mix(in oklab, var(--ok-soft) 55%, transparent)",
};
const FUNDO_ESTADO: Record<EstadoCelula, string> = {
  salvando: "rgba(61, 122, 79, 0.07)",
  salvo: "rgba(47, 111, 78, 0.05)",
  erro: "var(--error-soft)",
};
/** Largura mínima da coluna: a grade rola de lado antes de cortar datas e valores. */
function larguraMinima(c: { tipo?: TipoColuna | undefined; largura?: number | undefined }) {
  if (c.tipo === "data") return 96;
  const fator = c.tipo === "numero" || c.tipo === "opcoes" ? 0.75 : 0.7;
  return Math.round((c.largura ?? 100) * fator);
}
/** Só as primeiras linhas entram com movimento; o resto da tabela aparece pronto. */
const LINHAS_ANIMADAS = 30;

const th: React.CSSProperties = {
  textAlign: "left",
  padding: "10px 10px",
  fontSize: 10,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "var(--ink-3)",
  fontWeight: 650,
  whiteSpace: "nowrap",
  background: "var(--surface-sunk)",
  position: "sticky",
  top: 0,
  zIndex: 2,
  borderBottom: "1px solid var(--border)",
};

const celulaBase: React.CSSProperties = {
  width: "100%",
  border: "1px solid transparent",
  borderRadius: 7,
  padding: "5px 7px",
  fontSize: 12.5,
  color: C.tinta,
  background: "transparent",
  outline: "none",
  fontFamily: "inherit",
  transition:
    "background-color .14s ease-out, border-color .14s ease-out, box-shadow .14s ease-out",
};

/** Marca de gravação no canto da célula: girando, check que se desenha, ou alerta. */
function MarcaGravacao({ estado }: { estado: EstadoCelula | undefined }) {
  return (
    <AnimatePresence initial={false}>
      {estado ? (
        <motion.span
          key={estado}
          role={estado === "erro" ? "img" : undefined}
          aria-label={estado === "erro" ? "Não gravou" : undefined}
          title={
            estado === "erro"
              ? "Não gravou: veja o aviso e digite de novo"
              : estado === "salvo"
                ? "Gravado"
                : "Gravando…"
          }
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1, transition: MOLA_RAPIDA }}
          exit={{ opacity: 0, scale: 0.6, transition: SAIDA }}
          style={{
            position: "absolute",
            top: 2,
            right: 2,
            width: 14,
            height: 14,
            display: "grid",
            placeItems: "center",
            pointerEvents: estado === "erro" ? "auto" : "none",
            color:
              estado === "erro"
                ? "var(--error)"
                : estado === "salvo"
                  ? "var(--ok)"
                  : "var(--accent)",
          }}
        >
          {estado === "salvando" ? (
            <span
              aria-hidden
              className="btn-giro"
              style={{ width: 9, height: 9, borderWidth: 1.6 }}
            />
          ) : estado === "salvo" ? (
            <Check size={12} strokeWidth={3} aria-hidden />
          ) : (
            <AlertCircle size={12} strokeWidth={2.4} aria-hidden />
          )}
        </motion.span>
      ) : null}
    </AnimatePresence>
  );
}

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
  situacao,
  aoClicarLinha,
  vazio = "Nenhum lançamento ainda.",
  alturaMax = 560,
  somenteLeitura = false,
  sugerir,
  aoAceitarSugestao,
}: Props<T>) {
  const [nova, setNova] = useState<Record<string, string>>({});
  const [celulas, setCelulas] = useState<MapaCelulas>({});
  const vez = useRef(0);
  const corpoRef = useRef<HTMLTableSectionElement>(null);

  const editaveis = useMemo(() => colunas.filter((c) => c.editar), [colunas]);
  const numericas = useMemo(
    () => new Set(editaveis.filter((c) => c.tipo === "numero").map((c) => c.chave)),
    [editaveis],
  );

  // ---------- autocompletar ----------
  const [lista, setLista] = useState<ListaAberta | null>(null);
  /** células preenchidas pela sugestão → de onde veio (nome do produto) */
  const [sugeridos, setSugeridos] = useState<Record<string, string>>({});
  const campoLista = useRef<HTMLInputElement | null>(null);
  const idLista = useId();
  const listaAberta = lista !== null;

  // a lista acompanha a célula quando a página ou a grade rolam
  useEffect(() => {
    if (!listaAberta) return;
    const seguir = () => {
      const campo = campoLista.current;
      if (campo) setLista((l) => (l ? { ...l, caixa: caixaDe(campo) } : l));
    };
    window.addEventListener("scroll", seguir, true);
    window.addEventListener("resize", seguir);
    return () => {
      window.removeEventListener("scroll", seguir, true);
      window.removeEventListener("resize", seguir);
    };
  }, [listaAberta]);

  /** Abre (ou fecha) a lista conforme o texto do campo. */
  function atualizarLista(campo: HTMLInputElement, chave: string, idLinha: string | null) {
    const celula = `${idLinha ?? "nova"}:${chave}`;
    const itens = sugerir?.(chave, campo.value) ?? [];
    if (!itens.length) {
      setLista((l) => (l ? null : l));
      return;
    }
    campoLista.current = campo;
    setLista({
      celula,
      idLinha,
      chave,
      itens,
      digitado: campo.value,
      ativo: 0,
      caixa: caixaDe(campo),
    });
  }

  function fecharLista(celula: string) {
    setLista((l) => (l?.celula === celula ? null : l));
  }

  function tirarSugerido(celula: string) {
    setSugeridos((s) => {
      if (!(celula in s)) return s;
      const { [celula]: _, ...resto } = s;
      return resto;
    });
  }

  /** Preenche as células vazias de uma linha gravada com o último uso do que
   *  foi aceito. O que a pessoa já digitou fica como está. */
  function preencherLinha(linha: T, li: number, chave: string, valor: string) {
    const id = chaveLinha(linha);
    const atuais: Record<string, string> = {};
    const campos: Record<string, HTMLInputElement | undefined> = {};
    editaveis.forEach((c, ci) => {
      const campo = corpoRef.current?.querySelector<HTMLInputElement>(
        `input[data-l="${li}"][data-c="${ci}"]`,
      );
      campos[c.chave] = campo ?? undefined;
      atuais[c.chave] = campo ? campo.value : (c.editar?.(linha) ?? "");
    });
    const proposta = aoAceitarSugestao?.(chave, valor, atuais);
    if (!proposta) return;
    const fica = soVazios(atuais, proposta.valores, numericas);
    if (!Object.keys(fica).length) return;
    for (const [k, v] of Object.entries(fica)) {
      const campo = campos[k];
      if (campo) campo.value = v;
    }
    setSugeridos((s) => ({
      ...s,
      ...Object.fromEntries(Object.keys(fica).map((k) => [`${id}:${k}`, proposta.origem])),
    }));
    // grava depois que o Tab levou o foco: a célula que recebeu o foco grava no
    // próprio blur (assim a pessoa ainda pode trocar o valor ou desfazer com Esc)
    setTimeout(async () => {
      for (const [k, v] of Object.entries(fica)) {
        const campo = campos[k];
        if (campo && campo === document.activeElement) continue;
        const coluna = editaveis.find((c) => c.chave === k);
        if (!coluna) continue;
        try {
          await gravar(linha, coluna, v, coluna.editar?.(linha) ?? "");
        } catch {
          // a célula já ficou marcada com erro; segue para as outras
        }
      }
    }, 0);
  }

  /** Linha vazia do rodapé: aceita o valor e preenche o que estiver vazio. */
  function preencherNova(chave: string, valor: string) {
    const prox = { ...nova, [chave]: valor };
    const proposta = aoAceitarSugestao?.(chave, valor, prox);
    const fica = proposta ? soVazios(prox, proposta.valores, numericas) : {};
    setNova({ ...prox, ...fica });
    setSugeridos((s) => {
      const { [`nova:${chave}`]: _, ...resto } = s;
      return {
        ...resto,
        ...Object.fromEntries(Object.keys(fica).map((k) => [`nova:${k}`, proposta!.origem])),
      };
    });
  }

  /** Aceita uma sugestão na célula da lista aberta. */
  function aceitarSugestao(valor: string) {
    const l = lista;
    if (!l) return;
    setLista(null);
    if (l.idLinha === null) {
      preencherNova(l.chave, valor);
      return;
    }
    const li = linhas.findIndex((x) => chaveLinha(x) === l.idLinha);
    const linha = linhas[li];
    if (!linha) return;
    if (campoLista.current) campoLista.current.value = valor;
    tirarSugerido(l.celula);
    preencherLinha(linha, li, l.chave, valor);
  }

  /** Tecla com a lista aberta nesta célula. Devolve true quando a lista usou a tecla. */
  function teclaNaLista(e: React.KeyboardEvent<HTMLElement>, celula: string): boolean {
    if (!lista || lista.celula !== celula) return false;
    const acao = acaoDaTecla(e.key, e.shiftKey, lista.itens.length);
    if (!acao) return false;
    if (acao === "descer" || acao === "subir") {
      e.preventDefault();
      const ativo = moverDestaque(lista.ativo, lista.itens.length, acao === "descer" ? 1 : -1);
      setLista({ ...lista, ativo });
      return true;
    }
    if (acao === "fechar") {
      // fecha sem apagar o que foi digitado; um segundo Esc desfaz a célula, como sempre
      e.preventDefault();
      setLista(null);
      return true;
    }
    const item = itemAceito(lista.itens, lista.ativo);
    // Enter aceita e fica; Tab aceita e segue a ordem normal de foco (sem preventDefault)
    if (acao === "aceitar") e.preventDefault();
    if (item) aceitarSugestao(item.valor);
    return true;
  }

  /** Atributos do campo que tem lista (leitores de tela e teclado). */
  const ariaLista = (celula: string) =>
    sugerir
      ? {
          role: "combobox" as const,
          "aria-autocomplete": "list" as const,
          "aria-expanded": lista?.celula === celula,
          "aria-controls": lista?.celula === celula ? idLista : undefined,
          "aria-activedescendant":
            lista?.celula === celula ? `${idLista}-${lista.ativo}` : undefined,
        }
      : {};

  /** Move o foco pela grade. O blur da célula atual grava sozinho. */
  const mover = useCallback((li: number, ci: number) => {
    const alvo = corpoRef.current?.querySelector<HTMLElement>(`[data-l="${li}"][data-c="${ci}"]`);
    alvo?.focus();
    if (alvo instanceof HTMLInputElement) alvo.select();
  }, []);

  function teclado(
    e: React.KeyboardEvent<HTMLElement>,
    li: number,
    ci: number,
    original: string,
    celula: string,
  ) {
    if (teclaNaLista(e, celula)) return;
    const campo = e.currentTarget as HTMLInputElement;
    if (e.key === "Escape") {
      tirarSugerido(celula);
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
    const n = ++vez.current;
    setCelulas((m) => marcarCelula(m, id, { tipo: "inicio", vez: n }));
    let r: void | boolean;
    try {
      r = await aoEditar(linha, coluna.chave, texto);
    } catch (e) {
      setCelulas((m) => marcarCelula(m, id, { tipo: "falha", vez: n }));
      throw e;
    }
    const tipo = resultadoGravacao(r);
    setCelulas((m) => marcarCelula(m, id, { tipo, vez: n }));
    if (tipo === "ok")
      setTimeout(() => setCelulas((m) => marcarCelula(m, id, { tipo: "apagar", vez: n })), 1400);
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
    corTexto: string,
  ) {
    const chaveCampo = `${chaveDom}:${valor}`; // remonta quando o valor muda no servidor
    const celula = `${chaveDom}:${coluna.chave}`;
    const origem = sugeridos[celula];
    const comum = {
      "data-l": li,
      "data-c": ci,
      defaultValue: valor,
      onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => teclado(e, li, ci, valor, celula),
      onPaste: (e: React.ClipboardEvent) => colar(e, coluna.chave, li),
      style: {
        ...celulaBase,
        color: corTexto,
        fontWeight: corTexto === C.tinta ? undefined : 600,
        textAlign: (coluna.alinhar ?? (coluna.tipo === "numero" ? "right" : "left")) as
          "left" | "right",
        fontFamily: coluna.tipo === "numero" || coluna.tipo === "data" ? mono : "inherit",
        ...(origem ? estiloSugerido : null),
      },
    };
    const comLista = !!sugerir && (coluna.tipo ?? "texto") === "texto";

    const aoFocar = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
      e.currentTarget.style.background = "#fff";
      e.currentTarget.style.borderColor = C.verde;
      e.currentTarget.style.boxShadow = "0 0 0 3px var(--accent-soft)";
    };
    const aoSair = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
      e.currentTarget.style.background = "transparent";
      e.currentTarget.style.borderColor = "transparent";
      e.currentTarget.style.boxShadow = "none";
    };

    if (coluna.tipo === "opcoes") {
      return (
        <select
          key={chaveCampo}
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
        key={chaveCampo}
        {...comum}
        {...(comLista ? ariaLista(celula) : null)}
        title={origem ? `Sugerido pelo último uso de ${origem}. Confira.` : undefined}
        onChange={(e) => {
          // a pessoa mexeu: o valor deixa de ser sugestão
          if (origem) tirarSugerido(celula);
          if (comLista) atualizarLista(e.currentTarget, coluna.chave, chaveDom);
        }}
        onFocus={aoFocar}
        onBlur={(e) => {
          fecharLista(celula);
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
    if (ok !== false) {
      setNova({});
      setSugeridos((s) =>
        Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith("nova:"))),
      );
    }
  }

  const campoNovo: React.CSSProperties = {
    ...celulaBase,
    background: "#fff",
    borderColor: "var(--border-strong)",
    borderStyle: "dashed",
  };

  return (
    <div style={{ maxHeight: alturaMax, overflow: "auto" }}>
      <table
        style={{
          width: "100%",
          minWidth: 720,
          fontSize: 12.5,
          borderCollapse: "collapse",
        }}
      >
        <thead>
          <tr>
            {colunas.map((c) => (
              <th
                key={c.chave}
                style={{
                  ...th,
                  width: c.largura,
                  minWidth: larguraMinima(c),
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
            const sit = situacao?.(linha);
            return (
              <motion.tr
                key={id}
                className="tab-linha"
                title={sit?.dica}
                initial={li < LINHAS_ANIMADAS ? { opacity: 0, y: 6 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  ...MOLA_SUAVE,
                  delay: escalonar(Math.min(li, LINHAS_ANIMADAS), 0.016, 0),
                }}
                style={{
                  borderTop: "1px solid var(--sup-linha, #F1EDE6)",
                  background: sit ? FUNDO_TOM[sit.tom] : corLinha?.(linha),
                }}
              >
                {colunas.map((coluna, ci) => {
                  const editavel = coluna.editar && !somenteLeitura;
                  const valor = coluna.editar?.(linha) ?? "";
                  const texto = coluna.exibir?.(linha) ?? valor;
                  const ciEdit = editaveis.indexOf(coluna);
                  const tom = coluna.tom?.(linha);
                  const estado = celulas[`${id}:${coluna.chave}`]?.estado;
                  return (
                    <td
                      key={coluna.chave}
                      title={coluna.dica?.(linha)}
                      onClick={editavel ? undefined : () => aoClicarLinha?.(linha)}
                      style={{
                        position: "relative",
                        padding: editavel ? "3px 4px" : "9px 10px",
                        textAlign: coluna.alinhar ?? (coluna.tipo === "numero" ? "right" : "left"),
                        fontFamily:
                          coluna.tipo === "numero" || coluna.tipo === "data" ? mono : "inherit",
                        color: tom ? COR_TOM[tom] : editavel ? C.tinta : C.cinzaEscuro,
                        fontWeight: tom ? 600 : undefined,
                        cursor: editavel ? "text" : aoClicarLinha ? "pointer" : "default",
                        background: estado ? FUNDO_ESTADO[estado] : undefined,
                        boxShadow:
                          ci === 0 && sit ? `inset 3px 0 0 ${COR_TOM[sit.tom]}` : undefined,
                        transition: "background-color .3s ease-out",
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
                            tom ? COR_TOM[tom] : C.tinta,
                          )
                        : texto}
                      <MarcaGravacao estado={estado} />
                    </td>
                  );
                })}
                {aoExcluir && !somenteLeitura && (
                  <td style={{ padding: "3px 6px", textAlign: "center" }}>
                    <button
                      onClick={() => aoExcluir(linha)}
                      title="Excluir linha"
                      aria-label="Excluir linha"
                      className="inline-grid size-6 cursor-pointer place-items-center rounded-md text-ink-4 transition-colors hover:bg-error-soft hover:text-error"
                    >
                      <X size={14} strokeWidth={2.2} aria-hidden />
                    </button>
                  </td>
                )}
              </motion.tr>
            );
          })}

          {/* linha sempre vazia no fim — digitar nela cria o registro */}
          {aoCriar && !somenteLeitura && (
            <tr
              style={{
                borderTop: "1px solid var(--border)",
                background: "var(--surface-sunk)",
              }}
            >
              {colunas.map((coluna) => (
                <td key={coluna.chave} style={{ padding: "5px 4px" }}>
                  {coluna.editar &&
                    (coluna.tipo === "opcoes" ? (
                      <select
                        value={nova[coluna.chave] ?? ""}
                        onChange={(e) => setNova({ ...nova, [coluna.chave]: e.target.value })}
                        style={{ ...campoNovo, cursor: "pointer" }}
                      >
                        <option value=""></option>
                        {(coluna.opcoes ?? []).map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    ) : (
                      (() => {
                        const celula = `nova:${coluna.chave}`;
                        const origem = sugeridos[celula];
                        const comLista = !!sugerir && (coluna.tipo ?? "texto") === "texto";
                        return (
                          <input
                            value={nova[coluna.chave] ?? ""}
                            placeholder={obrigatorios.includes(coluna.chave) ? "obrigatório" : ""}
                            {...(comLista ? ariaLista(celula) : null)}
                            title={
                              origem ? `Sugerido pelo último uso de ${origem}. Confira.` : undefined
                            }
                            onChange={(e) => {
                              setNova({ ...nova, [coluna.chave]: e.target.value });
                              if (origem) tirarSugerido(celula);
                              if (comLista) atualizarLista(e.currentTarget, coluna.chave, null);
                            }}
                            onKeyDown={(e) => {
                              if (teclaNaLista(e, celula)) return;
                              if (e.key === "Enter") {
                                e.preventDefault();
                                criar();
                              }
                            }}
                            onBlur={() => fecharLista(celula)}
                            onPaste={(e) => colar(e, coluna.chave, linhas.length)}
                            style={{
                              ...campoNovo,
                              textAlign: (coluna.alinhar ??
                                (coluna.tipo === "numero" ? "right" : "left")) as "left" | "right",
                              fontFamily:
                                coluna.tipo === "numero" || coluna.tipo === "data"
                                  ? mono
                                  : "inherit",
                              ...(origem ? estiloSugerido : null),
                            }}
                          />
                        );
                      })()
                    ))}
                </td>
              ))}
              {aoExcluir && (
                <td style={{ padding: "3px 6px", textAlign: "center" }}>
                  <button
                    onClick={criar}
                    disabled={!podeCriar}
                    title="Adicionar linha (Enter)"
                    aria-label="Adicionar linha"
                    className={`inline-grid size-6 place-items-center rounded-md transition-colors ${
                      podeCriar
                        ? "cursor-pointer bg-accent text-white hover:brightness-95"
                        : "cursor-not-allowed text-ink-4"
                    }`}
                  >
                    <Plus size={14} strokeWidth={2.6} aria-hidden />
                  </button>
                </td>
              )}
            </tr>
          )}
        </tbody>

        {temTotal && (
          <tfoot>
            <tr style={{ borderTop: "1px solid var(--border-strong)" }}>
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
                    background: "var(--surface-sunk)",
                    color: i === 0 ? "var(--ink-3)" : C.tinta,
                    whiteSpace: "nowrap",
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
                <td style={{ position: "sticky", bottom: 0, background: "var(--surface-sunk)" }} />
              )}
            </tr>
          </tfoot>
        )}
      </table>

      {linhas.length === 0 && <div className="vazio texto-pequeno text-ink-3">{vazio}</div>}

      {lista &&
        typeof document !== "undefined" &&
        createPortal(
          <ListaSugestoes
            id={idLista}
            lista={lista}
            aoDestacar={(ativo) => setLista((l) => (l ? { ...l, ativo } : l))}
            aoEscolher={aceitarSugestao}
          />,
          document.body,
        )}
    </div>
  );
}

/** Lista de sugestões presa à célula em foco. Fica no body (posição fixa) para
 *  não ser cortada pela rolagem da grade; abre para cima quando falta espaço. */
function ListaSugestoes({
  id,
  lista,
  aoDestacar,
  aoEscolher,
}: {
  id: string;
  lista: ListaAberta;
  aoDestacar: (ativo: number) => void;
  aoEscolher: (valor: string) => void;
}) {
  const { caixa } = lista;
  const largura = Math.max(caixa.width, 260);
  const telaL = typeof window === "undefined" ? 1024 : window.innerWidth;
  const telaA = typeof window === "undefined" ? 768 : window.innerHeight;
  const left = Math.max(8, Math.min(caixa.left, telaL - largura - 8));
  const abaixo = telaA - caixa.bottom;
  const paraCima = abaixo < 220 && caixa.top > abaixo;
  return (
    <motion.ul
      id={id}
      role="listbox"
      aria-label="Sugestões do que já foi usado"
      // clicar na borda ou no rodapé da lista não tira o foco da célula
      onMouseDown={(e) => e.preventDefault()}
      initial={{ opacity: 0, y: paraCima ? 4 : -4 }}
      animate={{ opacity: 1, y: 0, transition: MOLA_RAPIDA }}
      style={{
        position: "fixed",
        left,
        width: largura,
        maxWidth: telaL - 16,
        ...(paraCima ? { bottom: telaA - caixa.top + 4 } : { top: caixa.bottom + 4 }),
        zIndex: 60,
        margin: 0,
        padding: 4,
        listStyle: "none",
        background: "#fff",
        border: "1px solid var(--border-strong)",
        borderRadius: 10,
        boxShadow: "0 10px 28px rgba(28, 25, 23, 0.14), 0 2px 6px rgba(28, 25, 23, 0.06)",
        maxHeight: Math.max(160, (paraCima ? caixa.top : abaixo) - 16),
        overflowY: "auto",
        fontSize: 12.5,
      }}
    >
      {lista.itens.map((s, i) => {
        const [antes, trecho, depois] = trechoDestacado(s.valor, lista.digitado);
        const ativo = i === lista.ativo;
        return (
          <li
            key={s.valor}
            id={`${id}-${i}`}
            role="option"
            aria-selected={ativo}
            // mousedown e não click: o campo não perde o foco (vale para toque também)
            onMouseDown={(e) => {
              e.preventDefault();
              aoEscolher(s.valor);
            }}
            onMouseEnter={() => aoDestacar(i)}
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 10,
              padding: "7px 9px",
              borderRadius: 7,
              cursor: "pointer",
              background: ativo ? C.foco : "transparent",
              color: C.tinta,
            }}
          >
            <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {antes}
              <strong style={{ fontWeight: 700 }}>{trecho}</strong>
              {depois}
            </span>
            {s.detalhe && (
              <span
                style={{
                  marginLeft: "auto",
                  flexShrink: 0,
                  fontSize: 11,
                  color: "var(--ink-3)",
                  whiteSpace: "nowrap",
                }}
              >
                {s.detalhe}
              </span>
            )}
          </li>
        );
      })}
      <li
        aria-hidden
        style={{
          padding: "6px 9px 3px",
          fontSize: 10.5,
          color: "var(--ink-3)",
          borderTop: "1px solid var(--sup-linha, #F1EDE6)",
          marginTop: 2,
        }}
      >
        Tab aceita · ↑↓ escolhem · Esc fecha
      </li>
    </motion.ul>
  );
}

/** Tecla no texto de ajuda. */
function Tecla({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="mr-1 inline-grid h-[18px] min-w-[18px] place-items-center rounded-[5px] border border-border-strong bg-surface px-1 font-display text-[10.5px] font-semibold text-ink-2 shadow-[0_1px_0_var(--border-strong)]">
      {children}
    </kbd>
  );
}

/** Faixa de ajuda com os atalhos — mesma linguagem em todas as abas. */
export function AjudaGrade({ extra, sugestoes }: { extra?: string; sugestoes?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--sup-linha)] px-[18px] py-2.5 text-[11px] text-ink-3">
      <span>
        <Tecla>Enter</Tecla>desce · <Tecla>Tab</Tecla>anda na linha · <Tecla>setas</Tecla>navegam
      </span>
      <span>
        <Tecla>Esc</Tecla>desfaz a célula
      </span>
      <span>Sair da célula grava</span>
      <span>
        <Tecla>Ctrl+V</Tecla>cola um bloco do Excel
      </span>
      {sugestoes && (
        <span>
          Na lista de sugestões: <Tecla>Tab</Tecla>aceita · <Tecla>↑↓</Tecla>escolhem ·{" "}
          <Tecla>Esc</Tecla>fecha · <span style={estiloSugerido}>azul pontilhado</span> = veio do
          último uso do produto
        </span>
      )}
      {extra && <span className="text-ink-2">{extra}</span>}
    </div>
  );
}
