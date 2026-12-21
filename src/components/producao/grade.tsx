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
//     as teclas fazem o mesmo de sempre;
//   * o valor que o sistema preencheu fica marcado até a pessoa digitar ou escolher
//     outro; com `opcoesDaCelula`, entrar nele oferece os últimos valores.
//
// Redesign (onda 5): só a aparência mudou. Cada célula mostra o próprio estado de gravação
// (girando, check que some, ou erro que fica) e a linha ganha cor pela situação.

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Check, Lightbulb, Plus, X } from "lucide-react";
import { MOLA_RAPIDA, MOLA_SUAVE, SAIDA, escalonar } from "@/visual/movimento";
import {
  marcarCelula,
  resultadoGravacao,
  type EstadoCelula,
  type MapaCelulas,
} from "./estadoCelula";
import {
  acaoDaTecla,
  celulaVazia,
  itemAceito,
  moverDestaque,
  trechoDestacado,
  type Sugestao,
} from "@/lib/producao/sugestoes";
import {
  baseDaConta,
  aindaVale,
  faltaGravar,
  refazerSugestoes,
  type Dependente,
  type Marca,
  type Proposta,
} from "@/lib/producao/marcas";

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
  /** O que o valor de uma coluna propõe para outras células da mesma linha (o último
   *  uso do produto). Ao aceitar da lista, a grade preenche as que estão vazias; se
   *  o valor mudar depois, refaz as que ainda são sugestão. `undefined` = a coluna
   *  não propõe nada. */
  aoAceitarSugestao?: (chave: string, valor: string) => Proposta | undefined;
  /** Outros valores para escolher ao entrar numa célula sugerida (últimos preços do
   *  produto). `atuais` traz o que a linha tem na tela. */
  opcoesDaCelula?: (chave: string, atuais: Record<string, string>) => Sugestao[];
  /** Célula sugerida a partir de outras (vencimento: produto + fornecedor). Preenche
   *  ao aceitar o produto e é refeita quando um deles muda, só enquanto a pessoa
   *  não tiver digitado nela. */
  dependente?: Dependente;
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
  /** abriu sozinha ao entrar na célula, com os últimos valores */
  opcoes?: boolean;
  /** a pessoa ainda não mexeu na lista: Tab só segue, sem escolher */
  passiva?: boolean;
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

/** Célula sugerida que diz de onde veio (preço e vencimento): contorno tracejado. O
 *  texto embaixo repete a informação, para não depender só da cor. */
const estiloSugeridoComOrigem: React.CSSProperties = {
  color: C.azul,
  outline: `1px dashed ${C.azul}`,
  outlineOffset: -1,
};
const estiloDaMarca = (marca: Marca | undefined) =>
  marca ? (marca.detalhe ? estiloSugeridoComOrigem : estiloSugerido) : null;

const dicaSugestao = (marca: Marca | undefined) =>
  marca
    ? `Sugerido pelo último uso de ${marca.origem}${marca.aviso ? `, mas ${marca.aviso}` : ""}. Você pode alterar.`
    : undefined;

