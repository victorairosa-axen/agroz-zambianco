import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  abreviarMoeda,
  abreviarTextoMoeda,
  avancarEtapa,
  formatarNumero,
  inicioAssistente,
  irParaEtapa,
  partirDigitos,
  podeIrPara,
  progressoAssistente,
  proximoEstadoSalvar,
  voltarEtapa,
} from "./logica";
import { NumeroAnimado } from "./NumeroAnimado";

describe("formatarNumero (pt-BR)", () => {
  it("formata inteiro, decimal, moeda, centavos e percentual", () => {
    expect(formatarNumero(1234567)).toBe("1.234.567");
    expect(formatarNumero(3.14159, "decimal")).toBe("3,1");
    expect(formatarNumero(1234.56, "moeda")).toBe("R$ 1.234,56");
    expect(formatarNumero(123456, "centavos")).toBe("R$ 1.234,56");
    expect(formatarNumero(60, "percentual")).toBe("60,0%");
    expect(formatarNumero(5, (v) => `${v} un.`)).toBe("5 un.");
  });
  it("valor inválido vira travessão", () => {
    expect(formatarNumero(Number.NaN)).toBe("—");
    expect(formatarNumero(Number.POSITIVE_INFINITY, "moeda")).toBe("—");
  });
});

describe("partirDigitos", () => {
  it("separa dígitos de separadores e conta as chaves pela direita", () => {
    const p = partirDigitos("1.234");
    expect(p.map((c) => c.digito)).toEqual([1, null, 2, 3, 4]);
    expect(p.at(-1)?.chave).toBe("d0");
    expect(p[1]?.chave).toBe("s3");
    // a casa das unidades mantém a chave quando o número cresce
    expect(partirDigitos("12.345").at(-1)?.chave).toBe("d0");
  });
});

describe("assistente em etapas", () => {
  it("só avança quando a etapa é válida", () => {
    const e0 = inicioAssistente();
    expect(avancarEtapa(e0, 3, false)).toBe(e0);
    const e1 = avancarEtapa(e0, 3, true);
    expect(e1).toEqual({ atual: 1, concluidas: [0], direcao: 1 });
  });
  it("não passa da última etapa e conclui a última", () => {
    let e = inicioAssistente();
    for (let i = 0; i < 5; i++) e = avancarEtapa(e, 3, true);
    expect(e.atual).toBe(2);
    expect(e.concluidas).toEqual([0, 1, 2]);
    expect(progressoAssistente(e, 3)).toBe(100);
  });
  it("volta para uma etapa concluída e pode retornar à frente", () => {
    let e = avancarEtapa(avancarEtapa(inicioAssistente(), 4, true), 4, true); // atual 2, concluídas 0,1
    expect(podeIrPara(e, 0)).toBe(true);
    expect(podeIrPara(e, 2)).toBe(false); // já está nela
    expect(podeIrPara(e, 3)).toBe(false); // a 2 ainda não foi concluída
    e = irParaEtapa(e, 0);
    expect(e).toMatchObject({ atual: 0, direcao: -1 });
    expect(podeIrPara(e, 1)).toBe(true);
    expect(podeIrPara(e, 2)).toBe(true); // 0 e 1 concluídas: libera a primeira pendente
    expect(podeIrPara(e, 3)).toBe(false);
    expect(irParaEtapa(e, 3)).toBe(e);
    e = irParaEtapa(e, 2);
    expect(e).toMatchObject({ atual: 2, direcao: 1 });
  });
  it("voltar na primeira etapa não faz nada", () => {
    const e = inicioAssistente();
    expect(voltarEtapa(e)).toBe(e);
    expect(voltarEtapa(avancarEtapa(e, 3, true))).toMatchObject({ atual: 0, direcao: -1 });
  });
  it("progresso conta etapas concluídas", () => {
    expect(progressoAssistente(inicioAssistente(), 4)).toBe(0);
    expect(progressoAssistente(avancarEtapa(inicioAssistente(), 4, true), 4)).toBe(25);
    expect(progressoAssistente(inicioAssistente(), 0)).toBe(0);
  });
});

describe("botão salvar", () => {
  it("percorre salvar → salvando → salvo → ocioso", () => {
    let s = proximoEstadoSalvar("ocioso", "clicar");
    expect(s).toBe("salvando");
    s = proximoEstadoSalvar(s, "ok");
    expect(s).toBe("salvo");
    expect(proximoEstadoSalvar(s, "tempo")).toBe("ocioso");
  });
  it("ignora clique durante o salvamento", () => {
    expect(proximoEstadoSalvar("salvando", "clicar")).toBe("salvando");
    expect(proximoEstadoSalvar("salvando", "tempo")).toBe("salvando");
  });
  it("falha vai para erro e permite tentar de novo", () => {
    const s = proximoEstadoSalvar("salvando", "falha");
    expect(s).toBe("erro");
    expect(proximoEstadoSalvar(s, "clicar")).toBe("salvando");
    expect(proximoEstadoSalvar(s, "tempo")).toBe("ocioso");
    expect(proximoEstadoSalvar("ocioso", "ok")).toBe("ocioso");
  });
});

describe("NumeroAnimado", () => {
  it("entrega o texto inteiro ao leitor de tela e uma coluna por dígito", () => {
    const html = renderToStaticMarkup(
      createElement(NumeroAnimado, { valor: 1234.56, formato: "moeda" }),
    );
    expect(html).toContain('aria-label="R$ 1.234,56"');
    expect(html.match(/class="na__col"/g)).toHaveLength(6);
  });
});

describe("abreviarMoeda (KPI compacto do celular)", () => {
  it("abrevia milhão, bilhão e milhar alto com uma casa", () => {
    expect(abreviarMoeda(1_234_567)).toBe("R$ 1,2 mi");
    expect(abreviarMoeda(3_400_000_000)).toBe("R$ 3,4 bi");
    expect(abreviarMoeda(123_456)).toBe("R$ 123,5 mil");
    expect(abreviarMoeda(2_000_000)).toBe("R$ 2 mi");
  });
  it("mantém o valor cheio abaixo de R$ 100 mil e trata negativo", () => {
    expect(abreviarMoeda(99_999.5)).toBe("R$ 99.999,50");
    expect(abreviarMoeda(-1_500_000)).toBe("-R$ 1,5 mi");
    expect(abreviarMoeda(Number.NaN)).toBe("—");
  });
});

describe("abreviarTextoMoeda", () => {
  it("abrevia texto em reais já formatado e ignora o resto", () => {
    expect(abreviarTextoMoeda("R$ 1.234.567,89")).toBe("R$ 1,2 mi");
    expect(abreviarTextoMoeda("-R$ 2.500.000")).toBe("-R$ 2,5 mi");
    expect(abreviarTextoMoeda("R$ 9.999,00")).toBeNull();
    expect(abreviarTextoMoeda("1.234.567")).toBeNull();
    expect(abreviarTextoMoeda("12 sc/ha")).toBeNull();
  });
});
