import type { ReactElement, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  montarReferencias,
  normalizar,
  origemDoUso,
  propostaDoProduto,
  sugestoesPara,
} from "@/lib/producao/sugestoes";
import { ultimosVencimentos, vencimentoNaGrade } from "@/lib/producao/vencimentos";

// O que a grade GRAVA quando uma gravação falha e a pessoa tenta de novo.
//
// O projeto não tem navegador de teste. Aqui a Grade de verdade roda com os hooks do
// React trocados por versões simples, e os campos são objetos: dá para digitar, sair da
// célula e comparar a tela com o que chegou ao banco simulado.

const hooks = vi.hoisted(() => ({
  guardados: [] as { valor: unknown }[],
  vez: 0,
  efeitos: [] as (() => void)[],
}));
vi.mock("react", async (original) => {
  const guardar = (inicial: () => unknown) =>
    (hooks.guardados[hooks.vez++] ??= { valor: inicial() });
  return {
    ...(await original<object>()),
    useState: (inicial: unknown) => {
      const g = guardar(() => inicial);
      const mudar = (v: unknown) => {
        g.valor = typeof v === "function" ? (v as (a: unknown) => unknown)(g.valor) : v;
      };
      return [g.valor, mudar];
    },
    useRef: (inicial: unknown) => guardar(() => ({ current: inicial })).valor,
    useMemo: (f: () => unknown) => f(),
    useCallback: (f: unknown) => f,
    useId: () => "id",
    useEffect: (f: () => void, deps?: unknown[]) => {
      const g = guardar(() => undefined);
      const antes = g.valor as unknown[] | undefined;
      // só os efeitos que acompanham as linhas: os outros precisam de navegador
      if (!Array.isArray(deps?.[0]) || antes?.[0] === deps[0]) return;
      g.valor = deps;
      hooks.efeitos.push(f);
    },
    useLayoutEffect: () => undefined,
  };
});
vi.mock("react-dom", async (original) => ({
  ...(await original<object>()),
  createPortal: () => null,
}));

import { Grade } from "./grade";

const COLUNAS = [
  "nome_comercial",
  "ingrediente_ativo",
  "unidade_medida",
  "preco",
  "dose_ha",
  "empresa",
  "vencimento",
] as const;
type Linha = Record<(typeof COLUNAS)[number] | "id", string>;
type Chave = (typeof COLUNAS)[number];

// dados de exemplo: produtos e fornecedores ilustrativos, não são lançamentos reais
const uso = (nome: string, empresa: string, preco: number, vencimento: string, data: string) => ({
  nome_comercial: nome,
  empresa,
  preco,
  vencimento,
  data_aplicacao: data,
  ingrediente_ativo: `IA ${nome}`,
  unidade_medida: nome === "OUTROX" ? "KG" : "L",
  created_at: `${data}T10:00:00Z`,
});
const historico = [
  uso("INSETEX", "COOP", 28, "2027-04-30", "2026-11-20"),
  uso("INSETEX", "REVENDA", 26, "2027-06-30", "2026-12-20"),
  uso("OUTROX", "COOP", 5, "2027-08-15", "2026-12-01"),
];
const referencias = montarReferencias(historico as never);
const dependente = vencimentoNaGrade(ultimosVencimentos(historico), "2026-12-21");

let banco: Linha;
/** cada gravação pedida, na ordem; as que falharam terminam com "(falhou)" */
let gravacoes: string[];
let falha: Chave | null;
/** outra gleba escolhida: a linha não está na tela */
let outraGleba: boolean;
let linhas: Linha[];

interface Campo {
  value: string;
  defaultValue: string;
  chaveReact: string | null;
  dataset: { celula: string };
  style: object;
  getBoundingClientRect: () => object;
  props: Record<string, (e: unknown) => void>;
}
let campos: Map<string, Campo>;

