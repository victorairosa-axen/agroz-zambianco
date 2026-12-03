import { describe, expect, it } from "vitest";
import {
  aPagarDosSaldos,
  bloqueioDaBaixaPorAusencia,
  coincidenciasComPlanilha,
  compararTitulos,
  contagemDeRecusas,
  divergenciasExtrato,
  documentoComparavel,
  hashItem,
  itensDaResposta,
  linhasExtrato,
  linhasPosicoes,
  linhasTitulos,
  MARCA_SUBSTITUIDO,
  novoContadorPosicoes,
  problemasDoLote,
  statusFinal,
  substituicaoDaPlanilha,
  titulosBaixadosPorAusencia,
  titulosConferemComSaldos,
  type LoteCapal,
} from "./lote";

// dados de exemplo, não são da CAPAL
function lote(parcial: Partial<LoteCapal> = {}): LoteCapal {
  return {
    versao: 1,
    matricula: "1234",
    periodo: { inicio: "2026-11-01", fim: "2026-12-01" },
    coleta: {
      iniciada_em: "2026-12-02T06:00:00-03:00",
      concluida_em: "2026-12-02T06:01:00-03:00",
      status: "concluida",
      tipos: ["extrato", "titulos_pagar"],
      erro: null,
      erros_por_tipo: {},
    },
    documentos: [
      {
        tipo: "extrato",
        inicio: "2026-11-01",
        fim: "2026-12-01",
        hash: "ab".repeat(32),
        content_type: "application/json",
        conteudo_json: { itens: [] },
      },
    ],
    extrato: {
      inicio: "2026-11-01",
      fim: "2026-12-01",
      saldo_inicial: "100.00",
      saldo_final: "60.00",
      saldo_confere: true,
      lancamentos: [
        {
          data: "2026-11-03",
          sequencia: 1,
          tipo: "saida",
          historico: "Compra insumo",
          documento: "55",
          valor: "-50.00",
          saldo: "50.00",
        },
        {
          data: "2026-11-04",
          sequencia: 2,
          tipo: "entrada",
          historico: "",
          documento: null,
          valor: "10.00",
          saldo: "60.00",
        },
      ],
    },
    titulos_pagar: {
      inicio: "2026-11-01",
      fim: "2027-12-01",
      total_informado: "300.00",
      total_confere: true,
      titulos: [
        {
          documento: "A1",
          codigo_tipo: "DP",
          descricao: "Duplicata",
          emissao: "2026-10-01",
          vencimento: "2026-12-10",
          valor: "200.00",
          valor_pago: "0",
          pendente: "200.00",
        },
        {
          documento: "A2",
          vencimento: "2027-01-10",
          valor: "100.00",
          valor_pago: "40.00",
          pendente: "60.00",
        },
      ],
    },
    ...parcial,
  };
}

describe("problemasDoLote", () => {
  it("aceita o lote no formato do coletor", () => {
    expect(problemasDoLote(lote())).toEqual([]);
  });

  it("recusa versão, matrícula, período e documento inválidos", () => {
    const p = problemasDoLote({
      ...lote(),
      versao: 2,
      matricula: "12a",
      periodo: { inicio: "2026-12-02", fim: "2026-12-01" },
      documentos: [{ tipo: "outro", inicio: "x", fim: "y", hash: "z", content_type: "" }],
    });
    expect(p.join(" | ")).toMatch(
      /Versão.*Matrícula inválida.*início depois do fim.*tipo desconhecido/,
    );
  });

  it("recusa lançamento sem sequência e título sem vencimento", () => {
    const l = lote();
    l.extrato!.lancamentos[0]!.sequencia = 1.5;
    l.titulos_pagar!.titulos[0]!.vencimento = "10/12/2026";
    const p = problemasDoLote(l);
    expect(p).toContain("Lançamento 1: data, sequência ou valor inválido");
    expect(p).toContain("Título 1: documento ou vencimento inválido");
  });

  it("recusa o que não é objeto", () => {
    expect(problemasDoLote(null)).toEqual(["Lote ausente ou não é um objeto"]);
  });
});