/** Texto sob a célula sugerida: que é sugestão, de onde veio e se já passou. */
export function NotaSugestao({
  id,
  detalhe,
  aviso,
}: {
  id?: string;
  detalhe?: string | undefined;
  aviso?: string | undefined;
}) {
  if (!detalhe && !aviso) return null;
  return (
    <span
      id={id}
      className="block px-1.5 pb-0.5 pt-1 text-left font-sans texto-micro max-sm:texto-mini"
      style={{ whiteSpace: "normal", lineHeight: 1.3, fontWeight: 400 }}
    >
      {detalhe && (
        <>
          <span className="block font-semibold" style={{ color: C.azul }}>
            <Lightbulb size={11} strokeWidth={2.4} className="mr-0.5 inline" aria-hidden />
            sugerido, pode alterar
          </span>
          <span className="block text-ink-3">{detalhe}</span>
        </>
      )}
      {aviso && (
        <span className="block font-semibold" style={{ color: C.ambar }}>
          {aviso}
        </span>
      )}
    </span>
  );
}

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
  opcoesDaCelula,
  dependente,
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
  /** células preenchidas pela sugestão (ver lib/producao/marcas) */
  const [sugeridos, setSugeridos] = useState<Record<string, Marca>>({});
  const marcas = useRef<Record<string, Marca>>({});
  /** gravações de sugestão: uma depois da outra */
  const fila = useRef<Promise<void>>(Promise.resolve());
  const gravando = useRef(new Map<string, Promise<boolean>>());
  /** última gravação de cada célula: a vez dela e se o banco ficou sem o que está na tela */
  const ultima = useRef(new Map<string, { vez: number; falhou: boolean }>());
  const naTela = useRef(new Set<string>());
  /** sugestões da linha que está sendo criada, para a linha gravada herdar */
  const herdar = useRef<{ antes: Set<string>; marcas: Record<string, Marca> } | null>(null);
  /** campo com o foco (ver o efeito que devolve o foco) */
  const focado = useRef<HTMLElement | null>(null);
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

  // o campo é remontado quando o valor muda no servidor; se a pessoa estava nele, ela
  // continua nele, com o que já tinha digitado
  useLayoutEffect(() => {
    const campo = focado.current;
    if (!campo || campo.isConnected) return;
    focado.current = null;
    const ativo = document.activeElement;
    if (ativo && ativo !== document.body) return;
    const novo = corpoRef.current?.querySelector<HTMLElement>(
      `[data-celula="${campo.dataset["celula"]}"]`,
    );
    if (!novo) return setLista(null);
    if (novo instanceof HTMLInputElement && campo instanceof HTMLInputElement) {
      const digitou = campo.value !== campo.defaultValue;
      if (digitou) novo.value = campo.value;
      novo.focus();
      if (!digitou) novo.select();
    } else novo.focus();
  });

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

  /** Entrou numa célula sugerida: oferece os últimos valores para escolher. */
  function abrirOpcoes(
    campo: HTMLInputElement,
    chave: string,
    idLinha: string | null,
    atuais: () => Record<string, string>,
  ) {
    const celula = `${idLinha ?? "nova"}:${chave}`;
    const marca = marcas.current[celula];
    if (!opcoesDaCelula || !marca?.detalhe || marca.mexida) return;
    const itens = opcoesDaCelula(chave, atuais());
    if (!itens.length) return;
    campoLista.current = campo;
    setLista({
      celula,
      idLinha,
      chave,
      itens,
      digitado: "",
      ativo: Math.max(
        0,
        itens.findIndex((i) => i.valor === campo.value),
      ),
      opcoes: true,
      passiva: true,
      caixa: caixaDe(campo),
    });
  }

  function fecharLista(celula: string) {
    setLista((l) => (l?.celula === celula ? null : l));
  }

  /** Marcas em ref (para as gravações em fila) e em estado (para a tela). */
  function mudarMarcas(f: (m: Record<string, Marca>) => Record<string, Marca>) {
    marcas.current = f(marcas.current);
    setSugeridos(marcas.current);
  }
  function porMarca(celula: string, marca: Marca | undefined) {
    mudarMarcas(({ [celula]: _, ...resto }) => (marca ? { ...resto, [celula]: marca } : resto));
  }

  /** Marcas de uma linha, por coluna. `id` = chave da linha ou "nova". */
  function marcasDa(id: string) {
    const daLinha: Record<string, Marca | undefined> = {};
    for (const c of editaveis) daLinha[c.chave] = marcas.current[`${id}:${c.chave}`];
    return daLinha;
  }

  /** O que a linha tem na tela agora, mesmo o que ainda não foi gravado. */
  function lerLinha(linha: T, li: number) {
    const atuais: Record<string, string> = {};
    const campos: Record<string, HTMLInputElement | undefined> = {};
    editaveis.forEach((c, ci) => {
      const campo = corpoRef.current?.querySelector<HTMLInputElement>(
        `input[data-l="${li}"][data-c="${ci}"]`,
      );
      campos[c.chave] = campo ?? undefined;
      atuais[c.chave] = campo ? campo.value : (c.editar?.(linha) ?? "");
    });
    return { atuais, campos };
  }

  /** O produto ou o fornecedor de que esta sugestão depende não gravou. Ela espera: no
   *  banco, o preço e a data do novo não podem ficar com o antigo. */
  function origemFalhou(id: string, chave: string) {
    const de =
      chave === dependente?.chave
        ? dependente.de
        : editaveis.map((c) => c.chave).filter((k) => aoAceitarSugestao?.(k, ""));
    return de.some((k) => k !== chave && ultima.current.get(`${id}:${k}`)?.falhou);
  }

  /** A linha saiu da tela (outra gleba, outro produtor) com o produto ou o fornecedor sem
   *  gravar e agora voltou, com o que está no banco. As sugestões do que se perdeu voltam
   *  junto, e continuam sendo sugestão. */
  function voltarAoBanco(linha: T, li: number) {
    const id = chaveLinha(linha);
    if (!editaveis.some((c) => origemFalhou(id, c.chave))) return;
    const { campos } = lerLinha(linha, li);
    const noBanco = (k: string) => editaveis.find((c) => c.chave === k)?.editar?.(linha) ?? "";
    const produto = editaveis.find((c) => aoAceitarSugestao?.(c.chave, ""))?.chave;
    for (const { chave } of editaveis) {
      const celula = `${id}:${chave}`;
      ultima.current.delete(celula);
      const m = marcas.current[celula];
      if (!faltaGravar(m)) continue;
      const campo = campos[chave];
      if (campo) campo.value = noBanco(chave);
      const daConta = chave === dependente?.chave;
      const marca = {
        origem: produto ? noBanco(produto) : "",
        valor: m.gravado,
        gravado: m.gravado,
        ...(daConta ? { base: baseDaConta(dependente, noBanco) } : null),
      };
      porMarca(celula, m.gravado ? marca : undefined);
    }
  }

  /** Grava uma sugestão, uma de cada vez e sempre com o valor que vale na hora: se
   *  a pessoa digitou por cima ou a conta foi refeita, o valor antigo não vai.
   *  A célula em foco grava ao sair (a pessoa ainda pode trocar ou desfazer com Esc). */
  function gravarSugestao(linha: T, chave: string, antes?: Promise<boolean>) {
    const celula = `${chaveLinha(linha)}:${chave}`;
    const coluna = editaveis.find((c) => c.chave === chave);
    if (!coluna) return;
    fila.current = fila.current.then(async () => {
      // o fornecedor novo não gravou: o vencimento dele também não vai
      if (antes && !(await antes)) return;
      for (;;) {
        const marca = marcas.current[celula];
        const emFoco = (document.activeElement as HTMLElement | null)?.dataset?.["celula"];
        if (!faltaGravar(marca) || emFoco === celula) return;
        if (origemFalhou(chaveLinha(linha), chave)) return;
        const envio = gravar(linha, coluna, marca.valor, marca.gravado).catch(() => false);
        gravando.current.set(celula, envio);
        const gravou = await envio;
        gravando.current.delete(celula);
        // se não gravou, a célula já ficou marcada com erro
        if (!gravou) return;
        const agora = marcas.current[celula];
        if (agora) porMarca(celula, { ...agora, gravado: marca.valor });
        await new Promise((r) => setTimeout(r, 0));
      }
    });
  }

  /** Uma célula de uma linha gravada mudou: refaz o que ainda é sugestão nela. Ao
   *  aceitar da lista, preenche também as células vazias. */
  function refazerLinha(
    linha: T,
    li: number,
    chave: string,
    { aceitou = false, antes }: { aceitou?: boolean; antes?: Promise<boolean> | undefined } = {},
  ) {
    const id = chaveLinha(linha);
    const { atuais, campos } = lerLinha(linha, li);
    const proposta = aoAceitarSugestao?.(chave, atuais[chave] ?? "");
    const gravado = (k: string) => {
      const v = editaveis.find((c) => c.chave === k)?.editar?.(linha) ?? "";
      return celulaVazia(v, true) ? "" : v;
    };
    const { mudam } = refazerSugestoes({
      marcas: marcasDa(id),
      atuais,
      proposta,
      dependente,
      aceitou: aceitou && proposta ? { gravado, numericas } : undefined,
    });
    for (const [k, m] of Object.entries(mudam)) {
      const campo = campos[k];
      if (m && campo && campo.value !== m.valor) campo.value = m.valor;
      porMarca(`${id}:${k}`, m);
    }
    // Além do que mudou agora, vai o que ficou para trás quando a gravação desta célula
    // falhou: na nova tentativa a sugestão já está refeita na tela e nada "muda".
    const pendentes = dependente?.de.includes(chave)
      ? Object.entries(marcasDa(id)).flatMap(([k, m]) => (faltaGravar(m) ? [k] : []))
      : [];
    const aGravar = new Set([...Object.keys(mudam), ...pendentes]);
    // depois que o Tab levou o foco
    setTimeout(() => aGravar.forEach((k) => gravarSugestao(linha, k, antes)), 0);
  }

  /** Saiu da célula de uma linha gravada. */
  function sairDaCelula(linha: T, li: number, coluna: Coluna<T>, texto: string, original: string) {
    const celula = `${chaveLinha(linha)}:${coluna.chave}`;
    const marca = marcas.current[celula];
    let envio: Promise<boolean> | undefined;
    if (marca && !marca.mexida) gravarSugestao(linha, coluna.chave);
    else {
      if (marca) porMarca(celula, undefined);
      envio = gravar(linha, coluna, texto, original);
    }
    refazerLinha(linha, li, coluna.chave, { antes: envio?.catch(() => false) });
    return envio;
  }

  /** Linha vazia do rodapé: o mesmo de `refazerLinha`. Devolve os valores da linha. */
  function refazerNova(valores: Record<string, string>, chave: string, aceitou = false) {
    const proposta = aoAceitarSugestao?.(chave, valores[chave] ?? "");
    const r = refazerSugestoes({
      marcas: marcasDa("nova"),
      atuais: valores,
      proposta,
      dependente,
      aceitou: aceitou && proposta ? { gravado: () => "", numericas } : undefined,
    });
    if (!Object.keys(r.mudam).length) return valores;
    for (const [k, m] of Object.entries(r.mudam)) porMarca(`nova:${k}`, m);
    return r.valores;
  }

  /** Aceita uma sugestão na célula da lista aberta. */
  function aceitarSugestao(valor: string) {
    const l = lista;
    if (!l) return;
    setLista(null);
    if (l.idLinha === null) {
      porMarca(l.celula, undefined);
      setNova(refazerNova({ ...nova, [l.chave]: valor }, l.chave, true));
      return;
    }
    const li = linhas.findIndex((x) => chaveLinha(x) === l.idLinha);
    const linha = linhas[li];
    if (!linha) return;
    if (campoLista.current) campoLista.current.value = valor;
    porMarca(l.celula, undefined);
    refazerLinha(linha, li, l.chave, { aceitou: true });
  }

  /** Tecla com a lista aberta nesta célula. Devolve true quando a lista usou a tecla. */
  function teclaNaLista(e: React.KeyboardEvent<HTMLElement>, celula: string): boolean {
    if (!lista || lista.celula !== celula) return false;
    const acao = acaoDaTecla(e.key, e.shiftKey, lista.itens.length);
    if (!acao) return false;
    if (acao === "descer" || acao === "subir") {
      e.preventDefault();
      const ativo = moverDestaque(lista.ativo, lista.itens.length, acao === "descer" ? 1 : -1);
      setLista({ ...lista, ativo, passiva: false });
      return true;
    }
    if (acao === "fechar") {
      // fecha sem apagar o que foi digitado; um segundo Esc desfaz a célula, como sempre
      e.preventDefault();
      setLista(null);
      return true;
    }
    // só passou pela célula sugerida: segue, e o valor continua como sugestão
    if (acao === "aceitar-e-seguir" && lista.passiva) {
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
  const ariaLista = (celula: string, tem: boolean) =>
    tem
      ? {
          role: "combobox" as const,
          "aria-autocomplete": "list" as const,
          "aria-expanded": lista?.celula === celula,
          "aria-controls": lista?.celula === celula ? idLista : undefined,
          "aria-activedescendant":
            lista?.celula === celula ? `${idLista}-${lista.ativo}` : undefined,
        }
      : {};

  const temOpcoes = (coluna: Coluna<T>, marca: Marca | undefined) =>
    !!opcoesDaCelula && coluna.tipo === "numero" && !!marca?.detalhe;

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
      const marca = marcas.current[celula];
      // Desfaz o que a pessoa digitou. Sugestão que já foi gravada (ou refeita por cima de
      // uma gravada) volta a ser a sugestão: a data do fornecedor anterior não volta.
      const fica = marca && (marca.valor === original || marca.gravado !== "") ? marca : undefined;
      if (marca) porMarca(celula, fica && { ...fica, mexida: false });
      campo.value = fica ? fica.valor : original;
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

  /** Devolve se o banco ficou com o texto. */
  async function gravar(
    linha: T,
    coluna: Coluna<T>,
    texto: string,
    original: string,
  ): Promise<boolean> {
    const id = `${chaveLinha(linha)}:${coluna.chave}`;
    // uma sugestão desta célula está a caminho do banco: o que a pessoa fez vale depois dela
    const aCaminho = gravando.current.get(id);
    if (aCaminho) await aCaminho;
    else if (texto === original) {
      ultima.current.delete(id); // voltou ao que o banco tem
      return true;
    }
    const n = ++vez.current;
    // até o banco confirmar, continua valendo o resultado da tentativa anterior
    ultima.current.set(id, { vez: n, falhou: ultima.current.get(id)?.falhou ?? false });
    const terminou = (falhou: boolean) => {
      if (ultima.current.get(id)?.vez === n) ultima.current.set(id, { vez: n, falhou });
    };
    setCelulas((m) => marcarCelula(m, id, { tipo: "inicio", vez: n }));
    let r: void | boolean;
    try {
      r = await aoEditar(linha, coluna.chave, texto);
    } catch (e) {
      terminou(true);
      setCelulas((m) => marcarCelula(m, id, { tipo: "falha", vez: n }));
      throw e;
    }
    const tipo = resultadoGravacao(r);
    terminou(tipo !== "ok");
    setCelulas((m) => marcarCelula(m, id, { tipo, vez: n }));
    if (tipo === "ok")
      setTimeout(() => setCelulas((m) => marcarCelula(m, id, { tipo: "apagar", vez: n })), 1400);
    return tipo === "ok";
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
    const guardada = sugeridos[celula];
    const marca = guardada?.valor && !guardada.mexida ? guardada : undefined;
    const comum = {
      "data-l": li,
      "data-c": ci,
      "data-celula": celula,
      // sugestão a caminho do banco: mostra ela, e não o valor antigo que ainda está lá
      defaultValue: faltaGravar(guardada) ? guardada.valor : valor,
      onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => teclado(e, li, ci, valor, celula),
      onPaste: (e: React.ClipboardEvent) => colar(e, coluna.chave, li),
      style: {
        ...celulaBase,
        color: corTexto,
        fontWeight: corTexto === C.tinta ? undefined : 600,
        textAlign: (coluna.alinhar ?? (coluna.tipo === "numero" ? "right" : "left")) as
          "left" | "right",
        fontFamily: coluna.tipo === "numero" || coluna.tipo === "data" ? mono : "inherit",
        ...estiloDaMarca(marca),
      },
    };
    const comLista = !!sugerir && (coluna.tipo ?? "texto") === "texto";

    const aoFocar = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
      e.currentTarget.style.background = "#fff";
      e.currentTarget.style.borderColor = C.verde;
      e.currentTarget.style.boxShadow = "0 0 0 3px var(--accent-soft)";
      focado.current = e.currentTarget;
    };
    const aoSair = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
      e.currentTarget.style.background = "transparent";
      e.currentTarget.style.borderColor = "transparent";
      e.currentTarget.style.boxShadow = "none";
      focado.current = null;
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
        {...ariaLista(celula, comLista || temOpcoes(coluna, marca))}
        title={dicaSugestao(marca)}
        aria-describedby={marca?.detalhe ? `${idLista}-${celula}` : undefined}
        onChange={(e) => {
          // a pessoa mexeu: o valor deixa de ser sugestão
          const m = marcas.current[celula];
          if (m && !m.mexida) porMarca(celula, { ...m, mexida: true });
          if (comLista) atualizarLista(e.currentTarget, coluna.chave, chaveDom);
          else fecharLista(celula);
        }}
        onFocus={(e) => {
          aoFocar(e);
          const linha = linhas[li];
          if (linha && !comLista)
            abrirOpcoes(e.currentTarget, coluna.chave, chaveDom, () => lerLinha(linha, li).atuais);
        }}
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
    // Enter cria sem passar pelo blur: refaz as sugestões antes de enviar
    const valores = editaveis.reduce((v, c) => refazerNova(v, c.chave), nova);
    if (valores !== nova) setNova(valores);
    const daNova = Object.entries(marcasDa("nova")).filter((e): e is [string, Marca] => !!e[1]);
    herdar.current = daNova.length
      ? { antes: new Set(linhas.map(chaveLinha)), marcas: Object.fromEntries(daNova) }
      : null;
    const ok = await aoCriar!(valores);
    if (ok !== false) {
      setNova({});
      mudarMarcas((s) =>
        Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith("nova:"))),
      );
    } else herdar.current = null;
  }

  useEffect(() => {
    const antes = naTela.current;
    naTela.current = new Set(linhas.map(chaveLinha));
    linhas.forEach((linha, li) => {
      if (!antes.has(chaveLinha(linha))) voltarAoBanco(linha, li);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando as linhas mudam
  }, [linhas]);

  // a linha recém-criada continua com as sugestões marcadas: corrigir o produto ou o
  // fornecedor logo depois ainda refaz o preço e a data
  useEffect(() => {
    const h = herdar.current;
    if (!h) return;
    const novas = linhas.filter((l) => !h.antes.has(chaveLinha(l)));
    if (!novas.length) return;
    herdar.current = null;
    if (novas.length > 1) return;
    const linha = novas[0]!;
    for (const [k, m] of Object.entries(h.marcas))
      if (aindaVale(m, editaveis.find((c) => c.chave === k)?.editar?.(linha)))
        porMarca(`${chaveLinha(linha)}:${k}`, { ...m, gravado: m.valor });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando chegam linhas novas
  }, [linhas]);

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
                  const marca = sugeridos[`${id}:${coluna.chave}`];
                  return (
                    <td
                      key={coluna.chave}
                      title={coluna.dica?.(linha)}
                      onClick={editavel ? undefined : () => aoClicarLinha?.(linha)}
                      style={{
                        position: "relative",
                        verticalAlign: "top",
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
                            (t) => sairDaCelula(linha, li, coluna, t, valor),
                            id,
                            tom ? COR_TOM[tom] : C.tinta,
                          )
                        : texto}
                      {marca?.valor && !marca.mexida && (
                        <NotaSugestao
                          id={`${idLista}-${id}:${coluna.chave}`}
                          detalhe={marca.detalhe}
                          aviso={marca.aviso}
                        />
                      )}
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
                <td key={coluna.chave} style={{ padding: "5px 4px", verticalAlign: "top" }}>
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
                        const guardada = sugeridos[celula];
                        const marca = guardada?.valor ? guardada : undefined;
                        const comLista = !!sugerir && (coluna.tipo ?? "texto") === "texto";
                        return (
                          <>
                            <input
                              value={nova[coluna.chave] ?? ""}
                              placeholder={obrigatorios.includes(coluna.chave) ? "obrigatório" : ""}
                              {...ariaLista(celula, comLista || temOpcoes(coluna, marca))}
                              title={dicaSugestao(marca)}
                              aria-describedby={marca?.detalhe ? `${idLista}-${celula}` : undefined}
                              onFocus={(e) => {
                                if (!comLista)
                                  abrirOpcoes(e.currentTarget, coluna.chave, null, () => nova);
                              }}
                              onChange={(e) => {
                                setNova({ ...nova, [coluna.chave]: e.target.value });
                                if (guardada) porMarca(celula, undefined);
                                if (comLista) atualizarLista(e.currentTarget, coluna.chave, null);
                                else fecharLista(celula);
                              }}
                              onKeyDown={(e) => {
                                if (teclaNaLista(e, celula)) return;
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  criar();
                                }
                              }}
                              onBlur={() => {
                                fecharLista(celula);
                                const valores = refazerNova(nova, coluna.chave);
                                if (valores !== nova) setNova(valores);
                              }}
                              onPaste={(e) => colar(e, coluna.chave, linhas.length)}
                              style={{
                                ...campoNovo,
                                textAlign: (coluna.alinhar ??
                                  (coluna.tipo === "numero" ? "right" : "left")) as
                                  "left" | "right",
                                fontFamily:
                                  coluna.tipo === "numero" || coluna.tipo === "data"
                                    ? mono
                                    : "inherit",
                                ...estiloDaMarca(marca),
                              }}
                            />
                            {marca && (
                              <NotaSugestao
                                id={`${idLista}-${celula}`}
                                detalhe={marca.detalhe}
                                aviso={marca.aviso}
                              />
                            )}
                          </>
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
      aria-label={lista.opcoes ? "Últimos preços deste produto" : "Sugestões do que já foi usado"}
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
            key={`${s.valor}|${s.detalhe ?? ""}`}
            id={`${id}-${i}`}
            role="option"
            aria-selected={ativo}
            // mousedown e não click: o campo não perde o foco (vale para toque também)
            onMouseDown={(e) => {
              e.preventDefault();
              aoEscolher(s.valor);
            }}
            onMouseEnter={() => aoDestacar(i)}
            className="max-sm:min-h-11 max-sm:items-center!"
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
            <span
              style={{
                whiteSpace: "nowrap",
                // preço nunca aparece cortado: quem quebra linha é a origem
                ...(lista.opcoes
                  ? { flexShrink: 0 }
                  : { overflow: "hidden", textOverflow: "ellipsis" }),
              }}
            >
              {antes}
              <strong style={{ fontWeight: 700 }}>{trecho}</strong>
              {depois}
            </span>
            {s.detalhe && (
              <span
                className="texto-micro max-sm:texto-mini"
                style={{
                  marginLeft: "auto",
                  color: "var(--ink-3)",
                  // preço: a origem aparece inteira, em duas linhas se precisar
                  ...(lista.opcoes
                    ? { textAlign: "right" }
                    : { flexShrink: 0, whiteSpace: "nowrap" }),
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
        {lista.opcoes ? (
          <>
            <span className="max-sm:hidden">↑↓ e Enter escolhem · Esc fecha · ou digite outro</span>
            <span className="sm:hidden texto-mini">Toque para escolher ou digite outro</span>
          </>
        ) : (
          "Tab aceita · ↑↓ escolhem · Esc fecha"
        )}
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
          <Tecla>Esc</Tecla>fecha · <span style={estiloSugerido}>azul</span> = sugerido pelo último
          uso do produto, você pode alterar
        </span>
      )}
      {extra && <span className="text-ink-2">{extra}</span>}
    </div>
  );
}