function montar() {
  hooks.vez = 0;
  if (linhas.length !== (outraGleba ? 0 : 1) || (linhas[0] && linhas[0] !== banco))
    linhas = outraGleba ? [] : [banco];
  const arvore = Grade<Linha>({
    colunas: COLUNAS.map((chave) => ({
      chave,
      titulo: chave,
      tipo: chave === "preco" || chave === "dose_ha" ? "numero" : "texto",
      editar: (l: Linha) => l[chave],
    })),
    linhas,
    chaveLinha: (l) => l.id,
    aoEditar: async (_, chave, texto) => {
      await new Promise((r) => setTimeout(r, 1));
      const falhou = falha === chave;
      gravacoes.push(`${chave}=${texto}${falhou ? " (falhou)" : ""}`);
      if (!falhou) banco = { ...banco, [chave]: texto };
      return !falhou;
    },
    sugerir: (chave, texto) => sugestoesPara(referencias, chave, texto),
    // o mesmo de AbaOrcamentoPreparo
    aoAceitarSugestao: (chave, valor) => {
      if (chave !== "nome_comercial") return undefined;
      const ultimo = referencias.produtos[normalizar(valor)];
      const preco = ultimo?.precos[0];
      return {
        origem: ultimo?.nome_comercial ?? valor,
        valores: propostaDoProduto(ultimo),
        ...(preco ? { detalhes: { preco: origemDoUso(preco) } } : null),
      };
    },
    dependente,
  });
  const vistos = new Map<string, Campo>();
  const andar = (no: ReactNode): void => {
    if (Array.isArray(no)) return no.forEach(andar);
    if (!no || typeof no !== "object" || !("props" in no)) return;
    const { type, key, props } = no as ReactElement<Record<string, unknown>>;
    if (type === "tbody")
      (props["ref"] as { current: unknown }).current = {
        querySelector: (s: string) => campos.get(`a1:${COLUNAS[Number(/c="(\d+)"/.exec(s)?.[1])]}`),
      };
    const celula = props["data-celula"] as string | undefined;
    if (celula) {
      // como no navegador: o campo só recomeça do valor do servidor quando é remontado
      const antes = campos.get(celula);
      const inicial = String(props["defaultValue"]);
      const campo: Campo =
        antes?.chaveReact === key
          ? antes
          : {
              value: inicial,
              defaultValue: inicial,
              chaveReact: key,
              dataset: { celula },
              style: {},
              getBoundingClientRect: () => ({ left: 0, top: 0, bottom: 0, width: 0 }),
              props: {},
            };
      campo.props = props as Campo["props"];
      vistos.set(celula, campo);
    }
    andar(props["children"] as ReactNode);
  };
  andar(arvore);
  campos = vistos;
  for (const f of hooks.efeitos.splice(0)) f();
}
async function trocarDeGleba() {
  vi.stubGlobal("document", { activeElement: null, body: {} });
  outraGleba = true;
  montar();
  await assentar();
}
async function voltarParaAGleba() {
  outraGleba = false;
  montar();
  await assentar();
}

const campo = (chave: Chave) => campos.get(`a1:${chave}`)!;
const evento = (chave: Chave, resto = {}) => ({
  currentTarget: campo(chave),
  preventDefault: () => undefined,
  ...resto,
});
async function assentar() {
  for (let i = 0; i < 12; i++) {
    await vi.advanceTimersByTimeAsync(4);
    montar();
  }
}
function entrar(chave: Chave) {
  vi.stubGlobal("document", { activeElement: campo(chave), body: {} });
  campo(chave).props["onFocus"]!(evento(chave));
  montar();
}
async function sair(chave: Chave) {
  vi.stubGlobal("document", { activeElement: null, body: {} });
  campo(chave).props["onBlur"]!(evento(chave));
  await assentar();
}
async function passarPor(chave: Chave) {
  entrar(chave);
  await sair(chave);
}
function escrever(chave: Chave, texto: string) {
  entrar(chave);
  campo(chave).value = texto;
  campo(chave).props["onChange"]!(evento(chave));
  montar();
}
async function digitar(chave: Chave, texto: string) {
  escrever(chave, texto);
  await sair(chave);
}
async function aceitar(produto: string) {
  escrever("nome_comercial", produto);
  campo("nome_comercial").props["onKeyDown"]!(evento("nome_comercial", { key: "Enter" }));
  montar();
  await sair("nome_comercial");
}
const tela = () => Object.fromEntries(COLUNAS.map((c) => [c, campo(c).value.trim()]));
const gravado = () => Object.fromEntries(COLUNAS.map((c) => [c, banco[c].trim()]));

const INSETEX_REVENDA = {
  nome_comercial: "INSETEX",
  ingrediente_ativo: "IA INSETEX",
  unidade_medida: "L",
  preco: "26,00",
  dose_ha: "1,00",
  empresa: "REVENDA",
  vencimento: "30/06/2027",
};
const OUTROX_COOP = {
  nome_comercial: "OUTROX",
  ingrediente_ativo: "IA OUTROX",
  unidade_medida: "KG",
  preco: "5,00",
  dose_ha: "1,00",
  empresa: "COOP",
  vencimento: "15/08/2027",
};

