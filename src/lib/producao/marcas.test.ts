import { describe, expect, it } from "vitest";
import {
  aindaVale,
  faltaGravar,
  marcaDependente,
  refazerSugestoes,
  type Marca,
  type Proposta,
} from "./marcas";
import { ultimosVencimentos, vencimentoNaGrade } from "./vencimentos";

// dados de exemplo: produtos e fornecedores ilustrativos, não são lançamentos reais
const historico = ultimosVencimentos([
  { nome_comercial: "INSETEX", empresa: "REVENDA", vencimento: "2027-06-30" },
  { nome_comercial: "INSETEX", empresa: "COOP", vencimento: "2027-04-30" },
  { nome_comercial: "OUTROX", empresa: "REVENDA", vencimento: "2027-08-15" },
]);
const dep = vencimentoNaGrade(historico, "2026-12-21");
const linha = (nome_comercial: string, empresa: string, vencimento = "") => ({
  nome_comercial,
  empresa,
  vencimento,
});

describe.each([
  ["linha nova", ""],
  // a sugestão já foi gravada: o banco tem 30/06, e a troca precisa ir para o banco
  ["linha já gravada", "30/06/2027"],
])("vencimento sugerido, %s", (_, gravado) => {
  const aceita = marcaDependente(dep, linha("INSETEX", "REVENDA"), undefined, { gravado: "" })!;
  const marca: Marca = { ...aceita, gravado };
  const trocar = (produto: string, fornecedor: string, m = marca) =>
    marcaDependente(dep, linha(produto, fornecedor, m.valor), m);

  it("aceitar o produto sugere o do par", () => {
    expect(aceita).toMatchObject({ valor: "30/06/2027", origem: "INSETEX" });
  });

  it("trocar o fornecedor, com histórico: recalcula", () => {
    const m = trocar("INSETEX", "COOP");
    expect(m).toMatchObject({ valor: "30/04/2027", gravado });
    expect(faltaGravar(m)).toBe(true);
  });

  it("trocar o fornecedor, sem histórico: limpa", () => {
    const m = trocar("INSETEX", "NUNCA USADO");
    expect(m).toMatchObject({ valor: "", gravado });
    // na linha gravada o vazio precisa ir para o banco; na nova não há o que apagar
    expect(faltaGravar(m)).toBe(gravado !== "");
  });

  it("trocar o produto, com histórico: recalcula", () => {
    expect(trocar("OUTROX", "REVENDA")).toMatchObject({ valor: "15/08/2027", origem: "OUTROX" });
  });

  it("trocar o produto, sem histórico: limpa", () => {
    expect(trocar("OUTROX", "COOP")).toMatchObject({ valor: "" });
  });

  it("depois de limpar, um par com histórico volta a sugerir", () => {
    const limpa = trocar("INSETEX", "NUNCA USADO")!;
    expect(trocar("INSETEX", "COOP", limpa)).toMatchObject({ valor: "30/04/2027" });
  });

  it("mesmo par, só com outra grafia: não refaz a conta", () => {
    expect(trocar("insetex", " Revenda ")).toBe(marca);
  });

  it("vencimento digitado pela pessoa nunca muda", () => {
    // digitou e saiu: a grade tira a marca
    expect(marcaDependente(dep, linha("INSETEX", "COOP", "07/07/2027"), undefined)).toBeUndefined();
    // digitou por cima da sugestão, inclusive o mesmo valor
    expect(
      marcaDependente(dep, linha("INSETEX", "COOP", marca.valor), { ...marca, mexida: true }),
    ).toBeUndefined();
    // o valor da célula já não é o sugerido (ex.: mudou no banco)
    expect(marcaDependente(dep, linha("INSETEX", "COOP", "07/07/2027"), marca)).toBeUndefined();
  });
});

describe("o que não veio de sugestão", () => {
  it("vencimento gravado antes não muda, nem ao aceitar outro produto", () => {
    const l = linha("OUTROX", "REVENDA", "05/01/2027");
    expect(marcaDependente(dep, l, undefined)).toBeUndefined();
    expect(marcaDependente(dep, l, undefined, { gravado: "05/01/2027" })).toBeUndefined();
  });

  it("célula vazia só vira sugestão ao aceitar um produto da lista", () => {
    expect(marcaDependente(dep, linha("INSETEX", "COOP"), undefined)).toBeUndefined();
  });

  it("produto aceito sem fornecedor: fica vazio e preenche quando ele chega", () => {
    const m = marcaDependente(dep, linha("INSETEX", ""), undefined, { gravado: "" })!;
    expect(m.valor).toBe("");
    expect(marcaDependente(dep, linha("INSETEX", "COOP"), m)).toMatchObject({
      valor: "30/04/2027",
    });
  });
});