describe("linhasExtrato", () => {
  it("usa valor positivo, sentido no tipo e chave externa estável", () => {
    const [a, b] = linhasExtrato(lote(), "capal-1234");
    expect(a).toMatchObject({
      conta_id: "capal-1234",
      valor: 50,
      tipo: "saida",
      fornecedor: "CAPAL",
      observacao: "Doc. 55",
      ref_externa: "capal|1234|2026-11-03|1",
      saldo_informado: 50,
      origem: "importacao",
    });
    expect(b).toMatchObject({ historico: "Movimento CAPAL", observacao: null, tipo: "entrada" });
  });

  it("não repete a mesma data e sequência", () => {
    const l = lote();
    l.extrato!.lancamentos.push({ ...l.extrato!.lancamentos[0]! });
    expect(linhasExtrato(l, "c")).toHaveLength(2);
  });
});

describe("títulos", () => {
  it("classifica situação e monta a chave da CAPAL", () => {
    const [a, b] = linhasTitulos(lote());
    expect(a).toMatchObject({
      chave: "capal|1234|A1|2026-12-10",
      situacao: "pendente",
      descricao: "DP · Duplicata",
      data_emissao: "2026-10-01",
    });
    expect(b).toMatchObject({
      situacao: "parcial",
      valor_pago: 40,
      valor_pendente: 60,
      data_emissao: null,
    });
  });

  it("parcelas com mesmo documento e vencimento ganham sufixo", () => {
    const l = lote();
    l.titulos_pagar!.titulos.push({ ...l.titulos_pagar!.titulos[0]! });
    expect(linhasTitulos(l).map((t) => t.chave)).toContain("capal|1234|A1|2026-12-10#2");
  });

  it("separa novo, alterado (baixa) e igual", () => {
    const novos = linhasTitulos(lote());
    const r = compararTitulos(novos, [
      {
        chave: "capal|1234|A1|2026-12-10",
        valor_pago: 0,
        valor_pendente: 200,
        situacao: "pendente",
        data_vencimento: "2026-12-10",
      },
      {
        chave: "capal|1234|A2|2027-01-10",
        valor_pago: "0",
        valor_pendente: "100",
        situacao: "pendente",
        data_vencimento: "2027-01-10",
      },
    ]);
    expect([r.inserir.length, r.atualizar.length, r.iguais]).toEqual([0, 1, 1]);
    expect(r.atualizar[0]!.situacao).toBe("parcial");
  });

  it("título aberto que sumiu da resposta, dentro da janela, foi baixado", () => {
    const recebidos = linhasTitulos(lote());
    const baixados = titulosBaixadosPorAusencia(
      [
        {
          chave: "capal|1234|A1|2026-12-10",
          valor_pago: 0,
          valor_pendente: 200,
          situacao: "pendente",
          data_vencimento: "2026-12-10",
        },
        {
          chave: "capal|1234|Z9|2026-11-20",
          valor_pago: 0,
          valor_pendente: 5,
          situacao: "pendente",
          data_vencimento: "2026-11-20",
        },
        {
          chave: "capal|1234|Z8|2026-10-20",
          valor_pago: 0,
          valor_pendente: 5,
          situacao: "pendente",
          data_vencimento: "2026-10-20",
        },
        {
          chave: "capal|1234|Z7|2026-11-21",
          valor_pago: 5,
          valor_pendente: 0,
          situacao: "quitado",
          data_vencimento: "2026-11-21",
        },
      ],
      recebidos,
      { inicio: "2026-11-01", fim: "2027-12-01" },
    );
    expect(baixados).toEqual(["capal|1234|Z9|2026-11-20"]);
  });
});

