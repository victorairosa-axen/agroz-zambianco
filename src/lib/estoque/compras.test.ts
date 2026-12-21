import { describe, expect, it } from "vitest";
import {
  montarCompras,
  resumoAgricola,
  resumoLoja,
  type AplicacaoUso,
  type EntradaCompras,
  type PosicaoCompra,
} from "./compras";
import type { Ligacao } from "./ligacoes";
import type { NotaManual } from "./notas";

const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const S1 = "aaaaaaaa-1111-4111-8111-111111111111";
const S2 = "aaaaaaaa-2222-4222-8222-222222222222";
const TODOS = { produtor: "todos", safra: "" };

let seq = 0;
function compra(p: {
  item: string;
  codigo?: string;
  un?: string;
  q: number;
  v: number;
  grupo?: string;
  nat?: string;
  mat?: string;
  nf?: string;
  data?: string;
}): PosicaoCompra {
  seq++;
  return {
    id: `c${seq}`,
    matricula: p.mat ?? "100",
    numero: p.nf ?? `${seq}`,
    data_referencia: p.data ?? "2026-11-05",
    produto: p.item,
    quantidade: p.q,
    unidade: p.un ?? "LT",
    valor: p.v,
    dados: {
      natOper: p.nat ?? "5.160",
      codGrItemMat: p.grupo ?? "102",
      codItem: p.codigo ?? p.item,
      descrItem: p.item,
    },
  };
}
const uso = (p: Partial<AplicacaoUso> & { nome: string | null; q: number }): AplicacaoUso => ({
  produtor_id: P1,
  safra_id: S1,
  nome_comercial: p.nome,
  unidade_medida: "LITRO",
  dose_ha: p.q,
  area_ha: 1,
  preco: 10,
  status: "aplicado",
  data_aplicacao: "2026-11-20",
  ...p,
});
const ligacao = (p: Partial<Ligacao> & { chave: string; produto: string }): Ligacao => ({
  id: `l-${p.chave}`,
  fonte: "capal",
  descricao: null,
  unidade_base: "L",
  fator: 1,
  ...p,
});
const nota = (p: Partial<NotaManual>): NotaManual => ({
  id: "m1",
  produtor_id: P1,
  fornecedor: "OUTRA LOJA",
  numero: null,
  data: "2026-12-01",
  vencimento: null,
  produto: "FOX",
  quantidade: 10,
  unidade: "L",
  valor: 100,
  destino: "agricola",
  categoria: null,
  observacao: null,
  ...p,
});
const montar = (e: Partial<EntradaCompras>, filtro = TODOS) =>
  montarCompras(
    {
      posicoes: [],
      aplicacoes: [],
      produtores: [
        { id: P1, nome: "PRODUTOR UM", matricula_capal: "100" },
        { id: P2, nome: "PRODUTOR DOIS", matricula_capal: "200" },
      ],
      safras: [
        { id: S1, codigo: "SOJA" },
        { id: S2, codigo: "MILHO" },
      ],
      notas: [],
      ligacoes: [],
      hoje: "2026-12-21",
      migracaoPendente: false,
      ...e,
    },
    filtro,
  );