beforeEach(async () => {
  vi.useFakeTimers();
  hooks.guardados = [];
  campos = new Map();
  gravacoes = [];
  falha = null;
  outraGleba = false;
  linhas = [];
  banco = { id: "a1", ...INSETEX_REVENDA };
  for (const c of COLUNAS) if (c !== "dose_ha") banco[c] = "";
  montar();
  // ponto de partida: a pessoa aceitou o produto e as sugestões já estão gravadas
  await aceitar("INSETEX");
  expect(tela()).toEqual(INSETEX_REVENDA);
  expect(gravado()).toEqual(INSETEX_REVENDA);
  gravacoes = [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a gravação falha e a pessoa tenta de novo", () => {
  it("fornecedor: o vencimento dele também vai para o banco", async () => {
    falha = "empresa";
    await digitar("empresa", "COOP");
    expect(gravacoes).toEqual(["empresa=COOP (falhou)"]);
    falha = null;
    await digitar("empresa", "COOP");
    expect(gravado()).toEqual({ ...INSETEX_REVENDA, empresa: "COOP", vencimento: "30/04/2027" });
    expect(tela()).toEqual(gravado());
  });

  it("produto: preço, unidade, fornecedor e vencimento dele também vão", async () => {
    falha = "nome_comercial";
    await digitar("nome_comercial", "OUTROX");
    expect(gravacoes).toEqual(["nome_comercial=OUTROX (falhou)"]);
    falha = null;
    await digitar("nome_comercial", "OUTROX");
    expect(gravado()).toEqual(OUTROX_COOP);
    expect(tela()).toEqual(gravado());
  });

  it("produto escolhido da lista na nova tentativa", async () => {
    falha = "nome_comercial";
    await digitar("nome_comercial", "OUTROX");
    falha = null;
    await aceitar("OUTROX");
    expect(gravado()).toEqual(OUTROX_COOP);
    expect(tela()).toEqual(gravado());
  });

  it("falhou duas vezes: a terceira tentativa grava tudo", async () => {
    falha = "empresa";
    await digitar("empresa", "COOP");
    await passarPor("empresa");
    falha = null;
    await passarPor("empresa");
    expect(gravado()).toMatchObject({ empresa: "COOP", vencimento: "30/04/2027" });
  });

  it("o que a pessoa digitou não é trocado nem regravado", async () => {
    await digitar("preco", "27,50");
    await digitar("vencimento", "10/05/2027");
    gravacoes = [];
    falha = "nome_comercial";
    await digitar("nome_comercial", "OUTROX");
    falha = null;
    await digitar("nome_comercial", "OUTROX");
    expect(gravado()).toEqual({ ...OUTROX_COOP, preco: "27,50", vencimento: "10/05/2027" });
    expect(tela()).toEqual(gravado());
    expect(gravacoes.filter((g) => /^(preco|vencimento|dose_ha)=/.test(g))).toEqual([]);
  });

  it("desistiu e voltou o valor antigo: nada do novo fica no banco", async () => {
    falha = "nome_comercial";
    await digitar("nome_comercial", "OUTROX");
    falha = null;
    await digitar("nome_comercial", "INSETEX");
    expect(gravado()).toEqual(INSETEX_REVENDA);
    expect(tela()).toEqual(gravado());
  });
});

describe("com o produto ou o fornecedor em erro, a sugestão dele espera", () => {
  it("fornecedor em erro: passar pelo vencimento não grava a data do novo", async () => {
    falha = "empresa";
    await digitar("empresa", "COOP");
    falha = null;
    await passarPor("vencimento");
    expect(gravado()).toEqual(INSETEX_REVENDA);
    await digitar("empresa", "COOP");
    expect(gravado()).toMatchObject({ empresa: "COOP", vencimento: "30/04/2027" });
  });

  it("produto em erro: passar pelas outras células não mistura os dois produtos", async () => {
    falha = "nome_comercial";
    await digitar("nome_comercial", "OUTROX");
    falha = null;
    for (const c of ["unidade_medida", "preco", "empresa", "vencimento"] as const)
      await passarPor(c);
    expect(gravado()).toEqual(INSETEX_REVENDA);
    await digitar("nome_comercial", "OUTROX");
    expect(gravado()).toEqual(OUTROX_COOP);
  });

  it("produto em erro e fornecedor digitado: só o fornecedor é gravado", async () => {
    await digitar("empresa", "COOP");
    falha = "nome_comercial";
    await digitar("nome_comercial", "OUTROX");
    falha = null;
    gravacoes = [];
    await passarPor("empresa");
    await digitar("empresa", "REVENDA");
    expect(gravacoes).toEqual(["empresa=REVENDA"]);
  });

  it("trocou de gleba com o produto em erro: a linha volta com o que está no banco", async () => {
    falha = "nome_comercial";
    await digitar("nome_comercial", "OUTROX");
    falha = null;
    await trocarDeGleba();
    await voltarParaAGleba();
    expect(tela()).toEqual(INSETEX_REVENDA);
    // e a linha não fica travada: o vencimento do fornecedor novo grava
    await digitar("empresa", "COOP");
    expect(gravado()).toEqual({ ...INSETEX_REVENDA, empresa: "COOP", vencimento: "30/04/2027" });
  });

  it("trocou de gleba antes de a falha chegar: também volta com o que está no banco", async () => {
    falha = "nome_comercial";
    escrever("nome_comercial", "OUTROX");
    campo("nome_comercial").props["onBlur"]!(evento("nome_comercial"));
    await trocarDeGleba();
    falha = null;
    await voltarParaAGleba();
    expect(tela()).toEqual(INSETEX_REVENDA);
    expect(gravado()).toEqual(INSETEX_REVENDA);
  });

  it("fornecedor em erro não segura o preço quando o produto grava", async () => {
    falha = "empresa";
    await digitar("empresa", "COOP");
    await digitar("nome_comercial", "OUTROX");
    // o vencimento depende do fornecedor, que ainda não gravou
    expect(gravado()).toEqual({ ...OUTROX_COOP, empresa: "REVENDA", vencimento: "30/06/2027" });
    falha = null;
    await digitar("empresa", "COOP");
    expect(gravado()).toEqual(OUTROX_COOP);
  });
});
