// Definições compartilhadas (navegador e servidor) do assistente de importação:
// que tipos de dado cada módulo aceita, os campos de destino e os nomes de
// coluna que costumam aparecer nas planilhas.

export type Modulo = "financeiro" | "producao";
export type TipoCampo = "texto" | "numero" | "data" | "inteiro";

export interface CampoDestino {
  chave: string;
  rotulo: string;
  tipo: TipoCampo;
  obrigatorio?: boolean;
  sinonimos: string[];
}

export interface TipoImportacao {
  id: string;
  modulo: Modulo;
  rotulo: string;
  destino: string;
  descricao: string;
  /** false = reconhecido, mas o ERP ainda não tem estrutura para gravá-lo */
  suportado: boolean;
  faltando?: string;
  usaMatricula?: boolean;
  usaConta?: boolean;
  usaSafra?: boolean;
  usaAno?: boolean;
  campos: CampoDestino[];
}

export const MESES_CHAVE = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];
const NOMES_MES = [
  ["janeiro"],
  ["fevereiro"],
  ["marco"],
  ["abril"],
  ["maio"],
  ["junho"],
  ["julho"],
  ["agosto"],
  ["setembro"],
  ["outubro"],
  ["novembro"],
  ["dezembro"],
];
const camposMeses: CampoDestino[] = MESES_CHAVE.map((m, i) => ({
  chave: m,
  rotulo: m.toUpperCase(),
  tipo: "numero",
  sinonimos: [m, ...NOMES_MES[i]!],
}));

