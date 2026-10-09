// types/index.ts
// Do not rename these, they mirror backend Pydantic models

export interface NfeNota {
  chave: string;
  nsu: string;
  certificado: string;
  emitente_cnpj: string | null;
  emitente_nome: string | null;
  valor: number | null;
  dh_emissao: string | null;
  situacao: string; // cSitNFe: 1 autorizada, 2 denegada, 3 cancelada
  ciencia_protocolo: string | null;
  ciencia_data: string | null;
  confirmacao_protocolo: string | null;
  confirmacao_data: string | null;
  criado_em: string;
}

/** Situação da captura da SEFAZ por certificado (view vw_nfe_status_captura). */
export interface NfeStatusCaptura {
  certificado: string;
  nome: string;
  uf: string | null;
  ativo: boolean;
  documento: string | null;
  tipo_documento: "CNPJ" | "CPF";
  ult_nsu: string | null;
  nsu_atualizado_em: string | null;
  notas: number;
  ultima_nota: string | null;
  ultima_sincronizacao: string | null;
  ultimo_status: "ok" | "erro" | null;
  ultimo_detalhe: string | null;
  ultimas_notas_novas: number | null;
}

export interface NfeSincronizacao {
  id: string;
  certificado: string | null;
  origem: string;
  iniciada_em: string;
  concluida_em: string | null;
  notas_recebidas: number;
  notas_novas: number;
  ult_nsu: string | null;
  status: string;
  detalhe: string | null;
}

export interface NfeCertificado {
  arquivo: string;
  nome: string;
  cnpj: string | null;
  cpf: string | null;
  uf: string | null;
  ativo: boolean;
  ult_nsu: string | null;
  nsu_atualizado_em: string | null;
}

export type PapelUsuario = "admin" | "gestor" | "operador";

export interface Perfil {
  id: string;
  nome: string;
  email: string;
  papel: PapelUsuario;
  ativo: boolean;
  avatar_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Fazenda {
  id: string;
  nome: string;
  localizacao: string;
  area_total_hectares: number;
  created_at: string;
}

export interface Talhao {
  id: string;
  fazenda_id: string;
  nome: string;
  area_hectares: number;
  coordenadas: { type: string; coordinates: number[][][] }; // GeoJSON.Polygon
  created_at: string;
}

export interface Safra {
  id: string;
  nome: string;
  ano_inicio: number;
  ano_fim: number;
  created_at: string;
}

export interface Cultivo {
  id: string;
  nome: string;
  created_at: string;
}

export interface TalhaoCultivo {
  id: string;
  talhao_id: string;
  safra_id: string;
  cultivo_id: string;
  area_plantada_hectares: number;
  status: string;
}

export interface CategoriaDespesa {
  id: string;
  nome: string;
}

export interface Orcamento {
  id: string;
  fazenda_id: string;
  talhao_id?: string;
  safra_id?: string;
  cultivo_id?: string;
  categoria_id?: string;
  insumo_id?: string;
  valor_orcado: number;
  ano: number;
  mes?: number;
}

export interface Lancamento {
  id: string;
  fazenda_id: string;
  talhao_id?: string;
  safra_id?: string;
  cultivo_id?: string;
  categoria_id: string;
  tipo: "pagar" | "receber";
  descricao: string;
  valor: number;
  data_vencimento: string;
  data_baixa?: string;
  status: "programado" | "baixado";
  nota_fiscal_url?: string;
  created_at: string;
}

export interface Insumo {
  id: string;
  nome: string;
  unidade_medida: string;
  categoria_id: string;
  preco_unitario: number;
}

export interface EstoqueInsumo {
  id: string;
  insumo_id: string;
  fazenda_id: string;
  talhao_id?: string;
  safra_id?: string;
  cultivo_id?: string;
  quantidade_estoque: number;
  quantidade_orcada: number;
  quantidade_consumida: number;
}

export interface MovimentacaoInsumo {
  id: string;
  estoque_insumo_id: string;
  tipo: "entrada" | "saida" | "apropriacao";
  quantidade: number;
  valor_unitario: number;
  valor_total: number;
  lancamento_id?: string;
  data_movimentacao: string;
  obs?: string;
}

export interface Maquina {
  id: string;
  fazenda_id: string;
  nome: string;
  tipo: string;
  valor_inicial: number;
  valor_atual: number;
  km_atual: number;
  depreciacao_percentual: number;
  depreciacao_intervalo_km: number;
  patrimonio?: string | null;
  marca?: string | null;
  modelo?: string | null;
  placa?: string | null;
  ano_fabricacao?: number | null;
  ativo?: boolean;
  horimetro_atual?: number;
  combustivel_padrao?: string | null;
  observacoes?: string | null;
}

export interface Funcionario {
  id: string;
  fazenda_id: string;
  nome: string;
  cpf: string;
  cargo: string;
  salario_base: number;
  data_admissao: string;
  data_demissao?: string;
  ativo: boolean;
}

export interface FolhaPagamento {
  id: string;
  funcionario_id: string;
  funcionario_nome?: string | null;
  fazenda_id: string;
  mes: number;
  ano: number;
  salario_bruto: number;
  descontos: number;
  salario_liquido: number;
  status: "pendente" | "pago";
  data_pagamento?: string;
}