describe("posições", () => {
  it("acha a lista dentro da resposta e lê campos comuns", () => {
    const resposta = {
      dados: {
        lista: [
          {
            NrRomaneio: 77,
            DataRomaneio: "15/11/2026",
            Produto: "SOJA",
            Safra: "25/26",
            PesoLiquido: "1.234,5",
            Unidade: "KG",
          },
          {
            NrRomaneio: 78,
            DataRomaneio: "2026-11-16T00:00:00",
            Produto: "SOJA",
            PesoLiquido: 900,
          },
        ],
      },
    };
    const [a, b] = linhasPosicoes("1234", "romaneios", resposta, "2026-12-02");
    expect(a).toMatchObject({
      numero: "77",
      chave: "77",
      data_referencia: "2026-11-15",
      produto: "SOJA",
      safra: "25/26",
      quantidade: 1234.5,
      unidade: "KG",
    });
    expect(b).toMatchObject({ data_referencia: "2026-11-16", quantidade: 900, ordem: 1 });
  });

  it("posição do dia usa a data da coleta e hash quando não há número", () => {
    const [a] = linhasPosicoes(
      "1234",
      "saldos",
      { Limite: 10, SaldoFinanceiro: "5.5" },
      "2026-12-02",
    );
    expect(a).toMatchObject({ data_referencia: "2026-12-02", numero: null, valor: 10 });
    expect(a!.chave).toBe(hashItem({ SaldoFinanceiro: "5.5", Limite: 10 }));
  });

  it("itens iguais no mesmo dia não colidem", () => {
    const linhas = linhasPosicoes(
      "1234",
      "saldo_graos",
      [{ Produto: "MILHO" }, { Produto: "MILHO" }],
      "2026-12-02",
    );
    expect(new Set(linhas.map((l) => l.chave)).size).toBe(2);
  });

  it("resposta vazia não gera linha", () => {
    expect(itensDaResposta([])).toEqual([]);
    expect(linhasPosicoes("1", "compras", null, "2026-12-02")).toEqual([]);
    // romaneios e saldo de grãos vieram assim no esqueleto de 02/12/2026
    expect(linhasPosicoes("1", "romaneios", [], "2026-12-02")).toEqual([]);
    expect(linhasPosicoes("1", "saldo_graos", [], "2026-12-02")).toEqual([]);
  });
});

// Formas copiadas do esqueleto da matrícula de teste (02/12/2026); valores de exemplo.
const SALDOS = {
  data: "01/12/2026",
  hora: "08:00",
  listaTipoConta: [
    { codigo: "1", descricao: "Movimento" },
    { codigo: "2", descricao: "Produção" },
  ],
  contaMovimento: 100.5,
  contaProducao: 0,
  listaContaProducao: [],
  contaCapital: 20,
  contaOfertaEstruturada: 0,
  existeOfertaEstruturada: false,
  contaSafra: -3,
  limCredMov: 50,
  limCredPrazo: 60,
  limCredTotal: 110,
  listaSaldoContasPagar: [],
  valorVencidoTotal: 10,
  valorAVencerTotal: 15.25,
  saldosOpcaoVenda: { data: "01/12/2026", listaOpcaoVenda: [] },
  saldosOpcaoVendaAnf: { data: "01/12/2026", listaOpcaoVenda: [] },
};
const VENDAS = {
  data: "01/12/2026",
  listaSaldosProducao: [],
  listaSaldosVendaFutura: [
    {
      codItem: "123",
      veItem: null,
      descricao: "SOJA EXEMPLO",
      qtVendaFutura: 1000,
      qtBloqBanco: null,
      qtVazio: null,
      qtFixado: 400,
      qtDisponivel: 600,
      qtSaldoTot: 1000,
      descrCultura: "SOJA",
    },
  ],
};
const itemCompra = (numNf: number, codItem: string) => ({
  data: "15/11/2026",
  codItem,
  veItem: "",
  descrItem: "ADUBO EXEMPLO",
  codUm: "KG",
  natOper: "5.102",
  numNf,
  codSerieNf: "1",
  nota: String(numNf),
  cabecas: 0,
  quantidade: 500,
  valor: 1234.5,
  codGrItemMat: "10",
  descrGrItemMat: "",
  codCultura: 0,
  descrCultura: "",
});
const compras = (pagina: number, resultados: unknown[]) => ({
  pagina,
  resultados,
  paginasTotais: 2,
  resultadosTotais: 3,
});