export const TIPOS: TipoImportacao[] = [
  {
    id: "extrato",
    modulo: "financeiro",
    rotulo: "Extrato / movimentações bancárias",
    destino: "Extrato bancário (classificação do fluxo de caixa)",
    descricao: "Data, histórico, fornecedor e valor de cada movimento",
    suportado: true,
    usaConta: true,
    campos: [
      { chave: "data", rotulo: "Data", tipo: "data", obrigatorio: true, sinonimos: ["data", "dt", "data lancamento", "data movimento", "dtposted"] },
      { chave: "historico", rotulo: "Histórico", tipo: "texto", sinonimos: ["lancamento", "historico", "descricao lancamento", "trntype", "operacao"] },
      { chave: "fornecedor", rotulo: "Fornecedor / detalhes", tipo: "texto", sinonimos: ["detalhes", "fornecedor", "favorecido", "memo", "nome", "beneficiario", "descricao"] },
      { chave: "valor", rotulo: "Valor (sinal = entrada/saída)", tipo: "numero", obrigatorio: true, sinonimos: ["valor", "valor r", "montante", "trnamt", "quantia"] },
      { chave: "tipo", rotulo: "Tipo (C/D)", tipo: "texto", sinonimos: ["tipo lancamento", "tipo", "c d", "natureza", "debito credito"] },
      { chave: "categoria", rotulo: "Categoria", tipo: "texto", sinonimos: ["categoria", "classificacao"] },
      { chave: "observacao", rotulo: "Observação", tipo: "texto", sinonimos: ["observacao", "obs", "complemento"] },
    ],
  },
  {
    id: "contas_pagar",
    modulo: "financeiro",
    rotulo: "Contas a pagar (previsão por grupo e mês)",
    destino: "Contas a pagar — matriz de previsão",
    descricao: "Grupo, natureza e valor de cada mês (JAN…DEZ ou mês + valor)",
    suportado: true,
    usaAno: true,
    campos: [
      { chave: "grupo", rotulo: "Grupo", tipo: "texto", obrigatorio: true, sinonimos: ["grupo", "conta", "despesa", "centro de custo"] },
      { chave: "natureza", rotulo: "Natureza", tipo: "texto", sinonimos: ["natureza", "classe"] },
      { chave: "ano", rotulo: "Ano", tipo: "inteiro", sinonimos: ["ano", "exercicio"] },
      { chave: "mes", rotulo: "Mês (formato longo)", tipo: "inteiro", sinonimos: ["mes", "competencia"] },
      { chave: "valor", rotulo: "Valor (formato longo)", tipo: "numero", sinonimos: ["valor", "previsto", "total"] },
      ...camposMeses,
    ],
  },
  {
    id: "contas_receber_capal",
    modulo: "financeiro",
    rotulo: "Quadro CAPAL mensal (consolidado)",
    destino: "Contas a pagar — quadro CAPAL (consolidado; matrícula só como origem)",
    descricao: "Valor de cada mês; a coluna matrícula é opcional e serve só para auditoria",
    suportado: true,
    usaAno: true,
    campos: [
      { chave: "matricula", rotulo: "Matrícula (origem, opcional)", tipo: "texto", sinonimos: ["matricula", "matricula capal", "cooperado"] },
      { chave: "ano", rotulo: "Ano", tipo: "inteiro", sinonimos: ["ano"] },
      { chave: "mes", rotulo: "Mês (formato longo)", tipo: "inteiro", sinonimos: ["mes"] },
      { chave: "valor", rotulo: "Valor (formato longo)", tipo: "numero", sinonimos: ["valor"] },
      ...camposMeses,
    ],
  },
  {
    id: "saldos",
    modulo: "financeiro",
    rotulo: "Saldos históricos",
    destino: "—",
    descricao: "Saldo de conta por data",
    suportado: false,
    faltando:
      "O Financeiro não tem tabela de saldos históricos por data; gravar aqui alteraria o saldo das contas atuais. É preciso criar essa estrutura antes de importar.",
    campos: [
      { chave: "data", rotulo: "Data", tipo: "data", sinonimos: ["data"] },
      { chave: "saldo", rotulo: "Saldo", tipo: "numero", obrigatorio: true, sinonimos: ["saldo", "saldo final", "saldo anterior", "saldo do dia"] },
    ],
  },
  {
    id: "titulos_pagar",
    modulo: "financeiro",
    rotulo: "Contas a pagar (títulos individuais)",
    destino: "Títulos financeiros — contas a pagar (títulos individuais)",
    descricao: "Fornecedor, documento, datas, valor do título, pago, pendente e status (várias matrículas no mesmo arquivo)",
    suportado: true,
    campos: [
      { chave: "contraparte", rotulo: "Fornecedor", tipo: "texto", sinonimos: ["fornecedor", "credor", "favorecido", "empresa"] },
      { chave: "documento", rotulo: "Documento", tipo: "texto", sinonimos: ["documento", "doc", "titulo", "n documento", "numero", "nf", "nota fiscal", "duplicata"] },
      { chave: "descricao", rotulo: "Descrição", tipo: "texto", sinonimos: ["descricao", "historico", "referente"] },
      { chave: "data_emissao", rotulo: "Emissão", tipo: "data", sinonimos: ["emissao", "data emissao", "dt emissao"] },
      { chave: "data_vencimento", rotulo: "Vencimento", tipo: "data", sinonimos: ["vencimento", "data vencimento", "dt vencimento", "venc"] },
      { chave: "valor_titulo", rotulo: "Valor do título", tipo: "numero", obrigatorio: true, sinonimos: ["valor titulo", "valor", "valor original", "valor total"] },
      { chave: "valor_pago", rotulo: "Valor pago", tipo: "numero", sinonimos: ["valor pago", "pago", "recebido", "valor recebido", "baixado"] },
      { chave: "valor_pendente", rotulo: "Valor pendente", tipo: "numero", sinonimos: ["valor pendente", "pendente", "saldo", "em aberto", "a pagar", "a receber"] },
      { chave: "status", rotulo: "Status", tipo: "texto", sinonimos: ["status", "situacao"] },
      { chave: "matricula", rotulo: "Matrícula (origem, opcional)", tipo: "texto", sinonimos: ["matricula", "matricula capal", "cooperado"] },
    ],
  },
  {
    id: "titulos_receber",
    modulo: "financeiro",
    rotulo: "Contas a receber (títulos individuais)",
    destino: "Títulos financeiros — contas a receber (títulos individuais)",
    descricao: "Cliente, documento, datas, valor do título, pago, pendente e status (várias matrículas no mesmo arquivo)",
    suportado: true,
    campos: [
      { chave: "contraparte", rotulo: "Cliente", tipo: "texto", sinonimos: ["cliente", "comprador", "sacado", "devedor"] },
      { chave: "documento", rotulo: "Documento", tipo: "texto", sinonimos: ["documento", "doc", "titulo", "n documento", "numero", "nf", "nota fiscal", "duplicata"] },
      { chave: "descricao", rotulo: "Descrição", tipo: "texto", sinonimos: ["descricao", "historico", "referente"] },
      { chave: "data_emissao", rotulo: "Emissão", tipo: "data", sinonimos: ["emissao", "data emissao", "dt emissao"] },
      { chave: "data_vencimento", rotulo: "Vencimento", tipo: "data", sinonimos: ["vencimento", "data vencimento", "dt vencimento", "venc"] },
      { chave: "valor_titulo", rotulo: "Valor do título", tipo: "numero", obrigatorio: true, sinonimos: ["valor titulo", "valor", "valor original", "valor total"] },
      { chave: "valor_pago", rotulo: "Valor pago", tipo: "numero", sinonimos: ["valor pago", "pago", "recebido", "valor recebido", "baixado"] },
      { chave: "valor_pendente", rotulo: "Valor pendente", tipo: "numero", sinonimos: ["valor pendente", "pendente", "saldo", "em aberto", "a pagar", "a receber"] },
      { chave: "status", rotulo: "Status", tipo: "texto", sinonimos: ["status", "situacao"] },
      { chave: "matricula", rotulo: "Matrícula (origem, opcional)", tipo: "texto", sinonimos: ["matricula", "matricula capal", "cooperado"] },
    ],
  },
  {
    id: "glebas",
    modulo: "producao",
    rotulo: "Glebas da safra (RESUMO)",
    destino: "Produção — glebas da safra",
    descricao: "Código, imóvel, área, cultura, cultivar e propósito",
    suportado: true,
    usaSafra: true,
    campos: [
      { chave: "codigo", rotulo: "Gleba (código)", tipo: "texto", obrigatorio: true, sinonimos: ["gleba", "codigo", "cod gleba", "codigo gleba"] },
      { chave: "imovel", rotulo: "Imóvel", tipo: "texto", obrigatorio: true, sinonimos: ["imovel", "fazenda", "propriedade"] },
      { chave: "talhao", rotulo: "Talhão", tipo: "texto", sinonimos: ["talhao"] },
      { chave: "area_ha", rotulo: "Área (ha)", tipo: "numero", obrigatorio: true, sinonimos: ["area ha", "area", "hectares", "ha"] },
      { chave: "area_alq", rotulo: "Área (alq)", tipo: "numero", sinonimos: ["area alq", "alqueires", "alq"] },
      { chave: "especie", rotulo: "Cultura / espécie", tipo: "texto", sinonimos: ["especie", "cultura"] },
      { chave: "cultivar", rotulo: "Cultivar", tipo: "texto", sinonimos: ["cultivar", "variedade"] },
      { chave: "proposito", rotulo: "Propósito", tipo: "texto", sinonimos: ["proposito", "finalidade"] },
    ],
  },
  {
    id: "aplicacoes",
    modulo: "producao",
    rotulo: "Aplicações de insumos por gleba",
    destino: "Produção — aplicações (custos da gleba)",
    descricao: "Gleba, produto, dose, preço, fornecedor e vencimento",
    suportado: true,
    usaSafra: true,
    campos: [
      { chave: "gleba_codigo", rotulo: "Gleba (código)", tipo: "texto", obrigatorio: true, sinonimos: ["gleba", "codigo gleba", "cod gleba"] },
      { chave: "aplicacao", rotulo: "Nº aplicação", tipo: "inteiro", sinonimos: ["aplicacao", "n aplicacao", "passada"] },
      { chave: "data_aplicacao", rotulo: "Data da aplicação", tipo: "data", sinonimos: ["data aplicacao", "data"] },
      { chave: "ingrediente_ativo", rotulo: "Ingrediente ativo", tipo: "texto", sinonimos: ["ingrediente ativo", "principio ativo", "ia"] },
      { chave: "nome_comercial", rotulo: "Produto (nome comercial)", tipo: "texto", obrigatorio: true, sinonimos: ["nome comercial", "produto", "insumo"] },
      { chave: "preco", rotulo: "Preço", tipo: "numero", obrigatorio: true, sinonimos: ["preco", "preco unitario", "valor unitario"] },
      { chave: "unidade_medida", rotulo: "Unidade", tipo: "texto", sinonimos: ["unidade", "un", "unidade medida", "um"] },
      { chave: "dose_ha", rotulo: "Dose/ha", tipo: "numero", obrigatorio: true, sinonimos: ["dose ha", "dose", "dose hectare"] },
      { chave: "empresa", rotulo: "Fornecedor", tipo: "texto", sinonimos: ["empresa", "fornecedor"] },
      { chave: "vencimento", rotulo: "Vencimento", tipo: "data", sinonimos: ["vencimento", "data vencimento"] },
      { chave: "status", rotulo: "Situação", tipo: "texto", sinonimos: ["status", "situacao"] },
    ],
  },
  {
    id: "colheita",
    modulo: "producao",
    rotulo: "Colheita (romaneios)",
    destino: "Produção — colheita",
    descricao: "Data, gleba, pesos, umidade, placa e romaneio",
    suportado: true,
    usaSafra: true,
    usaMatricula: true,
    campos: [
      { chave: "data", rotulo: "Data", tipo: "data", obrigatorio: true, sinonimos: ["data", "data colheita"] },
      { chave: "gleba_codigo", rotulo: "Gleba (código)", tipo: "texto", sinonimos: ["gleba", "codigo gleba"] },
      { chave: "viagem", rotulo: "Viagem", tipo: "inteiro", sinonimos: ["viagem", "n viagem"] },
      { chave: "romaneio", rotulo: "Romaneio", tipo: "texto", sinonimos: ["romaneio", "ticket", "nota"] },
      { chave: "cultura", rotulo: "Cultura", tipo: "texto", sinonimos: ["cultura", "produto"] },
      { chave: "proposito", rotulo: "Propósito", tipo: "texto", sinonimos: ["proposito"] },
      { chave: "peso_bruto", rotulo: "Peso bruto (kg)", tipo: "numero", sinonimos: ["peso bruto", "bruto"] },
      { chave: "peso_liquido", rotulo: "Peso líquido (kg)", tipo: "numero", obrigatorio: true, sinonimos: ["peso liquido", "liquido", "peso"] },
      { chave: "umidade", rotulo: "Umidade (%)", tipo: "numero", sinonimos: ["umidade", "umid"] },
      { chave: "placa", rotulo: "Placa", tipo: "texto", sinonimos: ["placa", "caminhao"] },
      { chave: "motorista", rotulo: "Motorista", tipo: "texto", sinonimos: ["motorista"] },
      { chave: "cultivar", rotulo: "Cultivar", tipo: "texto", sinonimos: ["cultivar"] },
      { chave: "imovel", rotulo: "Imóvel", tipo: "texto", sinonimos: ["imovel", "fazenda"] },
      { chave: "destino", rotulo: "Destino", tipo: "texto", sinonimos: ["destino", "armazem"] },
      { chave: "matricula", rotulo: "Matrícula", tipo: "texto", sinonimos: ["matricula", "matricula capal"] },
    ],
  },
  {
    id: "frete",
    modulo: "producao",
    rotulo: "Frete por caminhão",
    destino: "Produção — frete",
    descricao: "Placa, motorista, peso transportado e valor por tonelada",
    suportado: true,
    usaSafra: true,
    campos: [
      { chave: "placa", rotulo: "Placa", tipo: "texto", obrigatorio: true, sinonimos: ["placa", "caminhao"] },
      { chave: "motorista", rotulo: "Motorista", tipo: "texto", sinonimos: ["motorista", "freteiro"] },
      { chave: "peso_total", rotulo: "Peso total (kg)", tipo: "numero", obrigatorio: true, sinonimos: ["peso total", "peso", "kg"] },
      { chave: "valor_tonelada", rotulo: "Valor por tonelada", tipo: "numero", sinonimos: ["valor tonelada", "valor ton", "r ton", "preco ton"] },
      { chave: "valor_total", rotulo: "Valor total", tipo: "numero", sinonimos: ["valor total", "total", "valor frete"] },
    ],
  },
];