describe("estoque agrícola", () => {
  it("o exemplo do cliente: comprou 500, aplicou 400, sobram 100", () => {
    const [l] = montar({
      posicoes: [compra({ item: "FOX (GL5LT)", q: 500, v: 50_000 })],
      aplicacoes: [uso({ nome: "Fox", q: 400 })],
    }).agricola;
    expect(l).toMatchObject({
      produto: "FOX",
      unidade: "L",
      comprado: 500,
      usado: 400,
      saldo: 100,
      saldo_valor: 10_000,
      custo_medio: 100,
      situacao: "tem_saldo",
      ligacao: "sugerida",
    });
  });

  it("devolução abate, embora o valor venha positivo", () => {
    const [l] = montar({
      posicoes: [
        compra({ item: "FOX", q: 100, v: 1000 }),
        compra({ item: "FOX", q: 30, v: 300, nat: "1.216" }),
      ],
    }).agricola;
    expect(l).toMatchObject({ comprado: 70, devolvido: 30, comprado_valor: 700, saldo: 70 });
    expect(l!.movimentos.map((m) => m.quantidade).sort((a, b) => a - b)).toEqual([-30, 100]);
  });

  it("devolução total zera quantidade e valor e mantém o custo do que entrou", () => {
    const [l] = montar({
      posicoes: [
        compra({ item: "FOX", q: 100, v: 1000 }),
        compra({ item: "FOX", q: 100, v: 1000, nat: "1.216" }),
      ],
    }).agricola;
    expect(l).toMatchObject({
      comprado: 0,
      comprado_valor: 0,
      custo_medio: 10,
      situacao: "zerado",
    });
  });

  it("nota só de complemento de preço (quantidade zero) soma no valor", () => {
    const [l] = montar({
      posicoes: [compra({ item: "FOX", q: 100, v: 1000 }), compra({ item: "FOX", q: 0, v: 200 })],
    }).agricola;
    expect(l).toMatchObject({ comprado: 100, comprado_valor: 1200, custo_medio: 12 });
  });

  it("usado mais saldo fecha com o comprado em reais, mesmo com custo quebrado", () => {
    const [l] = montar({
      posicoes: [
        compra({ item: "CLORETO DE POTASSIO", grupo: "117", un: "KG", q: 14000, v: 40000 }),
      ],
      aplicacoes: [uso({ nome: "CLORETO DE POTÁSSIO", unidade_medida: "KG", q: 12000 })],
    }).agricola;
    // a tela calcula o usado assim, pelo custo médio
    const usado = l!.usado * (l!.custo_medio ?? 0);
    expect(usado).toBeCloseTo(l!.usado_valor ?? 0, 2);
    expect(usado + (l!.saldo_valor ?? 0)).toBeCloseTo(l!.comprado_valor, 2);
  });

  it("tonelada da nota vira quilo do estoque", () => {
    const [l] = montar({
      posicoes: [compra({ item: "CLORETO DE POTASSIO", grupo: "117", un: "TN", q: 2.5, v: 7500 })],
      aplicacoes: [uso({ nome: "CLORETO DE POTÁSSIO", unidade_medida: "KG", q: 1000 })],
    }).agricola;
    expect(l).toMatchObject({
      unidade: "KG",
      comprado: 2500,
      usado: 1000,
      saldo: 1500,
      custo_medio: 3,
    });
  });

  it("semente em mil unidades só abate depois de ligada com o fator", () => {
    const e = {
      posicoes: [
        compra({
          item: "SEM.SOJA 55I57RSF IPRO",
          codigo: "S1",
          grupo: "45TS",
          un: "K",
          q: 1000,
          v: 2400,
        }),
      ],
      aplicacoes: [uso({ nome: "55I57 RSF IPRO", unidade_medida: "KG", q: 150, preco: 12 })],
    };
    const antes = montar(e);
    expect(antes.agricola.map((l) => [l.unidade, l.situacao])).toEqual([
      ["KG", "sem_nota"],
      ["K", "tem_saldo"],
    ]);
    expect(antes.a_ligar[0]).toMatchObject({ codigo: "S1", estado: "a_ligar" });
    expect(antes.a_ligar[0]!.candidatos[0]).toMatchObject({
      produto: "55I57 RSF IPRO",
      motivo: "mesmo nome",
      fator: null,
      fator_pelo_preco: 0.2,
    });
    const depois = montar({
      ...e,
      ligacoes: [
        ligacao({ chave: "S1", produto: "55I57 RSF IPRO", unidade_base: "KG", fator: 0.2 }),
      ],
    });
    expect(depois.agricola).toHaveLength(1);
    expect(depois.agricola[0]).toMatchObject({
      unidade: "KG",
      comprado: 200,
      usado: 150,
      saldo: 50,
      ligacao: "ligado",
    });
    expect(depois.a_ligar).toHaveLength(0);
  });

  it("usou mais do que comprou: falta nota, não vira zero", () => {
    const [l] = montar({
      posicoes: [compra({ item: "FOX", q: 10, v: 100 })],
      aplicacoes: [uso({ nome: "FOX", q: 25 })],
    }).agricola;
    expect(l).toMatchObject({ saldo: -15, saldo_valor: -150, situacao: "falta_nota" });
  });

  it("aplicação sem compra nenhuma aparece como sem nota, sem inventar valor", () => {
    const p = montar({ aplicacoes: [uso({ nome: "TOP GOLD", q: 5 })] });
    expect(p.agricola[0]).toMatchObject({ situacao: "sem_nota", usado: 5, saldo_valor: null });
    expect(p.usados_sem_nota).toMatchObject([{ nome: "TOP GOLD", quantidade: 5 }]);
  });

  it("planejado é comprometido: não abate o saldo, e avisa quando a data passou", () => {
    const p = montar({
      posicoes: [compra({ item: "FOX", q: 100, v: 1000 })],
      aplicacoes: [
        uso({ nome: "FOX", q: 20, status: "planejado", data_aplicacao: "2026-12-01" }),
        uso({ nome: "FOX", q: 5, status: "planejado", data_aplicacao: null }),
        uso({ nome: "FOX", q: 5, status: "planejado", data_aplicacao: "0202-11-01" }),
        uso({ nome: "FOX", q: 10, status: "pago" }),
      ],
    });
    expect(p.agricola[0]).toMatchObject({ comprometido: 30, usado: 10, saldo: 90 });
    expect(p.avisos.planejadas_vencidas).toBe(1);
  });

  it("entrega futura entra e leva o selo", () => {
    const [l] = montar({
      posicoes: [compra({ item: "FOX", q: 10, v: 100, nat: "5.117" })],
    }).agricola;
    expect(l).toMatchObject({ comprado: 10, entrega_futura: true });
    expect(l!.movimentos[0]!.tipo).toBe("Entrega futura, conferir");
  });

  it("matrícula sem produtor aparece separada, com a matrícula", () => {
    const p = montar({
      posicoes: [
        compra({ item: "FOX", q: 10, v: 100 }),
        compra({ item: "FOX", q: 7, v: 70, mat: "999" }),
      ],
    });
    expect(p.agricola.map((l) => [l.produtor_id, l.matricula, l.comprado])).toEqual([
      [P1, null, 10],
      [null, "999", 7],
    ]);
    expect(p.avisos.matriculas_sem_produtor).toEqual(["999"]);
  });

  it("ligar a matrícula a um produtor no cadastro basta para ela entrar", () => {
    const posicoes = [compra({ item: "FOX", q: 7, v: 70, mat: "999" })];
    const p = montar({
      posicoes,
      produtores: [{ id: P2, nome: "NOVO", matricula_capal: "999" }],
    });
    expect(p.agricola[0]).toMatchObject({ produtor_id: P2, matricula: null });
    expect(p.avisos.matriculas_sem_produtor).toEqual([]);
  });

  it("filtro de produtor separa um do outro; 'sem' mostra só as sem dono", () => {
    const e = {
      posicoes: [
        compra({ item: "FOX", q: 10, v: 100 }),
        compra({ item: "FOX", q: 20, v: 200, mat: "200" }),
        compra({ item: "FOX", q: 30, v: 300, mat: "999" }),
      ],
      aplicacoes: [uso({ nome: "FOX", q: 4, produtor_id: P2 })],
    };
    const so = (produtor: string) =>
      montar(e, { produtor, safra: "" }).agricola.map((l) => [l.comprado, l.usado]);
    expect(so(P1)).toEqual([[10, 0]]);
    expect(so(P2)).toEqual([[20, 4]]);
    expect(so("sem")).toEqual([[30, 0]]);
  });

  it("filtro de safra muda o uso mostrado, nunca o saldo", () => {
    const e = {
      posicoes: [compra({ item: "FOX", q: 100, v: 1000 }), compra({ item: "TILT", q: 5, v: 50 })],
      aplicacoes: [uso({ nome: "FOX", q: 30 }), uso({ nome: "FOX", q: 20, safra_id: S2 })],
    };
    const p = montar(e, { produtor: "todos", safra: S1 });
    expect(p.agricola).toHaveLength(1);
    expect(p.agricola[0]).toMatchObject({ usado_safra: 30, usado: 50, saldo: 50 });
  });

  it("unidades diferentes não se misturam: duas linhas com aviso", () => {
    const e = {
      posicoes: [compra({ item: "KRATON", q: 20, v: 1100 })],
      aplicacoes: [
        uso({ nome: "KRATON", q: 5 }),
        uso({ nome: "KRATON", q: 8, unidade_medida: "KG" }),
      ],
    };
    const p = montar(e);
    expect(p.agricola.map((l) => [l.unidade, l.saldo, l.outra_unidade])).toEqual([
      ["L", 15, true],
      ["KG", -8, true],
    ]);
    const ligado = montar({
      ...e,
      ligacoes: [ligacao({ fonte: "nome", chave: "KRATON", produto: "KRATON", fator: 1 })],
    });
    expect(ligado.agricola).toHaveLength(1);
    expect(ligado.agricola[0]).toMatchObject({ usado: 13, saldo: 7 });
  });

  it("nome escrito diferente na aplicação se junta pela ligação, sem mudar o banco", () => {
    const e = {
      posicoes: [compra({ item: "EXTRAVON (GL5LT)", q: 80, v: 800 })],
      aplicacoes: [uso({ nome: "EXTRAVON", q: 10 }), uso({ nome: "ESTRAVON", q: 15 })],
    };
    const antes = montar(e);
    expect(antes.usados_sem_nota[0]).toMatchObject({ nome: "ESTRAVON" });
    expect(antes.usados_sem_nota[0]!.candidatos[0]).toMatchObject({ produto: "EXTRAVON" });
    const [l, ...resto] = montar({
      ...e,
      ligacoes: [ligacao({ fonte: "nome", chave: "ESTRAVON", produto: "EXTRAVON" })],
    }).agricola;
    expect(resto).toEqual([]);
    expect(l).toMatchObject({ comprado: 80, usado: 25, saldo: 55 });
  });

  it("linha sem produto ou sem dose não vira estoque: só aviso", () => {
    const p = montar({
      aplicacoes: [uso({ nome: "0", q: 5 }), uso({ nome: null, q: 5 }), uso({ nome: "FOX", q: 0 })],
    });
    expect(p.agricola).toEqual([]);
    expect(p.avisos).toMatchObject({ aplicacoes_sem_produto: 2, aplicacoes_sem_dose: 1 });
  });

  it("resumo não deixa o saldo negativo esconder o positivo", () => {
    const p = montar({
      posicoes: [
        compra({ item: "FOX", q: 10, v: 100 }),
        compra({ item: "FOX", q: 10, v: 100, mat: "200" }),
      ],
      aplicacoes: [uso({ nome: "FOX", q: 15 })],
    });
    expect(resumoAgricola(p.agricola)).toEqual({
      comprado: 200,
      usado: 150,
      saldo: 100,
      falta_nota: 1,
      sem_nota: 0,
    });
  });
});