describe("posições no formato real da CAPAL", () => {
  it("saldos: uma linha por saldo ou limite, com a data da posição", () => {
    const linhas = linhasPosicoes("1234", "saldos", SALDOS, "2026-12-02");
    expect(linhas.map((l) => l.chave)).toEqual([
      "contaMovimento",
      "contaProducao",
      "contaCapital",
      "contaSafra",
      "contaOfertaEstruturada",
      "limCredMov",
      "limCredPrazo",
      "limCredTotal",
      "valorVencidoTotal",
      "valorAVencerTotal",
    ]);
    expect(linhas[0]).toMatchObject({
      data_referencia: "2026-12-01",
      produto: "Conta movimento",
      valor: 100.5,
      numero: null,
      dados: { campo: "contaMovimento" },
    });
    expect(linhas.find((l) => l.chave === "contaSafra")!.valor).toBe(-3);
    // a lista de tipos de conta não vira posição; booleano e hora também não
    expect(linhas.some((l) => /listaTipoConta|existe|hora/.test(l.chave))).toBe(false);
  });

  it("saldos: campo numérico novo e lista com itens também entram", () => {
    const linhas = linhasPosicoes(
      "1234",
      "saldos",
      { ...SALDOS, contaNova: 7, listaSaldoContasPagar: [{ numDoc: "9", valor: 4 }] },
      "2026-12-02",
    );
    expect(linhas.find((l) => l.chave === "contaNova")).toMatchObject({
      produto: "contaNova",
      valor: 7,
    });
    expect(linhas.find((l) => l.chave.startsWith("listaSaldoContasPagar:"))).toMatchObject({
      valor: 4,
      dados: { _lista: "listaSaldoContasPagar" },
    });
  });

  it("vendas futuras: produto, código e saldo total", () => {
    const [a, ...resto] = linhasPosicoes("1234", "vendas_futuras", VENDAS, "2026-12-02");
    expect(resto).toEqual([]);
    expect(a).toMatchObject({
      chave: "venda_futura:123",
      data_referencia: "2026-12-01",
      numero: "123",
      produto: "SOJA EXEMPLO",
      quantidade: 1000,
      valor: null,
      dados: { qtFixado: 400, qtDisponivel: 600, descrCultura: "SOJA", _lista: "venda_futura" },
    });
  });

  it("vendas futuras: a lista de produção entra separada, sem saldo total usa o primeiro qt", () => {
    const linhas = linhasPosicoes(
      "1234",
      "vendas_futuras",
      { ...VENDAS, listaSaldosProducao: [{ codItem: "123", descricao: "SOJA", qtDisponivel: 70 }] },
      "2026-12-02",
    );
    expect(linhas.map((l) => l.chave)).toEqual(["venda_futura:123", "producao:123"]);
    expect(linhas[1]).toMatchObject({ quantidade: 70, dados: { _lista: "producao" } });
  });

  it("compras: item de nota com data, produto, unidade, quantidade e valor", () => {
    const [a] = linhasPosicoes("1234", "compras", compras(1, [itemCompra(55, "7")]), "2026-12-02");
    expect(a).toMatchObject({
      chave: "55|1|7",
      data_referencia: "2026-11-15",
      numero: "55",
      produto: "ADUBO EXEMPLO",
      unidade: "KG",
      quantidade: 500,
      valor: 1234.5,
    });
  });

  it("compras: páginas com o mesmo contador não repetem chave nem ordem", () => {
    const contador = novoContadorPosicoes();
    const p1 = linhasPosicoes(
      "1234",
      "compras",
      compras(1, [itemCompra(55, "7"), itemCompra(55, "8")]),
      "2026-12-02",
      contador,
    );
    const p2 = linhasPosicoes(
      "1234",
      "compras",
      compras(2, [itemCompra(55, "7")]),
      "2026-12-02",
      contador,
    );
    const todas = [...p1, ...p2];
    expect(todas.map((l) => l.chave)).toEqual(["55|1|7", "55|1|8", "55|1|7#2"]);
    expect(todas.map((l) => l.ordem)).toEqual([0, 1, 2]);
  });
});

describe("títulos × saldos", () => {
  const comSaldos = (pendentes: string[], saldos: unknown = SALDOS) =>
    lote({
      documentos: [
        {
          tipo: "saldos",
          inicio: "2026-12-01",
          fim: "2026-12-01",
          hash: "cd".repeat(32),
          content_type: "application/json",
          conteudo_json: saldos,
        },
      ],
      titulos_pagar: {
        inicio: "2025-12-01",
        fim: "2027-12-01",
        total_informado: null,
        total_confere: true,
        titulos: pendentes.map((p, i) => ({
          documento: `D${i}`,
          codigo_tipo: null,
          descricao: null,
          emissao: null,
          vencimento: "2026-12-10",
          valor: p,
          valor_pago: "0.00",
          pendente: p,
        })),
      },
    });

  it("a pagar da posição de saldos é vencido + a vencer", () => {
    expect(aPagarDosSaldos(SALDOS)).toBe(25.25);
    expect(aPagarDosSaldos({ contaMovimento: 1 })).toBeNull();
    expect(aPagarDosSaldos([])).toBeNull();
  });

  it("confere quando os pendentes somam o a pagar dos saldos", () => {
    expect(titulosConferemComSaldos(comSaldos(["20.00", "5.25"]))).toBe(true);
  });

  it("sem título e com a pagar nos saldos: não confere (leitura perdeu títulos)", () => {
    expect(titulosConferemComSaldos(comSaldos([]))).toBe(false);
  });

  it("sem título e a pagar zerado: confere", () => {
    const zerado = { ...SALDOS, valorVencidoTotal: 0, valorAVencerTotal: 0 };
    expect(titulosConferemComSaldos(comSaldos([], zerado))).toBe(true);
  });

  it("sem saldos, sem títulos ou com erro no tipo: null", () => {
    expect(titulosConferemComSaldos(lote())).toBeNull();
    const l = comSaldos(["1.00"]);
    expect(titulosConferemComSaldos({ ...l, titulos_pagar: null })).toBeNull();
    l.coleta.erros_por_tipo = { saldos: "falhou" };
    expect(titulosConferemComSaldos(l)).toBeNull();
  });
});