describe("refazerSugestoes: preço e demais células do produto", () => {
  const numericas = new Set(["preco"]);
  const insetex: Proposta = {
    origem: "INSETEX",
    valores: { preco: "26,00", empresa: "REVENDA" },
    detalhes: { preco: "REVENDA · 20/12/2026" },
  };
  const outrox: Proposta = {
    origem: "OUTROX",
    valores: { preco: "5,00", empresa: "REVENDA" },
    detalhes: { preco: "REVENDA · sem data" },
  };
  const vazia = { nome_comercial: "INSETEX", preco: "0,00", empresa: "", vencimento: "—" };
  const aceitar = (atuais: Record<string, string>, proposta = insetex) =>
    refazerSugestoes({
      marcas: {},
      atuais,
      proposta,
      dependente: dep,
      aceitou: { gravado: () => "", numericas },
    });
  const trocar = (
    marcas: Record<string, Marca | undefined>,
    atuais: Record<string, string>,
    proposta: Proposta,
  ) =>
    refazerSugestoes({
      marcas,
      atuais: { ...atuais, nome_comercial: proposta.origem },
      proposta,
      dependente: dep,
    });

  it("aceitar preenche as vazias, com a origem do preço e do vencimento", () => {
    const { mudam, valores } = aceitar(vazia);
    expect(valores).toMatchObject({ preco: "26,00", empresa: "REVENDA", vencimento: "30/06/2027" });
    expect(mudam["preco"]).toMatchObject({ detalhe: "REVENDA · 20/12/2026", gravado: "" });
    expect(mudam["vencimento"]).toMatchObject({ detalhe: "REVENDA · sem data" });
    expect(mudam["empresa"]?.detalhe).toBeUndefined();
  });

  it("aceitar não toca no preço que a pessoa já tinha digitado", () => {
    const { mudam, valores } = aceitar({ ...vazia, preco: "33,00" });
    expect(valores["preco"]).toBe("33,00");
    expect(mudam).not.toHaveProperty("preco");
  });

  it("trocar o produto troca o que ainda é sugestão", () => {
    const a = aceitar(vazia);
    const b = trocar(a.mudam, a.valores, outrox);
    expect(b.valores).toMatchObject({ preco: "5,00", vencimento: "15/08/2027" });
    expect(b.mudam["preco"]).toMatchObject({ origem: "OUTROX", detalhe: "REVENDA · sem data" });
  });

  it("produto sem histórico limpa a sugestão, e um conhecido volta a preencher", () => {
    const a = aceitar(vazia);
    const b = trocar(a.mudam, a.valores, { origem: "NOVO", valores: {} });
    expect(b.valores).toMatchObject({ preco: "", empresa: "", vencimento: "" });
    // gravada vazia, a tela mostra 0,00 e traço
    const c = trocar(b.mudam, { ...b.valores, preco: "0,00", vencimento: "—" }, outrox);
    expect(c.valores).toMatchObject({
      preco: "5,00",
      empresa: "REVENDA",
      vencimento: "15/08/2027",
    });
  });

  it("preço digitado ou escolhido na lista não é trocado com o produto", () => {
    const a = aceitar(vazia);
    // escolheu: a grade tira a marca, mesmo que o valor seja o sugerido
    const semMarca = { ...a.mudam, preco: undefined };
    expect(trocar(semMarca, a.valores, outrox).valores["preco"]).toBe("26,00");
    // está digitando por cima
    const mexida = { ...a.mudam, preco: { ...a.mudam["preco"]!, mexida: true } };
    expect(trocar(mexida, a.valores, outrox).mudam).not.toHaveProperty("preco");
  });

  it("mesmo produto com outra grafia não muda nada", () => {
    const a = aceitar(vazia);
    const b = trocar(a.mudam, a.valores, { ...insetex, origem: " Insetex " });
    expect(b.mudam).toEqual({});
  });

  it("aindaVale: sugestão vazia continua valendo como 0,00 ou traço", () => {
    const m: Marca = { origem: "NOVO", valor: "", gravado: "" };
    expect([aindaVale(m, "0,00"), aindaVale(m, "—"), aindaVale(m, "12,00")]).toEqual([
      true,
      true,
      false,
    ]);
  });
});
