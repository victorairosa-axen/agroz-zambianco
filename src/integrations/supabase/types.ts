export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      abastecimentos: {
        Row: {
          combustivel: string
          created_at: string
          data: string
          fazenda_id: string | null
          fornecedor: string | null
          horimetro: number | null
          id: string
          km: number | null
          lancamento_financeiro_id: string | null
          litros: number
          maquina_id: string
          motorista: string | null
          observacoes: string | null
          origem: string
          preco_litro: number
          updated_at: string
          valor_total: number
        }
        Insert: {
          combustivel?: string
          created_at?: string
          data?: string
          fazenda_id?: string | null
          fornecedor?: string | null
          horimetro?: number | null
          id?: string
          km?: number | null
          lancamento_financeiro_id?: string | null
          litros: number
          maquina_id: string
          motorista?: string | null
          observacoes?: string | null
          origem?: string
          preco_litro: number
          updated_at?: string
          valor_total?: number
        }
        Update: {
          combustivel?: string
          created_at?: string
          data?: string
          fazenda_id?: string | null
          fornecedor?: string | null
          horimetro?: number | null
          id?: string
          km?: number | null
          lancamento_financeiro_id?: string | null
          litros?: number
          maquina_id?: string
          motorista?: string | null
          observacoes?: string | null
          origem?: string
          preco_litro?: number
          updated_at?: string
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "abastecimentos_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abastecimentos_lancamento_financeiro_id_fkey"
            columns: ["lancamento_financeiro_id"]
            isOneToOne: false
            referencedRelation: "lancamentos_financeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abastecimentos_maquina_id_fkey"
            columns: ["maquina_id"]
            isOneToOne: false
            referencedRelation: "maquinas"
            referencedColumns: ["id"]
          },
        ]
      }
      capal_matriculas: {
        Row: {
          ano: number
          id: string
          matricula: string | null
          mes: number
          valor: number
        }
        Insert: {
          ano: number
          id?: string
          matricula?: string | null
          mes: number
          valor?: number
        }
        Update: {
          ano?: number
          id?: string
          matricula?: string | null
          mes?: number
          valor?: number
        }
        Relationships: []
      }
      categorias_despesa: {
        Row: {
          created_at: string
          id: string
          nome: string
        }
        Insert: {
          created_at?: string
          id?: string
          nome: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      categorias_extrato: {
        Row: {
          nome: string
        }
        Insert: {
          nome: string
        }
        Update: {
          nome?: string
        }
        Relationships: []
      }
      categorias_financeiras: {
        Row: {
          ativo: boolean
          cor: string
          created_at: string
          id: string
          nome: string
          tipo: string
        }
        Insert: {
          ativo?: boolean
          cor?: string
          created_at?: string
          id?: string
          nome: string
          tipo: string
        }
        Update: {
          ativo?: boolean
          cor?: string
          created_at?: string
          id?: string
          nome?: string
          tipo?: string
        }
        Relationships: []
      }
      centros_custo: {
        Row: {
          ativo: boolean
          created_at: string
          descricao: string | null
          id: string
          nome: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
        }
        Relationships: []
      }
      compras_combustivel: {
        Row: {
          combustivel: string
          created_at: string
          data: string
          documento: string | null
          fazenda_id: string | null
          fornecedor: string | null
          id: string
          lancamento_financeiro_id: string | null
          litros: number
          observacoes: string | null
          preco_litro: number
          updated_at: string
          valor_total: number
        }
        Insert: {
          combustivel?: string
          created_at?: string
          data?: string
          documento?: string | null
          fazenda_id?: string | null
          fornecedor?: string | null
          id?: string
          lancamento_financeiro_id?: string | null
          litros: number
          observacoes?: string | null
          preco_litro: number
          updated_at?: string
          valor_total?: number
        }
        Update: {
          combustivel?: string
          created_at?: string
          data?: string
          documento?: string | null
          fazenda_id?: string | null
          fornecedor?: string | null
          id?: string
          lancamento_financeiro_id?: string | null
          litros?: number
          observacoes?: string | null
          preco_litro?: number
          updated_at?: string
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "compras_combustivel_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compras_combustivel_lancamento_financeiro_id_fkey"
            columns: ["lancamento_financeiro_id"]
            isOneToOne: false
            referencedRelation: "lancamentos_financeiros"
            referencedColumns: ["id"]
          },
        ]
      }
      compras_insumos: {
        Row: {
          categoria: string
          created_at: string
          data: string
          estoque_insumo_id: string | null
          fazenda_id: string | null
          fornecedor: string | null
          id: string
          insumo_id: string
          lancamento_financeiro_id: string | null
          maquina_id: string | null
          movimentacao_id: string | null
          observacoes: string | null
          quantidade: number
          unidade_medida: string | null
          updated_at: string
          valor_total: number
          valor_unitario: number
        }
        Insert: {
          categoria?: string
          created_at?: string
          data?: string
          estoque_insumo_id?: string | null
          fazenda_id?: string | null
          fornecedor?: string | null
          id?: string
          insumo_id: string
          lancamento_financeiro_id?: string | null
          maquina_id?: string | null
          movimentacao_id?: string | null
          observacoes?: string | null
          quantidade: number
          unidade_medida?: string | null
          updated_at?: string
          valor_total?: number
          valor_unitario: number
        }
        Update: {
          categoria?: string
          created_at?: string
          data?: string
          estoque_insumo_id?: string | null
          fazenda_id?: string | null
          fornecedor?: string | null
          id?: string
          insumo_id?: string
          lancamento_financeiro_id?: string | null
          maquina_id?: string | null
          movimentacao_id?: string | null
          observacoes?: string | null
          quantidade?: number
          unidade_medida?: string | null
          updated_at?: string
          valor_total?: number
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "compras_insumos_estoque_insumo_id_fkey"
            columns: ["estoque_insumo_id"]
            isOneToOne: false
            referencedRelation: "estoque_insumos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compras_insumos_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compras_insumos_insumo_id_fkey"
            columns: ["insumo_id"]
            isOneToOne: false
            referencedRelation: "insumos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compras_insumos_lancamento_financeiro_id_fkey"
            columns: ["lancamento_financeiro_id"]
            isOneToOne: false
            referencedRelation: "lancamentos_financeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compras_insumos_maquina_id_fkey"
            columns: ["maquina_id"]
            isOneToOne: false
            referencedRelation: "maquinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compras_insumos_movimentacao_id_fkey"
            columns: ["movimentacao_id"]
            isOneToOne: false
            referencedRelation: "movimentacoes_insumos"
            referencedColumns: ["id"]
          },
        ]
      }
      compras_orcamento: {
        Row: {
          created_at: string
          estouro: boolean
          grupo: string
          id: string
          justificativa: string | null
          valor: number
        }
        Insert: {
          created_at?: string
          estouro?: boolean
          grupo: string
          id?: string
          justificativa?: string | null
          valor: number
        }
        Update: {
          created_at?: string
          estouro?: boolean
          grupo?: string
          id?: string
          justificativa?: string | null
          valor?: number
        }
        Relationships: []
      }
      contas: {
        Row: {
          agencia: string | null
          ativo: boolean
          banco: string | null
          created_at: string
          id: string
          nome: string
          numero: string | null
          saldo_inicial: number
          tipo: string
        }
        Insert: {
          agencia?: string | null
          ativo?: boolean
          banco?: string | null
          created_at?: string
          id?: string
          nome: string
          numero?: string | null
          saldo_inicial?: number
          tipo?: string
        }
        Update: {
          agencia?: string | null
          ativo?: boolean
          banco?: string | null
          created_at?: string
          id?: string
          nome?: string
          numero?: string | null
          saldo_inicial?: number
          tipo?: string
        }
        Relationships: []
      }
      contas_bancarias: {
        Row: {
          apelido: string | null
          id: string
          nome: string
        }
        Insert: {
          apelido?: string | null
          id: string
          nome: string
        }
        Update: {
          apelido?: string | null
          id?: string
          nome?: string
        }
        Relationships: []
      }
      contas_pagar_previsao: {
        Row: {
          ano: number
          grupo: string
          id: string
          mes: number
          natureza: string | null
          valor: number
        }
        Insert: {
          ano: number
          grupo: string
          id?: string
          mes: number
          natureza?: string | null
          valor?: number
        }
        Update: {
          ano?: number
          grupo?: string
          id?: string
          mes?: number
          natureza?: string | null
          valor?: number
        }
        Relationships: []
      }
      cultivos: {
        Row: {
          created_at: string
          id: string
          nome: string
        }
        Insert: {
          created_at?: string
          id?: string
          nome: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      despesas_veiculos: {
        Row: {
          created_at: string
          data: string
          fazenda_id: string | null
          fornecedor: string | null
          id: string
          lancamento_financeiro_id: string | null
          maquina_id: string
          observacoes: string | null
          tipo: string
          updated_at: string
          valor_total: number
          vencimento: string | null
        }
        Insert: {
          created_at?: string
          data?: string
          fazenda_id?: string | null
          fornecedor?: string | null
          id?: string
          lancamento_financeiro_id?: string | null
          maquina_id: string
          observacoes?: string | null
          tipo?: string
          updated_at?: string
          valor_total?: number
          vencimento?: string | null
        }
        Update: {
          created_at?: string
          data?: string
          fazenda_id?: string | null
          fornecedor?: string | null
          id?: string
          lancamento_financeiro_id?: string | null
          maquina_id?: string
          observacoes?: string | null
          tipo?: string
          updated_at?: string
          valor_total?: number
          vencimento?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "despesas_veiculos_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_veiculos_lancamento_financeiro_id_fkey"
            columns: ["lancamento_financeiro_id"]
            isOneToOne: false
            referencedRelation: "lancamentos_financeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_veiculos_maquina_id_fkey"
            columns: ["maquina_id"]
            isOneToOne: false
            referencedRelation: "maquinas"
            referencedColumns: ["id"]
          },
        ]
      }
      estoque_insumos: {
        Row: {
          created_at: string
          cultivo_id: string | null
          fazenda_id: string
          id: string
          insumo_id: string
          quantidade_consumida: number
          quantidade_estoque: number
          quantidade_orcada: number
          safra_id: string | null
          talhao_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          cultivo_id?: string | null
          fazenda_id: string
          id?: string
          insumo_id: string
          quantidade_consumida?: number
          quantidade_estoque?: number
          quantidade_orcada?: number
          safra_id?: string | null
          talhao_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          cultivo_id?: string | null
          fazenda_id?: string
          id?: string
          insumo_id?: string
          quantidade_consumida?: number
          quantidade_estoque?: number
          quantidade_orcada?: number
          safra_id?: string | null
          talhao_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estoque_insumos_cultivo_id_fkey"
            columns: ["cultivo_id"]
            isOneToOne: false
            referencedRelation: "cultivos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estoque_insumos_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estoque_insumos_insumo_id_fkey"
            columns: ["insumo_id"]
            isOneToOne: false
            referencedRelation: "insumos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estoque_insumos_safra_id_fkey"
            columns: ["safra_id"]
            isOneToOne: false
            referencedRelation: "safras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estoque_insumos_talhao_id_fkey"
            columns: ["talhao_id"]
            isOneToOne: false
            referencedRelation: "talhoes"
            referencedColumns: ["id"]
          },
        ]
      }
      extrato_lancamentos: {
        Row: {
          categoria: string | null
          conta_id: string | null
          created_at: string
          data: string
          fornecedor: string | null
          historico: string | null
          id: string
          importacao_id: string | null
          nota_fiscal_id: string | null
          observacao: string | null
          origem: string
          tipo: string
          updated_at: string
          valor: number
        }
        Insert: {
          categoria?: string | null
          conta_id?: string | null
          created_at?: string
          data: string
          fornecedor?: string | null
          historico?: string | null
          id?: string
          importacao_id?: string | null
          nota_fiscal_id?: string | null
          observacao?: string | null
          origem?: string
          tipo: string
          updated_at?: string
          valor: number
        }
        Update: {
          categoria?: string | null
          conta_id?: string | null
          created_at?: string
          data?: string
          fornecedor?: string | null
          historico?: string | null
          id?: string
          importacao_id?: string | null
          nota_fiscal_id?: string | null
          observacao?: string | null
          origem?: string
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "extrato_lancamentos_categoria_fkey"
            columns: ["categoria"]
            isOneToOne: false
            referencedRelation: "categorias_extrato"
            referencedColumns: ["nome"]
          },
          {
            foreignKeyName: "extrato_lancamentos_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_lancamentos_importacao_id_fkey"
            columns: ["importacao_id"]
            isOneToOne: false
            referencedRelation: "importacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_lancamentos_nota_fiscal_id_fkey"
            columns: ["nota_fiscal_id"]
            isOneToOne: false
            referencedRelation: "notas_fiscais"
            referencedColumns: ["id"]
          },
        ]
      }
      fazendas: {
        Row: {
          area_total_hectares: number | null
          coordenadas: Json | null
          created_at: string
          id: string
          localizacao: string | null
          nome: string
          updated_at: string
        }
        Insert: {
          area_total_hectares?: number | null
          coordenadas?: Json | null
          created_at?: string
          id?: string
          localizacao?: string | null
          nome: string
          updated_at?: string
        }
        Update: {
          area_total_hectares?: number | null
          coordenadas?: Json | null
          created_at?: string
          id?: string
          localizacao?: string | null
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      financiamentos: {
        Row: {
          banco: string
          created_at: string
          dia_base: string | null
          id: string
          item: string | null
          mes_primeira_parcela: number | null
          parcelas: Json
          prazo: string | null
          titulo: string
          valor_contrato: number
        }
        Insert: {
          banco: string
          created_at?: string
          dia_base?: string | null
          id?: string
          item?: string | null
          mes_primeira_parcela?: number | null
          parcelas?: Json
          prazo?: string | null
          titulo: string
          valor_contrato?: number
        }
        Update: {
          banco?: string
          created_at?: string
          dia_base?: string | null
          id?: string
          item?: string | null
          mes_primeira_parcela?: number | null
          parcelas?: Json
          prazo?: string | null
          titulo?: string
          valor_contrato?: number
        }
        Relationships: []
      }
      folha_pagamento: {
        Row: {
          ano: number
          created_at: string
          data_pagamento: string | null
          descontos: number
          fazenda_id: string | null
          funcionario_id: string
          id: string
          mes: number
          salario_bruto: number
          salario_liquido: number
          status: string
        }
        Insert: {
          ano: number
          created_at?: string
          data_pagamento?: string | null
          descontos?: number
          fazenda_id?: string | null
          funcionario_id: string
          id?: string
          mes: number
          salario_bruto?: number
          salario_liquido?: number
          status?: string
        }
        Update: {
          ano?: number
          created_at?: string
          data_pagamento?: string | null
          descontos?: number
          fazenda_id?: string | null
          funcionario_id?: string
          id?: string
          mes?: number
          salario_bruto?: number
          salario_liquido?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "folha_pagamento_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "folha_pagamento_funcionario_id_fkey"
            columns: ["funcionario_id"]
            isOneToOne: false
            referencedRelation: "funcionarios"
            referencedColumns: ["id"]
          },
        ]
      }
      funcionarios: {
        Row: {
          ativo: boolean
          cargo: string | null
          cpf: string | null
          created_at: string
          data_admissao: string | null
          data_demissao: string | null
          fazenda_id: string | null
          id: string
          nome: string
          salario_base: number
        }
        Insert: {
          ativo?: boolean
          cargo?: string | null
          cpf?: string | null
          created_at?: string
          data_admissao?: string | null
          data_demissao?: string | null
          fazenda_id?: string | null
          id?: string
          nome: string
          salario_base?: number
        }
        Update: {
          ativo?: boolean
          cargo?: string | null
          cpf?: string | null
          created_at?: string
          data_admissao?: string | null
          data_demissao?: string | null
          fazenda_id?: string | null
          id?: string
          nome?: string
          salario_base?: number
        }
        Relationships: [
          {
            foreignKeyName: "funcionarios_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_horimetro_maquinas: {
        Row: {
          created_at: string
          data_registro: string
          horimetro: number
          id: string
          maquina_id: string
          obs: string | null
        }
        Insert: {
          created_at?: string
          data_registro?: string
          horimetro: number
          id?: string
          maquina_id: string
          obs?: string | null
        }
        Update: {
          created_at?: string
          data_registro?: string
          horimetro?: number
          id?: string
          maquina_id?: string
          obs?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "historico_horimetro_maquinas_maquina_id_fkey"
            columns: ["maquina_id"]
            isOneToOne: false
            referencedRelation: "maquinas"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_km_maquinas: {
        Row: {
          created_at: string
          data_registro: string
          id: string
          km_registrado: number
          maquina_id: string
          obs: string | null
        }
        Insert: {
          created_at?: string
          data_registro?: string
          id?: string
          km_registrado: number
          maquina_id: string
          obs?: string | null
        }
        Update: {
          created_at?: string
          data_registro?: string
          id?: string
          km_registrado?: number
          maquina_id?: string
          obs?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "historico_km_maquinas_maquina_id_fkey"
            columns: ["maquina_id"]
            isOneToOne: false
            referencedRelation: "maquinas"
            referencedColumns: ["id"]
          },
        ]
      }
      importacoes: {
        Row: {
          arquivo_nome: string | null
          chave_envio: string | null
          conta_id: string | null
          created_at: string
          destino: string | null
          detalhes: Json | null
          duplicados: number
          erros: number
          id: string
          importados: number
          matricula: string | null
          modulo: string | null
          status: string
          tipo: string
          tipo_dado: string | null
          total_registros: number
          usuario: string | null
        }
        Insert: {
          arquivo_nome?: string | null
          chave_envio?: string | null
          conta_id?: string | null
          created_at?: string
          destino?: string | null
          detalhes?: Json | null
          duplicados?: number
          erros?: number
          id?: string
          importados?: number
          matricula?: string | null
          modulo?: string | null
          status?: string
          tipo: string
          tipo_dado?: string | null
          total_registros?: number
          usuario?: string | null
        }
        Update: {
          arquivo_nome?: string | null
          chave_envio?: string | null
          conta_id?: string | null
          created_at?: string
          destino?: string | null
          detalhes?: Json | null
          duplicados?: number
          erros?: number
          id?: string
          importados?: number
          matricula?: string | null
          modulo?: string | null
          status?: string
          tipo?: string
          tipo_dado?: string | null
          total_registros?: number
          usuario?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "importacoes_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "importacoes_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "vw_saldo_contas"
            referencedColumns: ["conta_id"]
          },
        ]
      }
      insumos: {
        Row: {
          categoria_id: string | null
          created_at: string
          id: string
          nome: string
          observacoes: string | null
          preco_unitario: number | null
          unidade_medida: string
        }
        Insert: {
          categoria_id?: string | null
          created_at?: string
          id?: string
          nome: string
          observacoes?: string | null
          preco_unitario?: number | null
          unidade_medida?: string
        }
        Update: {
          categoria_id?: string | null
          created_at?: string
          id?: string
          nome?: string
          observacoes?: string | null
          preco_unitario?: number | null
          unidade_medida?: string
        }
        Relationships: [
          {
            foreignKeyName: "insumos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_despesa"
            referencedColumns: ["id"]
          },
        ]
      }
      lancamentos: {
        Row: {
          categoria_id: string
          created_at: string
          cultivo_id: string | null
          data_baixa: string | null
          data_vencimento: string
          descricao: string
          fazenda_id: string
          id: string
          nota_fiscal_url: string | null
          safra_id: string | null
          status: string
          talhao_id: string | null
          tipo: string
          updated_at: string
          valor: number
        }
        Insert: {
          categoria_id: string
          created_at?: string
          cultivo_id?: string | null
          data_baixa?: string | null
          data_vencimento: string
          descricao: string
          fazenda_id: string
          id?: string
          nota_fiscal_url?: string | null
          safra_id?: string | null
          status?: string
          talhao_id?: string | null
          tipo: string
          updated_at?: string
          valor: number
        }
        Update: {
          categoria_id?: string
          created_at?: string
          cultivo_id?: string | null
          data_baixa?: string | null
          data_vencimento?: string
          descricao?: string
          fazenda_id?: string
          id?: string
          nota_fiscal_url?: string | null
          safra_id?: string | null
          status?: string
          talhao_id?: string | null
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "lancamentos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_despesa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_cultivo_id_fkey"
            columns: ["cultivo_id"]
            isOneToOne: false
            referencedRelation: "cultivos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_safra_id_fkey"
            columns: ["safra_id"]
            isOneToOne: false
            referencedRelation: "safras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_talhao_id_fkey"
            columns: ["talhao_id"]
            isOneToOne: false
            referencedRelation: "talhoes"
            referencedColumns: ["id"]
          },
        ]
      }
      lancamentos_financeiros: {
        Row: {
          categoria_id: string | null
          centro_custo_id: string | null
          conta_id: string | null
          created_at: string
          data_competencia: string
          data_pagamento: string | null
          data_vencimento: string | null
          descricao: string
          documento: string | null
          forma_pagamento: string | null
          id: string
          importacao_id: string | null
          nota_fiscal_id: string | null
          observacoes: string | null
          origem: string
          ref_externa: string | null
          status: string
          tipo: string
          updated_at: string
          valor: number
        }
        Insert: {
          categoria_id?: string | null
          centro_custo_id?: string | null
          conta_id?: string | null
          created_at?: string
          data_competencia?: string
          data_pagamento?: string | null
          data_vencimento?: string | null
          descricao: string
          documento?: string | null
          forma_pagamento?: string | null
          id?: string
          importacao_id?: string | null
          nota_fiscal_id?: string | null
          observacoes?: string | null
          origem?: string
          ref_externa?: string | null
          status?: string
          tipo: string
          updated_at?: string
          valor: number
        }
        Update: {
          categoria_id?: string | null
          centro_custo_id?: string | null
          conta_id?: string | null
          created_at?: string
          data_competencia?: string
          data_pagamento?: string | null
          data_vencimento?: string | null
          descricao?: string
          documento?: string | null
          forma_pagamento?: string | null
          id?: string
          importacao_id?: string | null
          nota_fiscal_id?: string | null
          observacoes?: string | null
          origem?: string
          ref_externa?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "lancamentos_financeiros_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "vw_resumo_categorias"
            referencedColumns: ["categoria_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_centro_custo_id_fkey"
            columns: ["centro_custo_id"]
            isOneToOne: false
            referencedRelation: "centros_custo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "vw_saldo_contas"
            referencedColumns: ["conta_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_importacao_id_fkey"
            columns: ["importacao_id"]
            isOneToOne: false
            referencedRelation: "importacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_nota_fiscal_id_fkey"
            columns: ["nota_fiscal_id"]
            isOneToOne: false
            referencedRelation: "notas_fiscais"
            referencedColumns: ["id"]
          },
        ]
      }
      manutencao_anexos: {
        Row: {
          caminho: string
          created_at: string
          id: string
          manutencao_id: string
          nome_arquivo: string
          tamanho_bytes: number | null
          tipo_mime: string | null
        }
        Insert: {
          caminho: string
          created_at?: string
          id?: string
          manutencao_id: string
          nome_arquivo: string
          tamanho_bytes?: number | null
          tipo_mime?: string | null
        }
        Update: {
          caminho?: string
          created_at?: string
          id?: string
          manutencao_id?: string
          nome_arquivo?: string
          tamanho_bytes?: number | null
          tipo_mime?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "manutencao_anexos_manutencao_id_fkey"
            columns: ["manutencao_id"]
            isOneToOne: false
            referencedRelation: "manutencoes"
            referencedColumns: ["id"]
          },
        ]
      }
      manutencoes: {
        Row: {
          anexo_url: string | null
          created_at: string
          data: string
          descricao: string
          fazenda_id: string | null
          fornecedor: string | null
          horimetro: number | null
          id: string
          km: number | null
          lancamento_financeiro_id: string | null
          maquina_id: string
          observacoes: string | null
          pecas: string | null
          tipo: string
          updated_at: string
          valor_mao_obra: number
          valor_pecas: number
          valor_total: number
        }
        Insert: {
          anexo_url?: string | null
          created_at?: string
          data?: string
          descricao: string
          fazenda_id?: string | null
          fornecedor?: string | null
          horimetro?: number | null
          id?: string
          km?: number | null
          lancamento_financeiro_id?: string | null
          maquina_id: string
          observacoes?: string | null
          pecas?: string | null
          tipo?: string
          updated_at?: string
          valor_mao_obra?: number
          valor_pecas?: number
          valor_total?: number
        }
        Update: {
          anexo_url?: string | null
          created_at?: string
          data?: string
          descricao?: string
          fazenda_id?: string | null
          fornecedor?: string | null
          horimetro?: number | null
          id?: string
          km?: number | null
          lancamento_financeiro_id?: string | null
          maquina_id?: string
          observacoes?: string | null
          pecas?: string | null
          tipo?: string
          updated_at?: string
          valor_mao_obra?: number
          valor_pecas?: number
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "manutencoes_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manutencoes_lancamento_financeiro_id_fkey"
            columns: ["lancamento_financeiro_id"]
            isOneToOne: false
            referencedRelation: "lancamentos_financeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manutencoes_maquina_id_fkey"
            columns: ["maquina_id"]
            isOneToOne: false
            referencedRelation: "maquinas"
            referencedColumns: ["id"]
          },
        ]
      }
      maquinas: {
        Row: {
          ano_fabricacao: number | null
          ativo: boolean
          combustivel_padrao: string | null
          created_at: string
          depreciacao_intervalo_km: number
          depreciacao_percentual: number
          fazenda_id: string | null
          horimetro_atual: number
          id: string
          km_atual: number
          marca: string | null
          modelo: string | null
          nome: string
          observacoes: string | null
          patrimonio: string | null
          placa: string | null
          tipo: string | null
          updated_at: string
          valor_atual: number
          valor_inicial: number
        }
        Insert: {
          ano_fabricacao?: number | null
          ativo?: boolean
          combustivel_padrao?: string | null
          created_at?: string
          depreciacao_intervalo_km?: number
          depreciacao_percentual?: number
          fazenda_id?: string | null
          horimetro_atual?: number
          id?: string
          km_atual?: number
          marca?: string | null
          modelo?: string | null
          nome: string
          observacoes?: string | null
          patrimonio?: string | null
          placa?: string | null
          tipo?: string | null
          updated_at?: string
          valor_atual?: number
          valor_inicial?: number
        }
        Update: {
          ano_fabricacao?: number | null
          ativo?: boolean
          combustivel_padrao?: string | null
          created_at?: string
          depreciacao_intervalo_km?: number
          depreciacao_percentual?: number
          fazenda_id?: string | null
          horimetro_atual?: number
          id?: string
          km_atual?: number
          marca?: string | null
          modelo?: string | null
          nome?: string
          observacoes?: string | null
          patrimonio?: string | null
          placa?: string | null
          tipo?: string | null
          updated_at?: string
          valor_atual?: number
          valor_inicial?: number
        }
        Relationships: [
          {
            foreignKeyName: "maquinas_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
        ]
      }
      movimentacoes_insumos: {
        Row: {
          created_at: string
          data_movimentacao: string
          estoque_insumo_id: string
          id: string
          lancamento_id: string | null
          obs: string | null
          quantidade: number
          tipo: string
          valor_total: number | null
          valor_unitario: number | null
        }
        Insert: {
          created_at?: string
          data_movimentacao?: string
          estoque_insumo_id: string
          id?: string
          lancamento_id?: string | null
          obs?: string | null
          quantidade: number
          tipo: string
          valor_total?: number | null
          valor_unitario?: number | null
        }
        Update: {
          created_at?: string
          data_movimentacao?: string
          estoque_insumo_id?: string
          id?: string
          lancamento_id?: string | null
          obs?: string | null
          quantidade?: number
          tipo?: string
          valor_total?: number | null
          valor_unitario?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "movimentacoes_insumos_estoque_insumo_id_fkey"
            columns: ["estoque_insumo_id"]
            isOneToOne: false
            referencedRelation: "estoque_insumos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimentacoes_insumos_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "lancamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      nfe_certificados: {
        Row: {
          arquivo: string
          ativo: boolean
          cnpj: string | null
          cpf: string | null
          created_at: string
          nome: string
          uf: string | null
        }
        Insert: {
          arquivo: string
          ativo?: boolean
          cnpj?: string | null
          cpf?: string | null
          created_at?: string
          nome: string
          uf?: string | null
        }
        Update: {
          arquivo?: string
          ativo?: boolean
          cnpj?: string | null
          cpf?: string | null
          created_at?: string
          nome?: string
          uf?: string | null
        }
        Relationships: []
      }
      nfe_controle_nsu: {
        Row: {
          atualizado_em: string
          certificado: string
          ult_nsu: string
        }
        Insert: {
          atualizado_em?: string
          certificado: string
          ult_nsu: string
        }
        Update: {
          atualizado_em?: string
          certificado?: string
          ult_nsu?: string
        }
        Relationships: [
          {
            foreignKeyName: "nfe_controle_nsu_certificado_fkey"
            columns: ["certificado"]
            isOneToOne: true
            referencedRelation: "nfe_certificados"
            referencedColumns: ["arquivo"]
          },
          {
            foreignKeyName: "nfe_controle_nsu_certificado_fkey"
            columns: ["certificado"]
            isOneToOne: true
            referencedRelation: "vw_nfe_status_captura"
            referencedColumns: ["certificado"]
          },
        ]
      }
      nfe_notas: {
        Row: {
          certificado: string
          chave: string
          ciencia_data: string | null
          ciencia_protocolo: string | null
          confirmacao_data: string | null
          confirmacao_protocolo: string | null
          criado_em: string
          dh_emissao: string | null
          emitente_cnpj: string | null
          emitente_nome: string | null
          nsu: string
          situacao: string
          valor: number | null
          xml_resumo: string | null
        }
        Insert: {
          certificado: string
          chave: string
          ciencia_data?: string | null
          ciencia_protocolo?: string | null
          confirmacao_data?: string | null
          confirmacao_protocolo?: string | null
          criado_em?: string
          dh_emissao?: string | null
          emitente_cnpj?: string | null
          emitente_nome?: string | null
          nsu: string
          situacao?: string
          valor?: number | null
          xml_resumo?: string | null
        }
        Update: {
          certificado?: string
          chave?: string
          ciencia_data?: string | null
          ciencia_protocolo?: string | null
          confirmacao_data?: string | null
          confirmacao_protocolo?: string | null
          criado_em?: string
          dh_emissao?: string | null
          emitente_cnpj?: string | null
          emitente_nome?: string | null
          nsu?: string
          situacao?: string
          valor?: number | null
          xml_resumo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nfe_notas_certificado_fkey"
            columns: ["certificado"]
            isOneToOne: false
            referencedRelation: "nfe_certificados"
            referencedColumns: ["arquivo"]
          },
          {
            foreignKeyName: "nfe_notas_certificado_fkey"
            columns: ["certificado"]
            isOneToOne: false
            referencedRelation: "vw_nfe_status_captura"
            referencedColumns: ["certificado"]
          },
        ]
      }
      nfe_sincronizacoes: {
        Row: {
          certificado: string | null
          concluida_em: string | null
          detalhe: string | null
          id: string
          iniciada_em: string
          notas_novas: number
          notas_recebidas: number
          origem: string
          status: string
          ult_nsu: string | null
        }
        Insert: {
          certificado?: string | null
          concluida_em?: string | null
          detalhe?: string | null
          id?: string
          iniciada_em?: string
          notas_novas?: number
          notas_recebidas?: number
          origem?: string
          status?: string
          ult_nsu?: string | null
        }
        Update: {
          certificado?: string | null
          concluida_em?: string | null
          detalhe?: string | null
          id?: string
          iniciada_em?: string
          notas_novas?: number
          notas_recebidas?: number
          origem?: string
          status?: string
          ult_nsu?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nfe_sincronizacoes_certificado_fkey"
            columns: ["certificado"]
            isOneToOne: false
            referencedRelation: "nfe_certificados"
            referencedColumns: ["arquivo"]
          },
          {
            foreignKeyName: "nfe_sincronizacoes_certificado_fkey"
            columns: ["certificado"]
            isOneToOne: false
            referencedRelation: "vw_nfe_status_captura"
            referencedColumns: ["certificado"]
          },
        ]
      }
      notas_fiscais: {
        Row: {
          arquivo_url: string | null
          chave_acesso: string | null
          created_at: string
          data_emissao: string | null
          destinatario_cnpj: string | null
          destinatario_nome: string | null
          emitente_cnpj: string | null
          emitente_nome: string | null
          extraido_json: Json | null
          id: string
          importacao_id: string | null
          lancamento_id: string | null
          modelo: string
          natureza_operacao: string | null
          numero: string | null
          origem: string
          payload: Json | null
          serie: string | null
          status: string
          tipo: string
          validado: boolean
          valor_total: number
          xml_conteudo: string | null
        }
        Insert: {
          arquivo_url?: string | null
          chave_acesso?: string | null
          created_at?: string
          data_emissao?: string | null
          destinatario_cnpj?: string | null
          destinatario_nome?: string | null
          emitente_cnpj?: string | null
          emitente_nome?: string | null
          extraido_json?: Json | null
          id?: string
          importacao_id?: string | null
          lancamento_id?: string | null
          modelo?: string
          natureza_operacao?: string | null
          numero?: string | null
          origem?: string
          payload?: Json | null
          serie?: string | null
          status?: string
          tipo?: string
          validado?: boolean
          valor_total?: number
          xml_conteudo?: string | null
        }
        Update: {
          arquivo_url?: string | null
          chave_acesso?: string | null
          created_at?: string
          data_emissao?: string | null
          destinatario_cnpj?: string | null
          destinatario_nome?: string | null
          emitente_cnpj?: string | null
          emitente_nome?: string | null
          extraido_json?: Json | null
          id?: string
          importacao_id?: string | null
          lancamento_id?: string | null
          modelo?: string
          natureza_operacao?: string | null
          numero?: string | null
          origem?: string
          payload?: Json | null
          serie?: string | null
          status?: string
          tipo?: string
          validado?: boolean
          valor_total?: number
          xml_conteudo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notas_fiscais_importacao_id_fkey"
            columns: ["importacao_id"]
            isOneToOne: false
            referencedRelation: "importacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_fiscais_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "lancamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      orcamentos: {
        Row: {
          ano: number
          categoria_id: string | null
          created_at: string
          cultivo_id: string | null
          fazenda_id: string
          id: string
          insumo_id: string | null
          mes: number | null
          safra_id: string
          talhao_id: string | null
          valor_orcado: number
        }
        Insert: {
          ano: number
          categoria_id?: string | null
          created_at?: string
          cultivo_id?: string | null
          fazenda_id: string
          id?: string
          insumo_id?: string | null
          mes?: number | null
          safra_id: string
          talhao_id?: string | null
          valor_orcado: number
        }
        Update: {
          ano?: number
          categoria_id?: string | null
          created_at?: string
          cultivo_id?: string | null
          fazenda_id?: string
          id?: string
          insumo_id?: string | null
          mes?: number | null
          safra_id?: string
          talhao_id?: string | null
          valor_orcado?: number
        }
        Relationships: [
          {
            foreignKeyName: "orcamentos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_despesa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orcamentos_cultivo_id_fkey"
            columns: ["cultivo_id"]
            isOneToOne: false
            referencedRelation: "cultivos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orcamentos_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orcamentos_insumo_fk"
            columns: ["insumo_id"]
            isOneToOne: false
            referencedRelation: "insumos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orcamentos_safra_id_fkey"
            columns: ["safra_id"]
            isOneToOne: false
            referencedRelation: "safras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orcamentos_talhao_id_fkey"
            columns: ["talhao_id"]
            isOneToOne: false
            referencedRelation: "talhoes"
            referencedColumns: ["id"]
          },
        ]
      }
      perfis: {
        Row: {
          ativo: boolean
          avatar_url: string | null
          created_at: string
          email: string
          id: string
          nome: string
          papel: Database["public"]["Enums"]["papel_usuario"]
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          avatar_url?: string | null
          created_at?: string
          email: string
          id: string
          nome: string
          papel?: Database["public"]["Enums"]["papel_usuario"]
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          avatar_url?: string | null
          created_at?: string
          email?: string
          id?: string
          nome?: string
          papel?: Database["public"]["Enums"]["papel_usuario"]
          updated_at?: string
        }
        Relationships: []
      }
      producao_aplicacoes: {
        Row: {
          aplicacao: number | null
          created_at: string
          data_aplicacao: string | null
          dose_alq: number
          dose_ha: number
          empresa: string | null
          extrato_id: string | null
          gleba_id: string
          id: string
          ingrediente_ativo: string | null
          lancamento_id: string | null
          nome_comercial: string | null
          observacao: string | null
          ordem: number
          preco: number
          preco_alq: number
          preco_ha: number
          status: string
          total_alq: number
          total_ha: number
          unidade_medida: string | null
          updated_at: string
          vencimento: string | null
        }
        Insert: {
          aplicacao?: number | null
          created_at?: string
          data_aplicacao?: string | null
          dose_alq?: number
          dose_ha?: number
          empresa?: string | null
          extrato_id?: string | null
          gleba_id: string
          id?: string
          ingrediente_ativo?: string | null
          lancamento_id?: string | null
          nome_comercial?: string | null
          observacao?: string | null
          ordem?: number
          preco?: number
          preco_alq?: number
          preco_ha?: number
          status?: string
          total_alq?: number
          total_ha?: number
          unidade_medida?: string | null
          updated_at?: string
          vencimento?: string | null
        }
        Update: {
          aplicacao?: number | null
          created_at?: string
          data_aplicacao?: string | null
          dose_alq?: number
          dose_ha?: number
          empresa?: string | null
          extrato_id?: string | null
          gleba_id?: string
          id?: string
          ingrediente_ativo?: string | null
          lancamento_id?: string | null
          nome_comercial?: string | null
          observacao?: string | null
          ordem?: number
          preco?: number
          preco_alq?: number
          preco_ha?: number
          status?: string
          total_alq?: number
          total_ha?: number
          unidade_medida?: string | null
          updated_at?: string
          vencimento?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "producao_aplicacoes_extrato_id_fkey"
            columns: ["extrato_id"]
            isOneToOne: false
            referencedRelation: "extrato_lancamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_aplicacoes_gleba_id_fkey"
            columns: ["gleba_id"]
            isOneToOne: false
            referencedRelation: "producao_glebas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_aplicacoes_gleba_id_fkey"
            columns: ["gleba_id"]
            isOneToOne: false
            referencedRelation: "vw_producao_glebas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_aplicacoes_gleba_id_fkey"
            columns: ["gleba_id"]
            isOneToOne: false
            referencedRelation: "vw_producao_produtividade"
            referencedColumns: ["gleba_id"]
          },
          {
            foreignKeyName: "producao_aplicacoes_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "lancamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      producao_colheita: {
        Row: {
          created_at: string
          cultivar: string | null
          cultura: string | null
          data: string
          destino: string | null
          gleba_codigo: string | null
          gleba_id: string | null
          id: string
          imovel: string | null
          matricula: string | null
          motorista: string | null
          peso_bruto: number
          peso_liquido: number
          placa: string | null
          producao_safra_id: string
          proposito: string | null
          romaneio: string | null
          umidade: number | null
          viagem: number | null
        }
        Insert: {
          created_at?: string
          cultivar?: string | null
          cultura?: string | null
          data: string
          destino?: string | null
          gleba_codigo?: string | null
          gleba_id?: string | null
          id?: string
          imovel?: string | null
          matricula?: string | null
          motorista?: string | null
          peso_bruto?: number
          peso_liquido?: number
          placa?: string | null
          producao_safra_id: string
          proposito?: string | null
          romaneio?: string | null
          umidade?: number | null
          viagem?: number | null
        }
        Update: {
          created_at?: string
          cultivar?: string | null
          cultura?: string | null
          data?: string
          destino?: string | null
          gleba_codigo?: string | null
          gleba_id?: string | null
          id?: string
          imovel?: string | null
          matricula?: string | null
          motorista?: string | null
          peso_bruto?: number
          peso_liquido?: number
          placa?: string | null
          producao_safra_id?: string
          proposito?: string | null
          romaneio?: string | null
          umidade?: number | null
          viagem?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "producao_colheita_gleba_id_fkey"
            columns: ["gleba_id"]
            isOneToOne: false
            referencedRelation: "producao_glebas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_colheita_gleba_id_fkey"
            columns: ["gleba_id"]
            isOneToOne: false
            referencedRelation: "vw_producao_glebas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_colheita_gleba_id_fkey"
            columns: ["gleba_id"]
            isOneToOne: false
            referencedRelation: "vw_producao_produtividade"
            referencedColumns: ["gleba_id"]
          },
          {
            foreignKeyName: "producao_colheita_producao_safra_id_fkey"
            columns: ["producao_safra_id"]
            isOneToOne: false
            referencedRelation: "producao_safras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_colheita_producao_safra_id_fkey"
            columns: ["producao_safra_id"]
            isOneToOne: false
            referencedRelation: "vw_producao_safras"
            referencedColumns: ["id"]
          },
        ]
      }
      producao_frete: {
        Row: {
          combustivel_litros: number | null
          combustivel_total: number | null
          created_at: string
          id: string
          motorista: string | null
          peso_total: number
          pesos_por_cultura: Json
          placa: string
          producao_safra_id: string
          toneladas: number
          valor_tonelada: number
          valor_total: number
        }
        Insert: {
          combustivel_litros?: number | null
          combustivel_total?: number | null
          created_at?: string
          id?: string
          motorista?: string | null
          peso_total?: number
          pesos_por_cultura?: Json
          placa: string
          producao_safra_id: string
          toneladas?: number
          valor_tonelada?: number
          valor_total?: number
        }
        Update: {
          combustivel_litros?: number | null
          combustivel_total?: number | null
          created_at?: string
          id?: string
          motorista?: string | null
          peso_total?: number
          pesos_por_cultura?: Json
          placa?: string
          producao_safra_id?: string
          toneladas?: number
          valor_tonelada?: number
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "producao_frete_producao_safra_id_fkey"
            columns: ["producao_safra_id"]
            isOneToOne: false
            referencedRelation: "producao_safras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_frete_producao_safra_id_fkey"
            columns: ["producao_safra_id"]
            isOneToOne: false
            referencedRelation: "vw_producao_safras"
            referencedColumns: ["id"]
          },
        ]
      }
      producao_glebas: {
        Row: {
          aba_origem: string | null
          area_alq: number
          area_ha: number
          codigo: string
          created_at: string
          cultivar: string | null
          custo_alq_planilha: number | null
          custo_ha_planilha: number | null
          custo_total_planilha: number | null
          especie: string | null
          fazenda_id: string | null
          id: string
          imovel: string
          observacao: string | null
          ordem: number
          producao_safra_id: string
          proposito: string | null
          talhao: string | null
          talhao_id: string | null
          updated_at: string
        }
        Insert: {
          aba_origem?: string | null
          area_alq?: number
          area_ha?: number
          codigo: string
          created_at?: string
          cultivar?: string | null
          custo_alq_planilha?: number | null
          custo_ha_planilha?: number | null
          custo_total_planilha?: number | null
          especie?: string | null
          fazenda_id?: string | null
          id?: string
          imovel: string
          observacao?: string | null
          ordem?: number
          producao_safra_id: string
          proposito?: string | null
          talhao?: string | null
          talhao_id?: string | null
          updated_at?: string
        }
        Update: {
          aba_origem?: string | null
          area_alq?: number
          area_ha?: number
          codigo?: string
          created_at?: string
          cultivar?: string | null
          custo_alq_planilha?: number | null
          custo_ha_planilha?: number | null
          custo_total_planilha?: number | null
          especie?: string | null
          fazenda_id?: string | null
          id?: string
          imovel?: string
          observacao?: string | null
          ordem?: number
          producao_safra_id?: string
          proposito?: string | null
          talhao?: string | null
          talhao_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "producao_glebas_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_glebas_producao_safra_id_fkey"
            columns: ["producao_safra_id"]
            isOneToOne: false
            referencedRelation: "producao_safras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_glebas_producao_safra_id_fkey"
            columns: ["producao_safra_id"]
            isOneToOne: false
            referencedRelation: "vw_producao_safras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_glebas_talhao_id_fkey"
            columns: ["talhao_id"]
            isOneToOne: false
            referencedRelation: "talhoes"
            referencedColumns: ["id"]
          },
        ]
      }
      producao_safras: {
        Row: {
          ano_fim: number | null
          ano_inicio: number | null
          codigo: string
          created_at: string
          cultura_principal: string | null
          descricao: string | null
          id: string
          observacao: string | null
          safra_id: string | null
          status: string
          tipo: string
          updated_at: string
        }
        Insert: {
          ano_fim?: number | null
          ano_inicio?: number | null
          codigo: string
          created_at?: string
          cultura_principal?: string | null
          descricao?: string | null
          id?: string
          observacao?: string | null
          safra_id?: string | null
          status?: string
          tipo?: string
          updated_at?: string
        }
        Update: {
          ano_fim?: number | null
          ano_inicio?: number | null
          codigo?: string
          created_at?: string
          cultura_principal?: string | null
          descricao?: string | null
          id?: string
          observacao?: string | null
          safra_id?: string | null
          status?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "producao_safras_safra_id_fkey"
            columns: ["safra_id"]
            isOneToOne: false
            referencedRelation: "safras"
            referencedColumns: ["id"]
          },
        ]
      }
      regras_classificacao: {
        Row: {
          categoria: string
          contem: string
          created_at: string
          id: string
          prioridade: number
        }
        Insert: {
          categoria: string
          contem: string
          created_at?: string
          id?: string
          prioridade?: number
        }
        Update: {
          categoria?: string
          contem?: string
          created_at?: string
          id?: string
          prioridade?: number
        }
        Relationships: [
          {
            foreignKeyName: "regras_classificacao_categoria_fkey"
            columns: ["categoria"]
            isOneToOne: false
            referencedRelation: "categorias_extrato"
            referencedColumns: ["nome"]
          },
        ]
      }
      safras: {
        Row: {
          ano_fim: number | null
          ano_inicio: number | null
          created_at: string
          id: string
          nome: string
        }
        Insert: {
          ano_fim?: number | null
          ano_inicio?: number | null
          created_at?: string
          id?: string
          nome: string
        }
        Update: {
          ano_fim?: number | null
          ano_inicio?: number | null
          created_at?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      talhao_cultivo: {
        Row: {
          area_plantada_hectares: number | null
          created_at: string
          cultivo_id: string
          id: string
          safra_id: string
          status: string | null
          talhao_id: string
        }
        Insert: {
          area_plantada_hectares?: number | null
          created_at?: string
          cultivo_id: string
          id?: string
          safra_id: string
          status?: string | null
          talhao_id: string
        }
        Update: {
          area_plantada_hectares?: number | null
          created_at?: string
          cultivo_id?: string
          id?: string
          safra_id?: string
          status?: string | null
          talhao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "talhao_cultivo_cultivo_id_fkey"
            columns: ["cultivo_id"]
            isOneToOne: false
            referencedRelation: "cultivos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talhao_cultivo_safra_id_fkey"
            columns: ["safra_id"]
            isOneToOne: false
            referencedRelation: "safras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talhao_cultivo_talhao_id_fkey"
            columns: ["talhao_id"]
            isOneToOne: false
            referencedRelation: "talhoes"
            referencedColumns: ["id"]
          },
        ]
      }
      talhoes: {
        Row: {
          area_hectares: number | null
          coordenadas: Json | null
          created_at: string
          fazenda_id: string
          id: string
          nome: string
        }
        Insert: {
          area_hectares?: number | null
          coordenadas?: Json | null
          created_at?: string
          fazenda_id: string
          id?: string
          nome: string
        }
        Update: {
          area_hectares?: number | null
          coordenadas?: Json | null
          created_at?: string
          fazenda_id?: string
          id?: string
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "talhoes_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
        ]
      }
      titulos_financeiros: {
        Row: {
          chave: string
          contraparte: string | null
          created_at: string
          data_emissao: string | null
          data_vencimento: string | null
          descricao: string | null
          documento: string | null
          id: string
          importacao_id: string | null
          matricula_origem: string | null
          situacao: string
          status_original: string | null
          tipo: string
          updated_at: string
          valor_pago: number
          valor_pendente: number
          valor_titulo: number
        }
        Insert: {
          chave: string
          contraparte?: string | null
          created_at?: string
          data_emissao?: string | null
          data_vencimento?: string | null
          descricao?: string | null
          documento?: string | null
          id?: string
          importacao_id?: string | null
          matricula_origem?: string | null
          situacao: string
          status_original?: string | null
          tipo: string
          updated_at?: string
          valor_pago?: number
          valor_pendente?: number
          valor_titulo: number
        }
        Update: {
          chave?: string
          contraparte?: string | null
          created_at?: string
          data_emissao?: string | null
          data_vencimento?: string | null
          descricao?: string | null
          documento?: string | null
          id?: string
          importacao_id?: string | null
          matricula_origem?: string | null
          situacao?: string
          status_original?: string | null
          tipo?: string
          updated_at?: string
          valor_pago?: number
          valor_pendente?: number
          valor_titulo?: number
        }
        Relationships: [
          {
            foreignKeyName: "titulos_financeiros_importacao_id_fkey"
            columns: ["importacao_id"]
            isOneToOne: false
            referencedRelation: "importacoes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      vw_fluxo_mensal: {
        Row: {
          despesas: number | null
          mes: string | null
          receitas: number | null
          resultado: number | null
        }
        Relationships: []
      }
      vw_nfe_status_captura: {
        Row: {
          ativo: boolean | null
          certificado: string | null
          documento: string | null
          nome: string | null
          notas: number | null
          nsu_atualizado_em: string | null
          tipo_documento: string | null
          uf: string | null
          ult_nsu: string | null
          ultima_nota: string | null
          ultima_sincronizacao: string | null
          ultimas_notas_novas: number | null
          ultimo_detalhe: string | null
          ultimo_status: string | null
        }
        Relationships: []
      }
      vw_producao_cronograma: {
        Row: {
          ano: number | null
          empresa: string | null
          itens: number | null
          itens_pagos: number | null
          mes: number | null
          producao_safra_id: string | null
          valor: number | null
          valor_pago: number | null
          vencimento: string | null
        }
        Relationships: [
          {
            foreignKeyName: "producao_glebas_producao_safra_id_fkey"
            columns: ["producao_safra_id"]
            isOneToOne: false
            referencedRelation: "producao_safras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_glebas_producao_safra_id_fkey"
            columns: ["producao_safra_id"]
            isOneToOne: false
            referencedRelation: "vw_producao_safras"
            referencedColumns: ["id"]
          },
        ]
      }
      vw_producao_glebas: {
        Row: {
          aba_origem: string | null
          area_alq: number | null
          area_ha: number | null
          codigo: string | null
          created_at: string | null
          cultivar: string | null
          custo_alq: number | null
          custo_alq_planilha: number | null
          custo_ha: number | null
          custo_ha_planilha: number | null
          custo_total: number | null
          custo_total_planilha: number | null
          divergencia_planilha: number | null
          especie: string | null
          fazenda_id: string | null
          id: string | null
          imovel: string | null
          observacao: string | null
          ordem: number | null
          passadas: number | null
          producao_safra_id: string | null
          proposito: string | null
          qtd_aplicacoes: number | null
          talhao: string | null
          talhao_id: string | null
          updated_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: "producao_glebas_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_glebas_producao_safra_id_fkey"
            columns: ["producao_safra_id"]
            isOneToOne: false
            referencedRelation: "producao_safras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_glebas_producao_safra_id_fkey"
            columns: ["producao_safra_id"]
            isOneToOne: false
            referencedRelation: "vw_producao_safras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_glebas_talhao_id_fkey"
            columns: ["talhao_id"]
            isOneToOne: false
            referencedRelation: "talhoes"
            referencedColumns: ["id"]
          },
        ]
      }
      vw_producao_produtividade: {
        Row: {
          area_alq: number | null
          area_ha: number | null
          codigo: string | null
          cultivar: string | null
          gleba_id: string | null
          imovel: string | null
          kg_colhidos: number | null
          kg_por_ha: number | null
          producao_safra_id: string | null
          sacas_por_alqueire: number | null
          talhao: string | null
          viagens: number | null
        }
        Relationships: [
          {
            foreignKeyName: "producao_glebas_producao_safra_id_fkey"
            columns: ["producao_safra_id"]
            isOneToOne: false
            referencedRelation: "producao_safras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producao_glebas_producao_safra_id_fkey"
            columns: ["producao_safra_id"]
            isOneToOne: false
            referencedRelation: "vw_producao_safras"
            referencedColumns: ["id"]
          },
        ]
      }
      vw_producao_safras: {
        Row: {
          ano_fim: number | null
          ano_inicio: number | null
          area_alq: number | null
          area_ha: number | null
          codigo: string | null
          created_at: string | null
          cultura_principal: string | null
          custo_alq: number | null
          custo_ha: number | null
          custo_total: number | null
          descricao: string | null
          frete_total: number | null
          glebas: number | null
          id: string | null
          kg_colhidos: number | null
          kg_por_ha: number | null
          observacao: string | null
          safra_id: string | null
          status: string | null
          tipo: string | null
          updated_at: string | null
          viagens: number | null
        }
        Relationships: [
          {
            foreignKeyName: "producao_safras_safra_id_fkey"
            columns: ["safra_id"]
            isOneToOne: false
            referencedRelation: "safras"
            referencedColumns: ["id"]
          },
        ]
      }
      vw_resumo_categorias: {
        Row: {
          categoria: string | null
          categoria_id: string | null
          cor: string | null
          mes: string | null
          qtd: number | null
          tipo: string | null
          total: number | null
        }
        Relationships: []
      }
      vw_saldo_contas: {
        Row: {
          conta: string | null
          conta_id: string | null
          saldo_atual: number | null
          saldo_inicial: number | null
          tipo: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      eh_admin: { Args: never; Returns: boolean }
      papel_usuario_atual: {
        Args: never
        Returns: Database["public"]["Enums"]["papel_usuario"]
      }
    }
    Enums: {
      papel_usuario: "admin" | "gestor" | "operador"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      papel_usuario: ["admin", "gestor", "operador"],
    },
  },
} as const