describe("statusFinal", () => {
  it("erro de gravação rebaixa concluída para parcial", () => {
    expect(statusFinal("concluida", 1)).toBe("parcial");
    expect(statusFinal("concluida", 0)).toBe("concluida");
    expect(statusFinal("falha", 0)).toBe("falha");
  });
});

// Correções da revisão do ZamRev (2026-12-03); valores de exemplo.
describe("baixa por ausência só com resposta completa", () => {
  const SALDOS_ZERADOS = { data: "01/12/2026", valorVencidoTotal: 0, valorAVencerTotal: 0 };
  const loteTitulos = (
    extra: Partial<NonNullable<LoteCapal["titulos_pagar"]>>,
    saldos?: unknown,
    erros: Record<string, string> = {},
  ): LoteCapal => {
    const base = lote();
    return {
      ...base,
      coleta: { ...base.coleta, erros_por_tipo: erros },
      documentos: saldos
        ? [
            {
              tipo: "saldos",
              inicio: "2026-12-01",
              fim: "2026-12-01",
              hash: "ef".repeat(32),
              content_type: "application/json",
              conteudo_json: saldos,
            },
          ]
        : [],
      titulos_pagar: {
        inicio: "2025-12-01",
        fim: "2027-12-01",
        total_informado: "0.00",
        total_confere: true,
        fatias: 25,
        fatias_sem_total: 0,
        titulos: [],
        ...extra,
      },
    };
  };

  it("resposta sem a linha TOTAL não baixa nada", () => {
    expect(bloqueioDaBaixaPorAusencia(loteTitulos({ total_informado: null }), 3, 1)).toMatch(
      /TOTAL/,
    );
    expect(bloqueioDaBaixaPorAusencia(loteTitulos({ fatias_sem_total: 2 }), 3, 1)).toMatch(
      /2 fatia/,
    );
  });
  it("erro na consulta ou total que não fecha não baixa", () => {
    expect(
      bloqueioDaBaixaPorAusencia(loteTitulos({}, undefined, { titulos_pagar: "x" }), 3, 1),
    ).not.toBeNull();
    expect(bloqueioDaBaixaPorAusencia(loteTitulos({ total_confere: false }), 3, 1)).not.toBeNull();
  });
  it("todos somem de uma vez sem posição de saldos: não baixa", () => {
    expect(bloqueioDaBaixaPorAusencia(loteTitulos({}), 3, 3)).toMatch(/todos/);
    expect(bloqueioDaBaixaPorAusencia(loteTitulos({}), 3, 1)).toBeNull();
  });
  it("todos somem e a posição de saldos confirma zero a pagar: baixa", () => {
    expect(bloqueioDaBaixaPorAusencia(loteTitulos({}, SALDOS_ZERADOS), 3, 3)).toBeNull();
  });
  it("posição de saldos com a pagar e nenhum título lido: não baixa", () => {
    expect(bloqueioDaBaixaPorAusencia(loteTitulos({}, SALDOS), 3, 3)).toMatch(/saldos/);
  });
});

describe("extrato: mesma referência com conteúdo diferente", () => {
  it("aponta a referência que mudou de valor, tipo ou data", () => {
    const linhas = linhasExtrato(lote(), "capal-1234");
    const [a, b] = linhas;
    const gravados = [
      { ref_externa: a!.ref_externa, data: a!.data, tipo: a!.tipo, valor: String(a!.valor) },
      { ref_externa: b!.ref_externa, data: b!.data, tipo: b!.tipo, valor: b!.valor + 1 },
    ];
    expect(divergenciasExtrato(linhas, gravados)).toEqual([b!.ref_externa]);
    expect(divergenciasExtrato(linhas, [])).toEqual([]);
  });
});

