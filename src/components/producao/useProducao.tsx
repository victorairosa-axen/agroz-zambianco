import useSWR from "swr";
import { apiFetch } from "@/lib/api";
import { useCallback, useMemo, useRef, useState } from "react";
import { C, Coluna, paraData, paraNumero } from "@/components/producao/grade";
import { toast } from "sonner";
import type { useNavigate } from "@tanstack/react-router";
import {
  Aplicacao,
  DATAS,
  DadosProducao,
  Gleba,
  INTEIROS,
  MAIUSCULOS,
  NUMERICOS,
  Romaneio,
  SACA_KG,
  SELO_PADRAO,
  STATUS_SELO,
  SafraResumo,
  compact,
  dataBr,
  fmt,
  num,
} from "./comum";
import {
  TODOS_PRODUTORES,
  normalizarFiltroProdutor,
  produtorIdPorNome,
} from "@/lib/producao/produtores";

/** Estado, dados e derivações da tela (separado da rota sem mudar a lógica). */
export function useProducao(
  navigate: ReturnType<typeof useNavigate>,
  rota: { aba: string; safra?: string },
) {
  const { aba, safra: safraParam } = rota;

  const {
    data: safras,
    mutate: mutarSafras,
    error: erroSafras,
  } = useSWR<SafraResumo[]>("/producao/safras", apiFetch);

  // safra corrente: a da URL ou, por padrão, a que está em andamento
  const safraId =
    safraParam || safras?.find((s) => s.status === "em_andamento")?.id || safras?.[0]?.id;

  // filtro por produtor: vale para todas as safras (o produtor é o mesmo em
  // todas), então fica guardado ao trocar de safra
  const [filtroProdutor, setFiltroProdutorBruto] = useState(TODOS_PRODUTORES);
  const setFiltroProdutor = (v: string) => setFiltroProdutorBruto(normalizarFiltroProdutor(v));
  const filtrandoProdutor = filtroProdutor !== TODOS_PRODUTORES;

  const { data: dadosSwr, mutate } = useSWR<DadosProducao>(
    safraId
      ? `/producao/safras/${safraId}/dados${filtrandoProdutor ? `?produtor=${filtroProdutor}` : ""}`
      : null,
    apiFetch,
    { keepPreviousData: true },
  );
  // ao trocar o produtor, a safra na tela fica até o recorte chegar; ao trocar
  // de safra, não (mostra "carregando" em vez da safra anterior)
  const D = dadosSwr && dadosSwr.safra.id === safraId ? dadosSwr : undefined;
  const produtores = useMemo(() => D?.produtores ?? [], [D]);

  const [glebaSel, setGlebaSel] = useState<string | null>(null);
  const [filtroImovel, setFiltroImovel] = useState("TODOS");
  const [q, setQ] = useState("");
  const [anoIntegra, setAnoIntegra] = useState(new Date().getFullYear());
  const [grupoIntegra, setGrupoIntegra] = useState("PRODUÇÃO");
  const [salvando, setSalvando] = useState(false);
  const arquivoRef = useRef<HTMLInputElement>(null);
  const [arquivoPendente, setArquivoPendente] = useState<File | null>(null);

  const irPara = (a: string, s?: string) => {
    const alvo = s || safraId;
    navigate({
      to: "/producao",
      search: { aba: a, ...(alvo ? { safra: alvo } : {}) },
    });
  };

  // ---------- derivações ----------

  const glebaAtual = useMemo(
    () => D?.glebas.find((g) => g.id === glebaSel) ?? D?.glebas[0] ?? null,
    [D, glebaSel],
  );

  const aplicacoesGleba = useMemo(
    () => (D?.aplicacoes ?? []).filter((a) => a.gleba_id === glebaAtual?.id),
    [D, glebaAtual],
  );

  const glebasFiltradas = useMemo(
    () =>
      (D?.glebas ?? []).filter((g) => {
        if (filtroImovel !== "TODOS" && g.imovel !== filtroImovel) return false;
        if (!q.trim()) return true;
        const alvo =
          `${g.codigo} ${g.imovel} ${g.talhao ?? ""} ${g.especie ?? ""} ${g.cultivar ?? ""} ${g.produtor_nome ?? ""}`.toLowerCase();
        return alvo.includes(q.trim().toLowerCase());
      }),
    [D, filtroImovel, q],
  );

  const porEspecie = useMemo(() => {
    const mapa: Record<
      string,
      { especie: string; area_ha: number; custo: number; glebas: number }
    > = {};
    (D?.glebas ?? []).forEach((g) => {
      const e = g.especie && g.especie !== "0" ? g.especie : "SEM CULTURA DEFINIDA";
      const item = mapa[e] ?? (mapa[e] = { especie: e, area_ha: 0, custo: 0, glebas: 0 });
      item.area_ha += num(g.area_ha);
      item.custo += num(g.custo_total);
      item.glebas += 1;
    });
    return Object.values(mapa).sort((a, b) => b.area_ha - a.area_ha);
  }, [D]);

  const divergentes = useMemo(
    () => (D?.glebas ?? []).filter((g) => Math.abs(num(g.divergencia_planilha)) > 1),
    [D],
  );

  const colheitaFiltrada = useMemo(
    () =>
      (D?.colheita ?? []).filter((r) => {
        if (!q.trim()) return true;
        const alvo =
          `${r.placa ?? ""} ${r.motorista ?? ""} ${r.gleba_codigo ?? ""} ${r.destino ?? ""} ${r.romaneio ?? ""} ${r.cultivar ?? ""}`.toLowerCase();
        return alvo.includes(q.trim().toLowerCase());
      }),
    [D, q],
  );

  // ---------- mutações ----------

  /** Recarrega a safra e os cards do topo depois de gravar. */
  const recarregar = useCallback(async () => {
    await Promise.all([mutate(), mutarSafras()]);
  }, [mutate, mutarSafras]);

  /** Converte o texto digitado no valor que a API espera. */
  function valorDe(chave: string, texto: string): unknown {
    const t = texto.trim();
    if (chave === "produtor_id") {
      const id = produtorIdPorNome(t, produtores);
      if (id === undefined) throw new Error(`produtor "${t}" não está cadastrado`);
      return id;
    }
    if (NUMERICOS.has(chave)) return paraNumero(t) ?? 0;
    if (DATAS.has(chave)) return paraData(t);
    if (INTEIROS.has(chave)) {
      const parsed = paraNumero(t);
      return parsed === null ? null : Math.round(parsed);
    }
    if (MAIUSCULOS.has(chave)) return t ? t.toUpperCase() : null;
    return t || null;
  }

  /** Grava uma célula e recarrega; erro vira aviso e a tela volta ao valor do banco.
   *  Devolve se gravou (só para a grade marcar a célula; a chamada não muda). */
  async function gravarCelula(rota: string, chave: string, texto: string) {
    try {
      await apiFetch(rota, {
        method: "PATCH",
        body: JSON.stringify({ [chave]: valorDe(chave, texto) }),
      });
      await recarregar();
      return true;
    } catch (e) {
      toast.error(`Não foi possível gravar: ${(e as Error).message}`);
      await recarregar();
      return false;
    }
  }

  async function criarLinha(
    rota: string,
    base: Record<string, unknown>,
    valores: Record<string, string>,
  ) {
    const corpo = { ...base };
    try {
      for (const [chave, texto] of Object.entries(valores)) {
        if (texto.trim()) corpo[chave] = valorDe(chave, texto);
      }
      await apiFetch(rota, { method: "POST", body: JSON.stringify(corpo) });
      await recarregar();
      return true;
    } catch (e) {
      toast.error(`Não foi possível incluir: ${(e as Error).message}`);
      return false;
    }
  }

  async function excluirLinha(rota: string, descricao: string) {
    if (!confirm(`Excluir ${descricao}? A ação não pode ser desfeita.`)) return;
    try {
      await apiFetch(rota, { method: "DELETE" });
      await recarregar();
      toast.success(`${descricao} excluído`);
    } catch (e) {
      toast.error(`Não foi possível excluir: ${(e as Error).message}`);
    }
  }

  /** Cola um bloco vindo do Excel: as linhas entram no fim da grade.
   *
   *  As colunas do bloco são lidas a partir da coluna em que o cursor estava,
   *  na mesma ordem em que aparecem na tela — como se o pedaço da planilha
   *  fosse encaixado ali. */
  async function colarBloco(
    matriz: string[][],
    colunaInicial: string,
    colunas: Coluna<never>[],
    rota: string,
    base: Record<string, unknown>,
  ) {
    const editaveis = colunas.filter((c) => c.editar).map((c) => c.chave);
    const inicio = Math.max(0, editaveis.indexOf(colunaInicial));

    let linhas: Record<string, unknown>[];
    try {
      linhas = matriz
        .map((celulas) => {
          const corpo: Record<string, unknown> = { ...base };
          celulas.forEach((texto, i) => {
            const chave = editaveis[inicio + i];
            if (chave && texto.trim()) corpo[chave] = valorDe(chave, texto);
          });
          return corpo;
        })
        .filter((corpo) => Object.keys(corpo).length > Object.keys(base).length);
    } catch (e) {
      toast.error(`Colagem recusada: ${(e as Error).message}`);
      return;
    }

    if (!linhas.length) {
      toast.error("Nada reconhecido no bloco colado.");
      return;
    }
    try {
      await apiFetch(rota, { method: "POST", body: JSON.stringify(linhas) });
      await recarregar();
      toast.success(`${linhas.length} linhas coladas no fim da grade`);
    } catch (e) {
      toast.error(`Colagem recusada: ${(e as Error).message}`);
    }
  }

  /** Devolve se integrou (só para o botão mostrar salvo ou erro; a chamada não muda). */
  async function integrarComFinanceiro() {
    setSalvando(true);
    try {
      const r = await apiFetch<{ total: number; grupo: string; ano: number }>(
        `/producao/safras/${safraId}/integrar-financeiro`,
        {
          method: "POST",
          body: JSON.stringify({ ano: anoIntegra, grupo: grupoIntegra, substituir: true }),
        },
      );
      toast.success(
        `R$ ${fmt(r.total)} projetados no grupo ${r.grupo} do contas a pagar de ${r.ano}`,
      );
      return true;
    } catch (e) {
      toast.error(`Não foi possível integrar: ${(e as Error).message}`);
      return false;
    } finally {
      setSalvando(false);
    }
  }

  /** Arquivo escolhido pelo botão do topo: abre o assistente já com ele. */
  function importarPlanilha(file: File) {
    setArquivoPendente(file);
    irPara("import");
  }

  // ---------- colunas das grades ----------

  const colGlebas: Coluna<Gleba>[] = useMemo(
    () => [
      { chave: "codigo", titulo: "Gleba", largura: 74, editar: (g) => g.codigo },
      { chave: "imovel", titulo: "Imóvel", largura: 170, editar: (g) => g.imovel },
      { chave: "talhao", titulo: "Talhão", largura: 190, editar: (g) => g.talhao ?? "" },
      // só aparece com a tabela de produtores no banco (migration aplicada)
      ...(produtores.length
        ? [
            {
              chave: "produtor_id",
              titulo: "Produtor",
              tipo: "opcoes" as const,
              largura: 140,
              opcoes: produtores.map((p) => p.nome),
              editar: (g: Gleba) => g.produtor_nome ?? "",
            },
          ]
        : []),
      {
        chave: "area_ha",
        titulo: "Área (ha)",
        tipo: "numero",
        largura: 96,
        somavel: true,
        editar: (g) => fmt(g.area_ha),
        somar: (g) => num(g.area_ha),
      },
      {
        chave: "area_alq",
        titulo: "Área (alq)",
        tipo: "numero",
        largura: 96,
        somavel: true,
        editar: (g) => fmt(g.area_alq),
        somar: (g) => num(g.area_alq),
      },
      {
        chave: "especie",
        titulo: "Cultura",
        largura: 130,
        editar: (g) => (g.especie && g.especie !== "0" ? g.especie : ""),
      },
      {
        chave: "cultivar",
        titulo: "Cultivar",
        largura: 180,
        editar: (g) => (g.cultivar && g.cultivar !== "0" ? g.cultivar : ""),
      },
      {
        chave: "proposito",
        titulo: "Propósito",
        tipo: "opcoes",
        largura: 128,
        opcoes: ["CONSUMO", "SEMENTE", "COBERTURA", "COMERCIAL"],
        editar: (g) => g.proposito ?? "",
      },
      {
        chave: "custo_ha",
        titulo: "Custo/ha",
        tipo: "numero",
        largura: 100,
        exibir: (g) => fmt(g.custo_ha),
      },
      {
        chave: "custo_total",
        titulo: "Custo total",
        tipo: "numero",
        largura: 118,
        somavel: true,
        exibir: (g) => fmt(g.custo_total),
        somar: (g) => num(g.custo_total),
      },
      {
        chave: "planilha",
        titulo: "Planilha",
        tipo: "numero",
        largura: 118,
        exibir: (g) => (g.custo_total_planilha === null ? "—" : fmt(g.custo_total_planilha)),
        dica: (g) =>
          Math.abs(num(g.divergencia_planilha)) > 1
            ? `Diferença de R$ ${fmt(g.divergencia_planilha)} entre as aplicações lançadas e o RESUMO da planilha`
            : undefined,
      },
    ],
    [produtores],
  );

  const colAplicacoes: Coluna<Aplicacao>[] = useMemo(
    () => [
      {
        chave: "aplicacao",
        titulo: "Apl.",
        tipo: "numero",
        largura: 56,
        editar: (a) => (a.aplicacao === null ? "" : String(a.aplicacao)),
      },
      {
        chave: "data_aplicacao",
        titulo: "Data",
        tipo: "data",
        largura: 100,
        editar: (a) => dataBr(a.data_aplicacao),
      },
      {
        chave: "ingrediente_ativo",
        titulo: "Ingrediente",
        largura: 140,
        editar: (a) => a.ingrediente_ativo ?? "",
      },
      {
        chave: "nome_comercial",
        titulo: "Produto",
        largura: 200,
        editar: (a) => a.nome_comercial ?? "",
      },
      { chave: "preco", titulo: "Preço", tipo: "numero", largura: 94, editar: (a) => fmt(a.preco) },
      {
        chave: "unidade_medida",
        titulo: "Un.",
        largura: 76,
        editar: (a) => a.unidade_medida ?? "",
      },
      {
        chave: "dose_ha",
        titulo: "Dose/ha",
        tipo: "numero",
        largura: 94,
        editar: (a) => fmt(a.dose_ha, 3),
      },
      {
        chave: "preco_ha",
        titulo: "Preço/ha",
        tipo: "numero",
        largura: 100,
        exibir: (a) => fmt(a.preco_ha),
      },
      { chave: "empresa", titulo: "Fornecedor", largura: 140, editar: (a) => a.empresa ?? "" },
      {
        chave: "vencimento",
        titulo: "Vencimento",
        tipo: "data",
        largura: 108,
        editar: (a) => dataBr(a.vencimento),
      },
      {
        chave: "total_ha",
        titulo: "Total",
        tipo: "numero",
        largura: 118,
        somavel: true,
        exibir: (a) => fmt(a.total_ha),
        somar: (a) => num(a.total_ha),
      },
    ],
    [],
  );

  const colColheita: Coluna<Romaneio>[] = useMemo(
    () => [
      {
        chave: "viagem",
        titulo: "Viagem",
        tipo: "numero",
        largura: 72,
        editar: (r) => (r.viagem === null ? "" : String(r.viagem)),
      },
      { chave: "data", titulo: "Data", tipo: "data", largura: 100, editar: (r) => dataBr(r.data) },
      { chave: "gleba_codigo", titulo: "Gleba", largura: 78, editar: (r) => r.gleba_codigo ?? "" },
      { chave: "placa", titulo: "Placa", largura: 106, editar: (r) => r.placa ?? "" },
      { chave: "motorista", titulo: "Motorista", largura: 130, editar: (r) => r.motorista ?? "" },
      { chave: "cultivar", titulo: "Cultivar", largura: 160, editar: (r) => r.cultivar ?? "" },
      {
        chave: "proposito",
        titulo: "Propósito",
        tipo: "opcoes",
        largura: 140,
        opcoes: ["COMERCIAL", "SEMENTE", "RECLASSIFICADA", "CONSUMO"],
        editar: (r) => r.proposito ?? "",
      },
      { chave: "destino", titulo: "Destino", largura: 120, editar: (r) => r.destino ?? "" },
      { chave: "romaneio", titulo: "Romaneio", largura: 106, editar: (r) => r.romaneio ?? "" },
      {
        chave: "umidade",
        titulo: "Umidade %",
        tipo: "numero",
        largura: 96,
        editar: (r) => (r.umidade === null ? "" : fmt(r.umidade, 1)),
      },
      {
        chave: "peso_bruto",
        titulo: "Bruto (kg)",
        tipo: "numero",
        largura: 106,
        somavel: true,
        decimais: 0,
        editar: (r) => fmt(r.peso_bruto, 0),
        somar: (r) => num(r.peso_bruto),
      },
      {
        chave: "peso_liquido",
        titulo: "Líquido (kg)",
        tipo: "numero",
        largura: 110,
        somavel: true,
        decimais: 0,
        editar: (r) => fmt(r.peso_liquido, 0),
        somar: (r) => num(r.peso_liquido),
      },
    ],
    [],
  );

  // ---------- estados de carregamento ----------

  if (erroSafras) {
    return {
      estado: "tela" as const,
      tela: (
        <div style={{ padding: 40, textAlign: "center", color: C.cinzaEscuro, lineHeight: 1.9 }}>
          <b>Não foi possível carregar as safras de produção.</b>
          <br />
          <span style={{ fontSize: 12, color: C.cinza }}>
            {String((erroSafras as Error).message)}
          </span>
          <br />
          <button
            onClick={() => mutarSafras()}
            style={{
              marginTop: 14,
              height: 36,
              padding: "0 16px",
              border: `1px solid ${C.verde}`,
              borderRadius: 9,
              background: "#fff",
              color: C.verde,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              cursor: "pointer",
            }}
          >
            Tentar novamente
          </button>
        </div>
      ),
    };
  }
  if (!safras)
    return {
      estado: "tela" as const,
      tela: (
        <div style={{ padding: 40, textAlign: "center", color: C.cinza }}>Carregando safras…</div>
      ),
    };
  if (safras.length === 0) {
    return {
      estado: "tela" as const,
      tela: (
        <div style={{ padding: 40, textAlign: "center", color: C.cinzaEscuro, lineHeight: 1.9 }}>
          <b>Nenhuma safra cadastrada ainda.</b>
          <br />
          <span style={{ fontSize: 12.5, color: C.cinza }}>
            Importe uma planilha{" "}
            <code style={{ background: "#F0ECE5", padding: "1px 6px", borderRadius: 5 }}>
              CONTABILIDADE_&lt;CULTURA&gt;_SAFRA_&lt;ANO&gt;.xlsx
            </code>{" "}
            para começar.
          </span>
          <br />
          <button
            onClick={() => arquivoRef.current?.click()}
            style={{
              marginTop: 14,
              height: 38,
              padding: "0 16px",
              border: "none",
              borderRadius: 10,
              background: C.verde,
              color: "#fff",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.09em",
              textTransform: "uppercase",
              cursor: "pointer",
            }}
          >
            Importar planilha
          </button>
          <input
            ref={arquivoRef}
            type="file"
            accept=".xlsx,.csv"
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importarPlanilha(f);
              e.target.value = "";
            }}
          />
        </div>
      ),
    };
  }
  if (!D)
    return {
      estado: "tela" as const,
      tela: (
        <div style={{ padding: 40, textAlign: "center", color: C.cinza }}>
          Carregando dados da safra…
        </div>
      ),
    };

  const selo = STATUS_SELO[D.safra.status] ?? SELO_PADRAO;
  const areaTotal = num(D.safra.area_ha);
  const custoTotal = num(D.safra.custo_total);
  const kgColhidos = num(D.safra.kg_colhidos);
  const imoveis = Array.from(new Set(D.glebas.map((g) => g.imovel))).sort();

  const kpis = [
    {
      label: "Área da safra",
      valor: `${fmt(areaTotal)} ha`,
      sub: `${D.safra.glebas} glebas · ${fmt(D.safra.area_alq)} alq`,
      cor: C.verde,
      corValor: C.tinta,
    },
    {
      label: "Custo lançado",
      valor: `R$ ${fmt(custoTotal)}`,
      sub: `${D.aplicacoes.length} aplicações de insumo`,
      cor: C.ambar,
      corValor: C.tinta,
    },
    {
      label: "Custo por hectare",
      valor: `R$ ${fmt(D.safra.custo_ha)}`,
      sub: `R$ ${fmt(D.safra.custo_alq)} por alqueire`,
      cor: C.azul,
      corValor: C.tinta,
    },
    kgColhidos > 0
      ? {
          label: "Produção colhida",
          valor: `${compact(kgColhidos)} kg`,
          sub: `${fmt(num(D.safra.kg_por_ha) / SACA_KG, 1)} sc/ha em ${D.safra.viagens} viagens`,
          cor: C.verde,
          corValor: C.tinta,
        }
      : {
          label: "Produção colhida",
          valor: "—",
          sub:
            D.safra.status === "planejamento"
              ? "Safra ainda em planejamento"
              : "Colheita não iniciada",
          cor: C.cinza,
          corValor: C.cinza,
        },
  ];

  const maxCustoImovel = Math.max(1, ...D.por_imovel.map((i) => i.custo_total));
  const maxInsumo = Math.max(1, ...D.por_insumo.map((i) => i.valor));
  const maxPassada = Math.max(1, ...D.por_passada.map((p) => p.valor));
  const custoPorHaColhido = kgColhidos > 0 ? custoTotal / (kgColhidos / SACA_KG) : 0;
  return {
    estado: "ok" as const,
    navigate,
    aba,
    safraParam,
    safras,
    mutarSafras,
    erroSafras,
    safraId,
    D,
    mutate,
    glebaSel,
    setGlebaSel,
    filtroImovel,
    setFiltroImovel,
    filtroProdutor,
    setFiltroProdutor,
    filtrandoProdutor,
    produtores,
    q,
    setQ,
    anoIntegra,
    setAnoIntegra,
    grupoIntegra,
    setGrupoIntegra,
    salvando,
    setSalvando,
    arquivoRef,
    arquivoPendente,
    setArquivoPendente,
    irPara,
    glebaAtual,
    aplicacoesGleba,
    glebasFiltradas,
    porEspecie,
    divergentes,
    colheitaFiltrada,
    recarregar,
    valorDe,
    gravarCelula,
    criarLinha,
    excluirLinha,
    colarBloco,
    integrarComFinanceiro,
    importarPlanilha,
    colGlebas,
    colAplicacoes,
    colColheita,
    selo,
    areaTotal,
    custoTotal,
    kgColhidos,
    imoveis,
    kpis,
    maxCustoImovel,
    maxInsumo,
    maxPassada,
    custoPorHaColhido,
  };
}

export type Producao = Extract<ReturnType<typeof useProducao>, { estado: "ok" }>;