export const tiposDoModulo = (m: Modulo) => TIPOS.filter((t) => t.modulo === m);
export const tipoPorId = (id: string) => TIPOS.find((t) => t.id === id);

export function normalizarCabecalho(s: unknown): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Mapeia cabeçalhos → campos de um tipo. Cada coluna vai para no máximo um campo. */
export function mapearColunas(cabecalhos: string[], tipo: TipoImportacao): Record<string, string> {
  const mapa: Record<string, string> = {};
  const usados = new Set<string>();
  const norm = cabecalhos.map(normalizarCabecalho);
  // 1ª passada: igualdade exata; 2ª: o cabeçalho começa com o sinônimo
  for (const exato of [true, false]) {
    for (const campo of tipo.campos) {
      if (Object.values(mapa).includes(campo.chave)) continue;
      for (const sin of campo.sinonimos) {
        const i = norm.findIndex(
          (h, idx) =>
            !usados.has(cabecalhos[idx]!) && h && (exato ? h === sin : h.startsWith(sin + " ")),
        );
        if (i >= 0) {
          mapa[cabecalhos[i]!] = campo.chave;
          usados.add(cabecalhos[i]!);
          break;
        }
      }
    }
  }
  return mapa;
}

/** Pontua quão bem os cabeçalhos casam com o tipo (0 = nada; obrigatórios pesam mais). */
export function pontuar(cabecalhos: string[], tipo: TipoImportacao): number {
  const mapa = mapearColunas(cabecalhos, tipo);
  const campos = new Set(Object.values(mapa));
  const obrig = tipo.campos.filter((c) => c.obrigatorio);
  if (obrig.some((c) => !campos.has(c.chave))) {
    // formato largo (meses em colunas) dispensa mes/valor
    const meses = MESES_CHAVE.filter((m) => campos.has(m)).length;
    if (!(meses >= 3 && obrig.every((c) => campos.has(c.chave) || ["mes", "valor"].includes(c.chave))))
      return 0;
  }
  let p = 0;
  for (const c of tipo.campos) if (campos.has(c.chave)) p += c.obrigatorio ? 3 : 1;
  return p;
}

export type StatusLinha = "novo" | "revisao" | "existente" | "duplicado" | "invalido";

export interface LinhaEnviada {
  linha: number;
  aba?: string | undefined;
  dados: Record<string, string | number | null>;
}

export interface LinhaValidada {
  linha: number;
  aba?: string | undefined;
  rotulo?: string | undefined;
  status: StatusLinha;
  motivos: string[];
  registro: Record<string, unknown>;
}

export interface ContextoImportacao {
  conta_id?: string | null;
  safra_id?: string | null;
  ano?: number | null;
}

export interface ResumoValidacao {
  total: number;
  novo: number;
  revisao: number;
  existente: number;
  duplicado: number;
  invalido: number;
}

export interface ResultadoImportacao {
  importacao_id: string;
  status: "concluida" | "falhou";
  destino: string;
  importados: number;
  duplicados: number;
  rejeitados: number;
  revisao: number;
  excluidos: number;
  erro?: string | undefined;
  rejeitadas: { linha: number; aba?: string | undefined; motivos: string[]; dados?: unknown }[];
}
