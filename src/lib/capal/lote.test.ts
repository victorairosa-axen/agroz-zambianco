import { describe, expect, it } from "vitest";
import {
  compararTitulos,
  hashItem,
  itensDaResposta,
  linhasExtrato,
  linhasPosicoes,
  linhasTitulos,
  problemasDoLote,
  statusFinal,
  titulosBaixadosPorAusencia,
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
  });
});

describe("statusFinal", () => {
  it("erro de gravação rebaixa concluída para parcial", () => {
    expect(statusFinal("concluida", 1)).toBe("parcial");
    expect(statusFinal("concluida", 0)).toBe("concluida");
    expect(statusFinal("falha", 0)).toBe("falha");
  });
});