describe("títulos em dobro com a planilha", () => {
  it("casa por matrícula, documento comparável, vencimento e valor, um para um", () => {
    const capal = linhasTitulos(lote());
    const t = capal[0]!;
    const planilha = [
      {
        id: "p1",
        documento: `00${t.documento}`,
        data_vencimento: t.data_vencimento,
        valor_titulo: String(t.valor_titulo),
        matricula_origem: "1234",
      },
      {
        id: "p2",
        documento: t.documento,
        data_vencimento: t.data_vencimento,
        valor_titulo: t.valor_titulo + 1,
        matricula_origem: "1234",
      },
      {
        id: "p3",
        documento: t.documento,
        data_vencimento: t.data_vencimento,
        valor_titulo: t.valor_titulo,
        matricula_origem: "9999",
      },
    ];
    expect(coincidenciasComPlanilha(capal, planilha)).toEqual([
      { chave: t.chave, planilha_id: "p1" },
    ]);
    expect(documentoComparavel(" 000123/a ")).toBe("123A");
  });

  it("sem documento dos dois lados não pareia, mesmo com vencimento e valor iguais (R20)", () => {
    const capal = linhasTitulos(lote());
    const t = capal[0]!;
    const semDoc = { ...t, documento: " / " };
    const planilha = [
      {
        id: "p1",
        documento: "",
        data_vencimento: t.data_vencimento,
        valor_titulo: t.valor_titulo,
        matricula_origem: "1234",
      },
      {
        id: "p2",
        documento: null,
        data_vencimento: t.data_vencimento,
        valor_titulo: t.valor_titulo,
        matricula_origem: "1234",
      },
    ];
    expect(coincidenciasComPlanilha([semDoc], planilha)).toEqual([]);
    expect(coincidenciasComPlanilha(capal, planilha)).toEqual([]);
  });

  it("a CAPAL substitui a planilha: o par vira cancelado com a marca, sem apagar (D2)", () => {
    const u = substituicaoDaPlanilha(
      { situacao: "pendente", status_original: "ABERTO" },
      "capal|1234|NF1|2026-12-10",
      "2026-12-03",
    );
    expect(u).toEqual({
      situacao: "cancelado",
      status_original:
        "Substituído pela CAPAL em 2026-12-03 por capal|1234|NF1|2026-12-10 · antes: pendente · ABERTO",
    });
    expect(u.status_original.startsWith(MARCA_SUBSTITUIDO)).toBe(true);
    // não mexe em valores nem apaga: só situação e marca
    expect(Object.keys(u).sort()).toEqual(["situacao", "status_original"]);
    expect(substituicaoDaPlanilha({}, "capal|1|X|2026-01-01", "2026-01-02").status_original).toBe(
      "Substituído pela CAPAL em 2026-01-02 por capal|1|X|2026-01-01",
    );
  });
});

describe("romaneio sem data reconhecida", () => {
  it("não é gravado e é contado", () => {
    const contador = novoContadorPosicoes();
    const linhas = linhasPosicoes(
      "1234",
      "romaneios",
      [
        { nrRomaneio: 1, dtRomaneio: "15/11/2026", pesoLiquido: 10 },
        { nrRomaneio: 2, quando: "ontem", pesoLiquido: 20 },
      ],
      "2026-12-02",
      contador,
    );
    expect(linhas.map((l) => l.numero)).toEqual(["1"]);
    expect(contador.descartados).toBe(1);
  });
});

describe("senha recusada pausa a conta", () => {
  it("a primeira recusa já pausa; login que passa zera a contagem", () => {
    const base = lote();
    const recusado = { ...base, documentos: [], coleta: { ...base.coleta, senha_recusada: true } };
    expect(contagemDeRecusas(0, recusado)).toEqual({ recusas_login: 1, pausar: true });
    expect(contagemDeRecusas(2, base)).toEqual({ recusas_login: 0, pausar: false });
    expect(contagemDeRecusas(0, base)).toBeNull();
    // falha de rede no login: sem documento e sem recusa, nada muda
    expect(contagemDeRecusas(1, { ...base, documentos: [] })).toBeNull();
  });
});