describe("o que não é estoque agrícola", () => {
  const posicoes = [
    compra({ item: "FOX", q: 1, v: 10 }),
    compra({ item: "RACAO", grupo: "302", un: "KG", q: 100, v: 240, data: "2026-12-07" }),
    compra({ item: "RACAO", grupo: "302", un: "KG", q: 25, v: 60, data: "2026-11-24" }),
    compra({
      item: "RACAO",
      grupo: "302",
      un: "KG",
      q: 10,
      v: 24,
      nat: "1.216",
      data: "2026-12-08",
    }),
    compra({ item: "VACINA", grupo: "652", un: "FR", q: 1, v: 70, data: "2026-12-09" }),
    compra({ item: "DIESEL", grupo: "401", un: "L", q: 50, v: 400, nat: "5.656" }),
    compra({ item: "AMOSTRA", grupo: "102", q: 2, v: 500, nat: "5.910" }),
    compra({ item: "COISA NOVA", grupo: "999", un: "UN", q: 1, v: 9 }),
    compra({ item: "ADUBO", grupo: "117", un: "TN", q: 5, v: 9000, nat: "5.922" }),
  ];

  it("natureza desconhecida fica fora de tudo e aparece no aviso", () => {
    const p = montar({ posicoes });
    expect(p.agricola.map((l) => l.produto)).toEqual(["FOX"]);
    expect(p.avisos.natureza_desconhecida).toMatchObject([{ natureza: "5.922", valor: 9000 }]);
    expect(p.controle).toEqual({
      total: 9,
      agricola: 1,
      loja: 5,
      combustivel: 1,
      brinde: 1,
      desconhecida: 1,
    });
  });

  it("loja por mês e categoria; combustível e brinde à parte", () => {
    const r = resumoLoja(montar({ posicoes }).loja);
    expect(r.meses).toEqual(["2026-12", "2026-11"]);
    expect(r.categorias.map((c) => [c.id, c.total])).toEqual([
      ["racao", 276],
      ["veterinaria", 70],
      ["outros", 9],
    ]);
    expect(r.categorias[0]!.por_mes).toEqual({ "2026-12": 216, "2026-11": 60 });
    expect(r).toMatchObject({ total: 355, criacao: 346, combustivel: 400, brinde: 500 });
  });
});

describe("notas manuais", () => {
  it("agrícola soma no estoque do produtor; loja soma na loja", () => {
    const p = montar({
      posicoes: [compra({ item: "FOX", q: 10, v: 90 })],
      aplicacoes: [uso({ nome: "FOX", q: 12 })],
      notas: [
        nota({}),
        nota({ id: "m2", destino: "loja", categoria: "racao", produto: "Ração", valor: 50 }),
      ],
    });
    expect(p.agricola).toHaveLength(1);
    expect(p.agricola[0]).toMatchObject({ comprado: 20, usado: 12, saldo: 8, custo_medio: 9.5 });
    expect(resumoLoja(p.loja).total).toBe(50);
  });

  it("número igual ao de uma nota da CAPAL é avisado, mesmo escrito diferente", () => {
    const p = montar({
      posicoes: [compra({ item: "FOX", q: 1, v: 1, nf: "2149529" })],
      notas: [
        nota({ id: "igual", numero: "NF 0021.49529" }),
        nota({ id: "outra", numero: "77" }),
        nota({ id: "vazia" }),
      ],
    });
    expect(p.avisos.notas_repetidas).toEqual(["igual"]);
    expect(Object.keys(p.numeros_capal)).toEqual(["2149529"]);
  });
});
