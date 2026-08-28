// Produção — o ciclo da safra: planejamento, orçamento e preparo, coleta,
// frete e o cronograma que alimenta o Financeiro.
// Abas: visão geral, planejamento, orçamento e preparo, coleta (colheita),
// frete, cronograma financeiro e importações.
// Porte da tela /producao do repositório original (Next.js) para o TanStack Start.

import { useCallback, useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import useSWR from "swr";
import { toast } from "sonner";
import { apiFetch, apiUpload } from "@/lib/api";
import {
  AjudaGrade,
  C,
  Grade,
  mono,
  paraData,
  paraNumero,
  type Coluna,
} from "@/components/producao/grade";

// ---------- tipos ----------

interface SafraResumo {
  id: string;
  codigo: string;
  tipo: string;
  cultura_principal: string | null;
  ano_inicio: number | null;
  ano_fim: number | null;
  status: "planejamento" | "em_andamento" | "finalizada";
  glebas: number;
  area_ha: string | number;
  area_alq: string | number;
  custo_total: string | number;
  custo_ha: string | number;
  custo_alq: string | number;
  kg_colhidos: string | number;
  viagens: number;
  kg_por_ha: string | number;
  frete_total: string | number;
}
interface Gleba {
  id: string;
  codigo: string;
  imovel: string;
  talhao: string | null;
  area_ha: string | number;
  area_alq: string | number;
  especie: string | null;
  cultivar: string | null;
  proposito: string | null;
  custo_total: string | number;
  custo_ha: string | number;
  custo_alq: string | number;
  custo_total_planilha: string | number | null;
  divergencia_planilha: string | number;
  qtd_aplicacoes: number;
  passadas: number;
}
interface Aplicacao {
  id: string;
  gleba_id: string;
  aplicacao: number | null;
  data_aplicacao: string | null;
  ingrediente_ativo: string | null;
  nome_comercial: string | null;
  preco: string | number;
  unidade_medida: string | null;
  dose_ha: string | number;
  preco_ha: string | number;
  total_ha: string | number;
  empresa: string | null;
  vencimento: string | null;
  status: string;
}
interface Produtividade {
  gleba_id: string;
  codigo: string;
  imovel: string;
  talhao: string | null;
  cultivar: string | null;
  area_ha: string | number;
  kg_colhidos: string | number;
  viagens: number;
  kg_por_ha: string | number;
  sacas_por_alqueire: string | number;
}
interface Romaneio {
  id: string;
  viagem: number | null;
  data: string;
  cultura: string | null;
  proposito: string | null;
  peso_bruto: string | number;
  peso_liquido: string | number;
  umidade: string | number | null;
  placa: string | null;
  motorista: string | null;
  gleba_codigo: string | null;
  cultivar: string | null;
  imovel: string | null;
  destino: string | null;
  romaneio: string | null;
}
interface Frete {
  id: string;
  placa: string;
  motorista: string | null;
  pesos_por_cultura: Record<string, number>;
  peso_total: string | number;
  toneladas: string | number;
  valor_tonelada: string | number;
  valor_total: string | number;
}
interface Vencimento {
  vencimento: string;
  ano: number;
  mes: number;
  empresa: string;
  valor: string | number;
  itens: number;
  valor_pago: string | number | null;
}
interface DadosProducao {
  safra: SafraResumo;
  meses: string[];
  glebas: Gleba[];
  aplicacoes: Aplicacao[];
  produtividade: Produtividade[];
  colheita: Romaneio[];
  frete: Frete[];
  cronograma: Vencimento[];
  cronograma_matriz: { ano: number; meses: number[]; total: number }[];
  por_insumo: { ingrediente_ativo: string; valor: number; itens: number; produtos: string[] }[];
  por_fornecedor: { empresa: string; valor: number; itens: number; pago: number }[];
  por_passada: { aplicacao: number; valor: number; itens: number }[];
  por_imovel: {
    imovel: string;
    area_ha: number;
    custo_total: number;
    glebas: number;
    kg_colhidos: number;
  }[];
}

// ---------- helpers (mesma linguagem visual do Financeiro) ----------

const th: React.CSSProperties = {
  textAlign: "left",
  padding: "10px 10px",
  fontSize: 9,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  color: C.cinza,
  fontWeight: 600,
};
const cardStyle: React.CSSProperties = {
  background: C.cartao,
  border: `1px solid ${C.borda}`,
  borderRadius: 14,
  overflow: "hidden",
};
const h2Style: React.CSSProperties = {
  margin: "0 0 3px",
  fontSize: 13,
  fontWeight: 700,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
};
const subStyle: React.CSSProperties = { margin: 0, fontSize: 11, color: C.cinza };
const seloStyle = (bg: string, cor: string): React.CSSProperties => ({
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  padding: "4px 9px",
  borderRadius: 99,
  background: bg,
  color: cor,
  whiteSpace: "nowrap",
});
const inputStyle: React.CSSProperties = {
  height: 38,
  padding: "0 11px",
  border: `1px solid ${C.borda}`,
  borderRadius: 9,
  background: C.campo,
  fontSize: 12.5,
  color: C.tinta,
};

const fmt = (v: number | string | null | undefined, dec = 2) => {
  const num = Number(v);
  if (v === null || v === undefined || v === "" || isNaN(num)) return "—";
  return num.toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
};
const compact = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "M";
  if (a >= 1e3) return (v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + "k";
  return fmt(v, 0);
};
const dataBr = (iso: string | null) =>
  iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—";
const num = (v: string | number | null | undefined) => Number(v ?? 0) || 0;

const SACA_KG = 60;

const STATUS_SELO: Record<string, { label: string; bg: string; cor: string }> = {
  planejamento: { label: "Planejamento", bg: "#EAF1F7", cor: C.azul },
  em_andamento: { label: "Em andamento", bg: "#FAF1E3", cor: C.ambar },
  finalizada: { label: "Finalizada", bg: "#E8F0E9", cor: C.verde },
};
const SELO_PADRAO = STATUS_SELO["planejamento"]!;

// como cada campo editável é convertido antes de ir para a API
const NUMERICOS = new Set([
  "area_ha",
  "area_alq",
  "preco",
  "dose_ha",
  "peso_bruto",
  "peso_liquido",
  "umidade",
]);
const INTEIROS = new Set(["aplicacao", "viagem"]);
const DATAS = new Set(["data_aplicacao", "vencimento", "data"]);
const MAIUSCULOS = new Set([
  "codigo",
  "imovel",
  "especie",
  "cultivar",
  "proposito",
  "empresa",
  "ingrediente_ativo",
  "nome_comercial",
  "unidade_medida",
  "placa",
  "motorista",
  "gleba_codigo",
  "destino",
  "cultura",
]);

const ABAS: [string, string][] = [
  ["geral", "Visão geral"],
  ["planejamento", "Planejamento"],
  ["orcamento", "Orçamento e preparo"],
  ["coleta", "Coleta"],
  ["frete", "Frete"],
  ["cronograma", "Cronograma financeiro"],
  ["import", "Importações"],
];
const TITULOS: Record<string, string> = {
  geral: "Safras e resultado",
  planejamento: "Planejamento por gleba",
  orcamento: "Orçamento e preparo",
  coleta: "Coleta e produtividade",
  frete: "Frete da colheita",
  cronograma: "Cronograma financeiro da safra",
  import: "Importações",
};
const paleta = [
  C.verde,
  "#4A8A5C",
  C.ambar,
  C.azul,
  C.vermelho,
  "#6F8F5F",
  "#8A7A5A",
  "#7A6E66",
  "#A0968C",
];

// ---------- rota ----------

export const Route = createFileRoute("/producao")({
  validateSearch: (search: Record<string, unknown>): { aba: string; safra?: string } => ({
    aba: typeof search["aba"] === "string" ? search["aba"] : "geral",
    ...(typeof search["safra"] === "string" ? { safra: search["safra"] } : {}),
  }),
  component: Producao,
});

function Producao() {
  const navigate = useNavigate();
  const { aba, safra: safraParam } = Route.useSearch();

  const {
    data: safras,
    mutate: mutarSafras,
    error: erroSafras,
  } = useSWR<SafraResumo[]>("/producao/safras", apiFetch);

  // safra corrente: a da URL ou, por padrão, a que está em andamento
  const safraId =
    safraParam || safras?.find((s) => s.status === "em_andamento")?.id || safras?.[0]?.id;

  const { data: D, mutate } = useSWR<DadosProducao>(
    safraId ? `/producao/safras/${safraId}/dados` : null,
    apiFetch,
  );

  const [glebaSel, setGlebaSel] = useState<string | null>(null);
  const [filtroImovel, setFiltroImovel] = useState("TODOS");
  const [q, setQ] = useState("");
  const [anoIntegra, setAnoIntegra] = useState(new Date().getFullYear());
  const [grupoIntegra, setGrupoIntegra] = useState("PRODUÇÃO");
  const [salvando, setSalvando] = useState(false);
  const arquivoRef = useRef<HTMLInputElement>(null);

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
          `${g.codigo} ${g.imovel} ${g.talhao ?? ""} ${g.especie ?? ""} ${g.cultivar ?? ""}`.toLowerCase();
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
    if (NUMERICOS.has(chave)) return paraNumero(t) ?? 0;
    if (DATAS.has(chave)) return paraData(t);
    if (INTEIROS.has(chave)) {
      const parsed = paraNumero(t);
      return parsed === null ? null : Math.round(parsed);
    }
    if (MAIUSCULOS.has(chave)) return t ? t.toUpperCase() : null;
    return t || null;
  }

  /** Grava uma célula e recarrega; erro vira aviso e a tela volta ao valor do banco. */
  async function gravarCelula(rota: string, chave: string, texto: string) {
    try {
      await apiFetch(rota, {
        method: "PATCH",
        body: JSON.stringify({ [chave]: valorDe(chave, texto) }),
      });
      await recarregar();
    } catch (e) {
      toast.error(`Não foi possível gravar: ${(e as Error).message}`);
      await recarregar();
    }
  }

  async function criarLinha(
    rota: string,
    base: Record<string, unknown>,
    valores: Record<string, string>,
  ) {
    const corpo = { ...base };
    for (const [chave, texto] of Object.entries(valores)) {
      if (texto.trim()) corpo[chave] = valorDe(chave, texto);
    }
    try {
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

    const linhas = matriz
      .map((celulas) => {
        const corpo: Record<string, unknown> = { ...base };
        celulas.forEach((texto, i) => {
          const chave = editaveis[inicio + i];
          if (chave && texto.trim()) corpo[chave] = valorDe(chave, texto);
        });
        return corpo;
      })
      .filter((corpo) => Object.keys(corpo).length > Object.keys(base).length);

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
    } catch (e) {
      toast.error(`Não foi possível integrar: ${(e as Error).message}`);
    } finally {
      setSalvando(false);
    }
  }

  async function importarPlanilha(file: File) {
    toast.info(`Lendo ${file.name}…`);
    const form = new FormData();
    form.append("file", file);
    try {
      const r = await apiUpload<{
        codigo: string;
        glebas: number;
        aplicacoes: number;
        colheita: number;
        custo_total: number;
      }>("/producao/importar", form);
      await mutarSafras();
      await mutate();
      toast.success(
        `${r.codigo}: ${r.glebas} glebas, ${r.aplicacoes} aplicações e ${r.colheita} romaneios — custo R$ ${fmt(r.custo_total)}`,
      );
    } catch (e) {
      toast.error(`Importação falhou: ${(e as Error).message}`);
    }
  }

  // ---------- colunas das grades ----------

  const colGlebas: Coluna<Gleba>[] = useMemo(
    () => [
      { chave: "codigo", titulo: "Gleba", largura: 74, editar: (g) => g.codigo },
      { chave: "imovel", titulo: "Imóvel", largura: 170, editar: (g) => g.imovel },
      { chave: "talhao", titulo: "Talhão", largura: 190, editar: (g) => g.talhao ?? "" },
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
    [],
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
    return (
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
    );
  }
  if (!safras)
    return (
      <div style={{ padding: 40, textAlign: "center", color: C.cinza }}>Carregando safras…</div>
    );
  if (safras.length === 0) {
    return (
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
          accept=".xlsx,.xlsm"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importarPlanilha(f);
            e.target.value = "";
          }}
        />
      </div>
    );
  }
  if (!D)
    return (
      <div style={{ padding: 40, textAlign: "center", color: C.cinza }}>
        Carregando dados da safra…
      </div>
    );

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

  // ---------- render ----------

  return (
    <div
      style={{
        margin: -24,
        padding: "0 0 48px",
        background: C.fundo,
        minHeight: "100%",
        color: C.tinta,
      }}
    >
      {/* cabeçalho */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 20,
          flexWrap: "wrap",
          padding: "18px 28px",
          background: "#fff",
          borderBottom: `1px solid ${C.borda}`,
        }}
      >
        <div>
          <div
            style={{
              fontSize: 9,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "#9A928A",
            }}
          >
            Produção · {(ABAS.find((t) => t[0] === aba) ?? ABAS[0]!)[1]}
          </div>
          <h1 style={{ margin: 0, fontSize: 21, fontWeight: 700, letterSpacing: "-0.01em" }}>
            {TITULOS[aba] ?? TITULOS["geral"]}
          </h1>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={seloStyle(selo.bg, selo.cor)}>{selo.label}</span>
          <button
            onClick={() => irPara("cronograma")}
            style={{
              height: 38,
              padding: "0 15px",
              border: "1px solid #CFC8BE",
              borderRadius: 10,
              background: "#fff",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.09em",
              textTransform: "uppercase",
              color: C.verde,
              cursor: "pointer",
            }}
          >
            Cronograma
          </button>
          <button
            onClick={() => arquivoRef.current?.click()}
            style={{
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
            accept=".xlsx,.xlsm"
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importarPlanilha(f);
              e.target.value = "";
            }}
          />
        </div>
      </header>

      {/* abas */}
      <div
        style={{
          display: "flex",
          gap: 4,
          padding: "0 28px",
          background: "#fff",
          borderBottom: `1px solid ${C.borda}`,
          overflowX: "auto",
        }}
      >
        {ABAS.map(([id, label]) => (
          <button
            key={id}
            onClick={() => irPara(id)}
            style={{
              padding: "11px 12px",
              border: "none",
              background: "transparent",
              cursor: "pointer",
              fontSize: 12.5,
              whiteSpace: "nowrap",
              color: aba === id ? C.verde : C.cinza,
              fontWeight: aba === id ? 700 : 500,
              boxShadow: aba === id ? `inset 0 -2px 0 ${C.verde}` : "none",
            }}
          >
            {label}
          </button>
        ))}
        {divergentes.length > 0 && (
          <span
            style={{
              marginLeft: "auto",
              alignSelf: "center",
              padding: "0 4px",
              fontSize: 11,
              color: C.cinza,
              whiteSpace: "nowrap",
            }}
          >
            Divergem da planilha:{" "}
            <b style={{ color: C.ambarClaro, fontFamily: mono }}>{divergentes.length}</b>
          </span>
        )}
      </div>

      <div style={{ padding: "24px 28px 0", display: "flex", flexDirection: "column", gap: 20 }}>
        {/* seletor de safra */}
        <div
          style={{
            ...cardStyle,
            padding: "14px 18px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            gap: 14,
            overflow: "visible",
          }}
        >
          <label
            style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 230 }}
          >
            <span
              style={{
                fontSize: 9,
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                color: C.cinza,
                fontWeight: 700,
              }}
            >
              Safra
            </span>
            <select
              value={safraId}
              onChange={(e) => {
                setGlebaSel(null);
                irPara(aba, e.target.value);
              }}
              style={{ ...inputStyle, cursor: "pointer" }}
            >
              {safras.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.codigo} — {(STATUS_SELO[s.status] ?? SELO_PADRAO).label}
                </option>
              ))}
            </select>
          </label>
          {(aba === "planejamento" || aba === "orcamento") && (
            <label
              style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 200 }}
            >
              <span
                style={{
                  fontSize: 9,
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  color: C.cinza,
                  fontWeight: 700,
                }}
              >
                Imóvel
              </span>
              <select
                value={filtroImovel}
                onChange={(e) => setFiltroImovel(e.target.value)}
                style={{ ...inputStyle, cursor: "pointer" }}
              >
                <option value="TODOS">Todos os imóveis</option>
                {imoveis.map((i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(aba === "planejamento" || aba === "coleta") && (
            <label
              style={{ display: "flex", flexDirection: "column", gap: 6, flex: 2, minWidth: 240 }}
            >
              <span
                style={{
                  fontSize: 9,
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  color: C.cinza,
                  fontWeight: 700,
                }}
              >
                Buscar
              </span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={
                  aba === "coleta"
                    ? "Placa, motorista, gleba, destino ou romaneio"
                    : "Gleba, talhão, cultura ou cultivar"
                }
                style={inputStyle}
              />
            </label>
          )}
        </div>

        {/* ============ VISÃO GERAL ============ */}
        {aba === "geral" && (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(250px,1fr))",
                gap: 14,
              }}
            >
              {kpis.map((k) => (
                <div
                  key={k.label}
                  style={{
                    ...cardStyle,
                    padding: "16px 18px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 9,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 3, background: k.cor }} />
                    <span
                      style={{
                        fontSize: 9,
                        letterSpacing: "0.16em",
                        textTransform: "uppercase",
                        color: C.cinza,
                        fontWeight: 600,
                      }}
                    >
                      {k.label}
                    </span>
                  </div>
                  <div
                    style={{
                      fontFamily: mono,
                      fontSize: 23,
                      fontWeight: 600,
                      letterSpacing: "-0.03em",
                      whiteSpace: "nowrap",
                      color: k.corValor,
                    }}
                  >
                    {k.valor}
                  </div>
                  <div style={{ fontSize: 11, color: C.cinza }}>{k.sub}</div>
                </div>
              ))}
            </div>

            {divergentes.length > 0 && (
              <div
                style={{
                  ...cardStyle,
                  padding: "14px 18px",
                  background: "#FDF8EF",
                  borderColor: "#E8DCC4",
                  display: "flex",
                  gap: 12,
                  alignItems: "flex-start",
                }}
              >
                <span style={{ ...seloStyle("#FAF1E3", C.ambar), marginTop: 1 }}>Conferir</span>
                <div style={{ fontSize: 12.5, color: C.cinzaEscuro, lineHeight: 1.7 }}>
                  <b>{divergentes.length} gleba(s)</b> têm custo diferente do consolidado da
                  planilha de origem. O sistema soma as aplicações lançadas; o RESUMO da planilha
                  pode estar com fórmula desatualizada. Confira em <b>Planejamento</b>, coluna{" "}
                  <i>Planilha</i>.
                </div>
              </div>
            )}

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0,1.55fr) minmax(0,1fr)",
                gap: 18,
              }}
            >
              <div style={{ ...cardStyle, padding: "18px 20px" }}>
                <h2 style={h2Style}>Custo por imóvel</h2>
                <p style={{ ...subStyle, marginBottom: 16 }}>
                  {D.safra.codigo} · R$ {fmt(custoTotal)} em {fmt(areaTotal)} ha
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
                  {D.por_imovel.map((im, i) => (
                    <div
                      key={im.imovel}
                      style={{ display: "flex", flexDirection: "column", gap: 5 }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "baseline",
                          gap: 10,
                        }}
                      >
                        <span style={{ fontSize: 11.5, fontWeight: 500, color: "#3A342F" }}>
                          {im.imovel}{" "}
                          <span style={{ color: C.cinza }}>
                            · {im.glebas} glebas · {fmt(im.area_ha)} ha
                          </span>
                        </span>
                        <span style={{ fontFamily: mono, fontSize: 11.5, color: C.cinzaEscuro }}>
                          R$ {fmt(im.custo_total)}
                        </span>
                      </div>
                      <div
                        style={{
                          height: 6,
                          background: "#F0ECE5",
                          borderRadius: 99,
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${((im.custo_total / maxCustoImovel) * 100).toFixed(1)}%`,
                            background: paleta[i % paleta.length],
                            borderRadius: 99,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                  {D.por_imovel.length === 0 && (
                    <div style={{ color: C.cinza, fontSize: 12 }}>Sem glebas cadastradas.</div>
                  )}
                </div>
              </div>

              <div style={{ ...cardStyle, padding: "18px 20px" }}>
                <h2 style={h2Style}>Área por cultura</h2>
                <p style={{ ...subStyle, marginBottom: 16 }}>Distribuição do plantio da safra</p>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                    <thead>
                      <tr>
                        <th style={th}>Cultura</th>
                        <th style={{ ...th, textAlign: "right" }}>Glebas</th>
                        <th style={{ ...th, textAlign: "right" }}>Hectares</th>
                        <th style={{ ...th, textAlign: "right" }}>Custo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {porEspecie.map((e) => (
                        <tr key={e.especie} style={{ borderTop: "1px solid #F1EDE6" }}>
                          <td style={{ padding: "9px 10px", fontWeight: 600 }}>{e.especie}</td>
                          <td
                            style={{
                              padding: "9px 10px",
                              textAlign: "right",
                              fontFamily: mono,
                              color: C.cinzaEscuro,
                            }}
                          >
                            {e.glebas}
                          </td>
                          <td style={{ padding: "9px 10px", textAlign: "right", fontFamily: mono }}>
                            {fmt(e.area_ha)}
                          </td>
                          <td style={{ padding: "9px 10px", textAlign: "right", fontFamily: mono }}>
                            {compact(e.custo)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)",
                gap: 18,
              }}
            >
              <div style={{ ...cardStyle, padding: "18px 20px" }}>
                <h2 style={h2Style}>Custo por tipo de insumo</h2>
                <p style={{ ...subStyle, marginBottom: 16 }}>
                  Onde o dinheiro da safra foi aplicado
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
                  {D.por_insumo.slice(0, 9).map((it, i) => (
                    <div
                      key={it.ingrediente_ativo}
                      style={{ display: "flex", flexDirection: "column", gap: 5 }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "baseline",
                          gap: 10,
                        }}
                      >
                        <span
                          style={{ fontSize: 11.5, fontWeight: 500, color: "#3A342F" }}
                          title={it.produtos.join(", ")}
                        >
                          {it.ingrediente_ativo}{" "}
                          <span style={{ color: C.cinza }}>· {it.produtos.length} produtos</span>
                        </span>
                        <span style={{ fontFamily: mono, fontSize: 11.5, color: C.cinzaEscuro }}>
                          R$ {fmt(it.valor)}
                        </span>
                      </div>
                      <div
                        style={{
                          height: 6,
                          background: "#F0ECE5",
                          borderRadius: 99,
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${((it.valor / maxInsumo) * 100).toFixed(1)}%`,
                            background: paleta[i % paleta.length],
                            borderRadius: 99,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                  {D.por_insumo.length === 0 && (
                    <div style={{ color: C.cinza, fontSize: 12 }}>Nenhum insumo lançado ainda.</div>
                  )}
                </div>
              </div>

              <div style={{ ...cardStyle, padding: "18px 20px 14px" }}>
                <h2 style={h2Style}>Custo por passada</h2>
                <p style={{ ...subStyle, marginBottom: 18 }}>
                  Plantio (sem número) e cada aplicação no talhão
                </p>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: `repeat(${Math.max(1, D.por_passada.length)}, minmax(0,1fr))`,
                    gap: 8,
                    alignItems: "end",
                    height: 180,
                  }}
                >
                  {D.por_passada.map((p) => (
                    <div
                      key={p.aplicacao}
                      title={`${p.aplicacao === 0 ? "Plantio" : `Aplicação ${p.aplicacao}`} · R$ ${compact(p.valor)} · ${p.itens} itens`}
                      style={{
                        background: p.aplicacao === 0 ? C.verdeSuave : C.verde,
                        borderRadius: "4px 4px 0 0",
                        height: `${Math.max(2, (p.valor / maxPassada) * 100)}%`,
                      }}
                    />
                  ))}
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: `repeat(${Math.max(1, D.por_passada.length)}, minmax(0,1fr))`,
                    gap: 8,
                    marginTop: 8,
                    borderTop: `1px solid ${C.bordaSuave}`,
                    paddingTop: 8,
                  }}
                >
                  {D.por_passada.map((p) => (
                    <div
                      key={p.aplicacao}
                      style={{
                        textAlign: "center",
                        fontSize: 9,
                        letterSpacing: "0.08em",
                        color: "#9A928A",
                        fontWeight: 600,
                      }}
                    >
                      {p.aplicacao === 0 ? "PL" : p.aplicacao}
                    </div>
                  ))}
                </div>
                {kgColhidos > 0 && (
                  <div
                    style={{
                      marginTop: 14,
                      paddingTop: 12,
                      borderTop: `1px solid ${C.bordaSuave}`,
                      fontSize: 12,
                      color: C.cinzaEscuro,
                    }}
                  >
                    Custo por saca colhida:{" "}
                    <b style={{ fontFamily: mono, color: C.tinta }}>R$ {fmt(custoPorHaColhido)}</b>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* ============ PLANEJAMENTO ============ */}
        {aba === "planejamento" && (
          <div style={cardStyle}>
            <div
              style={{
                padding: "16px 20px",
                borderBottom: `1px solid ${C.bordaSuave}`,
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <div>
                <h2 style={{ ...h2Style, margin: 0 }}>Glebas da safra {D.safra.codigo}</h2>
                <p style={subStyle}>
                  Uma linha por gleba, como no RESUMO da planilha. Custo/ha e custo total são
                  calculados a partir das aplicações lançadas.
                </p>
              </div>
              <span style={{ fontSize: 11, color: C.cinza, fontFamily: mono }}>
                {glebasFiltradas.length} de {D.glebas.length} glebas
              </span>
            </div>
            <Grade<Gleba>
              colunas={colGlebas}
              linhas={glebasFiltradas}
              chaveLinha={(g) => g.id}
              obrigatorios={["codigo", "imovel"]}
              alturaMax={620}
              corLinha={(g) => (Math.abs(num(g.divergencia_planilha)) > 1 ? "#FDFAF3" : undefined)}
              aoEditar={(g, chave, texto) => gravarCelula(`/producao/glebas/${g.id}`, chave, texto)}
              aoCriar={(valores) =>
                criarLinha("/producao/glebas", { producao_safra_id: safraId }, valores)
              }
              aoExcluir={(g) =>
                excluirLinha(
                  `/producao/glebas/${g.id}`,
                  `a gleba ${g.codigo} e suas ${g.qtd_aplicacoes} aplicações`,
                )
              }
              aoColar={(matriz, coluna) =>
                colarBloco(
                  matriz,
                  coluna,
                  colGlebas as unknown as Coluna<never>[],
                  "/producao/glebas/lote",
                  { producao_safra_id: safraId },
                )
              }
              vazio="Nenhuma gleba nesta safra. Digite na última linha ou cole o bloco do RESUMO."
            />
            <AjudaGrade extra="Mudar a área recalcula o custo das aplicações da gleba" />
          </div>
        )}

        {/* ============ ORÇAMENTO E PREPARO ============ */}
        {aba === "orcamento" && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(210px,280px) minmax(0,1fr)",
              gap: 18,
              alignItems: "start",
            }}
          >
            <div style={{ ...cardStyle, maxHeight: 700, overflow: "auto" }}>
              <div
                style={{
                  padding: "14px 16px",
                  borderBottom: `1px solid ${C.bordaSuave}`,
                  position: "sticky",
                  top: 0,
                  background: "#fff",
                  zIndex: 2,
                }}
              >
                <h2 style={{ ...h2Style, margin: 0 }}>Glebas</h2>
                <p style={subStyle}>Escolha a gleba para lançar o receituário</p>
              </div>
              {glebasFiltradas.map((g) => {
                const ativa = g.id === glebaAtual?.id;
                return (
                  <button
                    key={g.id}
                    onClick={() => setGlebaSel(g.id)}
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "left",
                      padding: "11px 16px",
                      border: "none",
                      borderBottom: "1px solid #F1EDE6",
                      cursor: "pointer",
                      background: ativa ? "#F1F5F1" : "#fff",
                      boxShadow: ativa ? `inset 3px 0 0 ${C.verde}` : "none",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 8,
                        alignItems: "baseline",
                      }}
                    >
                      <span
                        style={{
                          fontFamily: mono,
                          fontWeight: 700,
                          fontSize: 12.5,
                          color: ativa ? C.verde : C.tinta,
                        }}
                      >
                        {g.codigo}
                      </span>
                      <span style={{ fontFamily: mono, fontSize: 11, color: C.cinza }}>
                        {compact(num(g.custo_total))}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: C.cinza, marginTop: 2 }}>
                      {g.talhao ?? g.imovel} · {fmt(g.area_ha, 1)} ha · {g.qtd_aplicacoes} itens
                    </div>
                  </button>
                );
              })}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              {glebaAtual && (
                <div style={cardStyle}>
                  <div
                    style={{
                      padding: "16px 20px",
                      borderBottom: `1px solid ${C.bordaSuave}`,
                      display: "flex",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 12,
                    }}
                  >
                    <div>
                      <h2 style={{ ...h2Style, margin: 0 }}>
                        Gleba {glebaAtual.codigo} — {glebaAtual.talhao ?? glebaAtual.imovel}
                      </h2>
                      <p style={subStyle}>
                        {glebaAtual.imovel} · {fmt(glebaAtual.area_ha)} ha (
                        {fmt(glebaAtual.area_alq)} alq) ·{" "}
                        {glebaAtual.especie && glebaAtual.especie !== "0"
                          ? glebaAtual.especie
                          : "sem cultura"}{" "}
                        {glebaAtual.cultivar && glebaAtual.cultivar !== "0"
                          ? `· ${glebaAtual.cultivar}`
                          : ""}
                      </p>
                    </div>
                    <div style={{ display: "flex", gap: 22, flexWrap: "wrap" }}>
                      {[
                        ["Custo/ha", `R$ ${fmt(glebaAtual.custo_ha)}`],
                        ["Custo/alq", `R$ ${fmt(glebaAtual.custo_alq)}`],
                        ["Custo total", `R$ ${fmt(glebaAtual.custo_total)}`],
                        ["Passadas", String(glebaAtual.passadas)],
                      ].map(([rot, val]) => (
                        <div key={rot}>
                          <div
                            style={{
                              fontSize: 9,
                              letterSpacing: "0.14em",
                              textTransform: "uppercase",
                              color: C.cinza,
                              fontWeight: 700,
                            }}
                          >
                            {rot}
                          </div>
                          <div
                            style={{
                              fontFamily: mono,
                              fontSize: 14,
                              fontWeight: 600,
                              marginTop: 3,
                            }}
                          >
                            {val}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <Grade<Aplicacao>
                    colunas={colAplicacoes}
                    linhas={aplicacoesGleba}
                    chaveLinha={(a) => a.id}
                    obrigatorios={["nome_comercial"]}
                    alturaMax={520}
                    aoEditar={(a, chave, texto) =>
                      gravarCelula(`/producao/aplicacoes/${a.id}`, chave, texto)
                    }
                    aoCriar={(valores) =>
                      criarLinha("/producao/aplicacoes", { gleba_id: glebaAtual.id }, valores)
                    }
                    aoExcluir={(a) =>
                      excluirLinha(
                        `/producao/aplicacoes/${a.id}`,
                        `o lançamento de ${a.nome_comercial ?? "insumo"}`,
                      )
                    }
                    aoColar={(matriz, coluna) =>
                      colarBloco(
                        matriz,
                        coluna,
                        colAplicacoes as unknown as Coluna<never>[],
                        "/producao/aplicacoes/lote",
                        { gleba_id: glebaAtual.id },
                      )
                    }
                    vazio="Nenhum insumo nesta gleba. Digite na última linha ou cole o bloco da planilha."
                  />
                  <AjudaGrade extra="Preço/ha e Total saem de preço × dose × área — não se digita" />
                </div>
              )}

              <div style={cardStyle}>
                <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.bordaSuave}` }}>
                  <h2 style={{ ...h2Style, margin: 0 }}>
                    Compromisso por fornecedor — safra inteira
                  </h2>
                  <p style={subStyle}>O que a safra deve a cada empresa, somando todas as glebas</p>
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ background: C.campo }}>
                        <th style={{ ...th, padding: "10px 20px" }}>Fornecedor</th>
                        <th style={{ ...th, textAlign: "right" }}>Itens</th>
                        <th style={{ ...th, textAlign: "right" }}>Valor</th>
                        <th style={{ ...th, textAlign: "right", padding: "10px 20px" }}>
                          Participação
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {D.por_fornecedor.map((f) => (
                        <tr key={f.empresa} style={{ borderTop: "1px solid #F1EDE6" }}>
                          <td style={{ padding: "11px 20px", fontWeight: 600 }}>{f.empresa}</td>
                          <td
                            style={{
                              padding: "11px 10px",
                              textAlign: "right",
                              fontFamily: mono,
                              color: C.cinzaEscuro,
                            }}
                          >
                            {f.itens}
                          </td>
                          <td
                            style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}
                          >
                            {fmt(f.valor)}
                          </td>
                          <td
                            style={{
                              padding: "11px 20px",
                              textAlign: "right",
                              fontFamily: mono,
                              color: C.cinzaEscuro,
                            }}
                          >
                            {custoTotal > 0 ? `${((f.valor / custoTotal) * 100).toFixed(1)}%` : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============ COLETA ============ */}
        {aba === "coleta" && (
          <>
            <div style={cardStyle}>
              <div
                style={{
                  padding: "16px 20px",
                  borderBottom: `1px solid ${C.bordaSuave}`,
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <div>
                  <h2 style={{ ...h2Style, margin: 0 }}>Romaneios da colheita</h2>
                  <p style={subStyle}>
                    Uma linha por viagem, como na aba COLHEITA da planilha. Informe a gleba e o
                    imóvel e o cultivar vêm dela.
                  </p>
                </div>
                <span style={{ fontSize: 11, color: C.cinza, fontFamily: mono }}>
                  {colheitaFiltrada.length} romaneios ·{" "}
                  {compact(colheitaFiltrada.reduce((a, r) => a + num(r.peso_liquido), 0))} kg
                </span>
              </div>
              <Grade<Romaneio>
                colunas={colColheita}
                linhas={colheitaFiltrada}
                chaveLinha={(r) => r.id}
                obrigatorios={["data"]}
                alturaMax={600}
                corLinha={(r) => (num(r.umidade) > 14 ? "#FDFAF3" : undefined)}
                aoEditar={(r, chave, texto) =>
                  gravarCelula(`/producao/colheita/${r.id}`, chave, texto)
                }
                aoCriar={(valores) =>
                  criarLinha(
                    "/producao/colheita",
                    { producao_safra_id: safraId, cultura: D.safra.cultura_principal },
                    valores,
                  )
                }
                aoExcluir={(r) =>
                  excluirLinha(
                    `/producao/colheita/${r.id}`,
                    `o romaneio ${r.romaneio ?? r.viagem ?? ""}`.trim(),
                  )
                }
                aoColar={(matriz, coluna) =>
                  colarBloco(
                    matriz,
                    coluna,
                    colColheita as unknown as Coluna<never>[],
                    "/producao/colheita/lote",
                    { producao_safra_id: safraId, cultura: D.safra.cultura_principal },
                  )
                }
                vazio="Nenhum romaneio nesta safra. Digite na última linha ou cole o bloco da planilha."
              />
              <AjudaGrade extra="Umidade acima de 14% fica destacada" />
            </div>

            <div style={cardStyle}>
              <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.bordaSuave}` }}>
                <h2 style={{ ...h2Style, margin: 0 }}>Produtividade por gleba</h2>
                <p style={subStyle}>
                  Peso líquido dos romaneios dividido pela área plantada — atualiza a cada
                  lançamento
                </p>
              </div>
              <div style={{ overflowX: "auto", maxHeight: 420 }}>
                <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: C.campo, position: "sticky", top: 0, zIndex: 2 }}>
                      <th
                        style={{
                          ...th,
                          padding: "10px 20px",
                          borderBottom: `1px solid ${C.borda}`,
                        }}
                      >
                        Gleba
                      </th>
                      <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>
                        Imóvel / talhão
                      </th>
                      <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>Cultivar</th>
                      <th
                        style={{ ...th, textAlign: "right", borderBottom: `1px solid ${C.borda}` }}
                      >
                        Área (ha)
                      </th>
                      <th
                        style={{ ...th, textAlign: "right", borderBottom: `1px solid ${C.borda}` }}
                      >
                        Viagens
                      </th>
                      <th
                        style={{ ...th, textAlign: "right", borderBottom: `1px solid ${C.borda}` }}
                      >
                        Colhido (kg)
                      </th>
                      <th
                        style={{ ...th, textAlign: "right", borderBottom: `1px solid ${C.borda}` }}
                      >
                        kg/ha
                      </th>
                      <th
                        style={{
                          ...th,
                          textAlign: "right",
                          padding: "10px 20px",
                          borderBottom: `1px solid ${C.borda}`,
                        }}
                      >
                        sc/alq
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {D.produtividade
                      .filter((p) => num(p.kg_colhidos) > 0)
                      .map((p) => (
                        <tr key={p.gleba_id} style={{ borderTop: "1px solid #F1EDE6" }}>
                          <td style={{ padding: "11px 20px", fontFamily: mono, fontWeight: 700 }}>
                            {p.codigo}
                          </td>
                          <td style={{ padding: "11px 10px" }}>
                            {p.imovel}
                            <br />
                            <span style={{ fontSize: 11, color: C.cinza }}>{p.talhao ?? "—"}</span>
                          </td>
                          <td
                            style={{ padding: "11px 10px", fontSize: 11.5, color: C.cinzaEscuro }}
                          >
                            {p.cultivar ?? "—"}
                          </td>
                          <td
                            style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}
                          >
                            {fmt(p.area_ha)}
                          </td>
                          <td
                            style={{
                              padding: "11px 10px",
                              textAlign: "right",
                              fontFamily: mono,
                              color: C.cinzaEscuro,
                            }}
                          >
                            {p.viagens}
                          </td>
                          <td
                            style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}
                          >
                            {fmt(p.kg_colhidos, 0)}
                          </td>
                          <td
                            style={{
                              padding: "11px 10px",
                              textAlign: "right",
                              fontFamily: mono,
                              fontWeight: 600,
                            }}
                          >
                            {fmt(p.kg_por_ha, 0)}
                          </td>
                          <td
                            style={{
                              padding: "11px 20px",
                              textAlign: "right",
                              fontFamily: mono,
                              fontWeight: 600,
                              color: C.verde,
                            }}
                          >
                            {fmt(p.sacas_por_alqueire, 1)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {D.produtividade.every((p) => num(p.kg_colhidos) === 0) && (
                  <div style={{ padding: 26, textAlign: "center", color: C.cinza, fontSize: 12.5 }}>
                    Ainda sem romaneios amarrados a uma gleba.
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* ============ FRETE ============ */}
        {aba === "frete" && (
          <div style={cardStyle}>
            <div
              style={{
                padding: "16px 20px",
                borderBottom: `1px solid ${C.bordaSuave}`,
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <div>
                <h2 style={{ ...h2Style, margin: 0 }}>Frete por caminhão</h2>
                <p style={subStyle}>
                  Consolidação da aba FRETE — peso transportado e valor por tonelada
                </p>
              </div>
              <span style={{ fontSize: 11, color: C.cinza, fontFamily: mono }}>
                Total R$ {fmt(D.frete.reduce((a, f) => a + num(f.valor_total), 0))}
              </span>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: C.campo }}>
                    <th style={{ ...th, padding: "10px 20px" }}>Placa</th>
                    <th style={th}>Motorista</th>
                    <th style={th}>Pesos por cultura (kg)</th>
                    <th style={{ ...th, textAlign: "right" }}>Toneladas</th>
                    <th style={{ ...th, textAlign: "right" }}>R$ / ton</th>
                    <th style={{ ...th, textAlign: "right", padding: "10px 20px" }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {D.frete.map((f) => (
                    <tr key={f.id} style={{ borderTop: "1px solid #F1EDE6" }}>
                      <td style={{ padding: "11px 20px", fontFamily: mono, fontWeight: 700 }}>
                        {f.placa}
                      </td>
                      <td style={{ padding: "11px 10px" }}>{f.motorista ?? "—"}</td>
                      <td style={{ padding: "11px 10px", fontSize: 11.5, color: C.cinzaEscuro }}>
                        {Object.entries(f.pesos_por_cultura ?? {})
                          .filter(([, v]) => v > 0)
                          .map(([k, v]) => `${k} ${fmt(v, 0)}`)
                          .join(" · ") || "—"}
                      </td>
                      <td style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}>
                        {fmt(f.toneladas, 3)}
                      </td>
                      <td
                        style={{
                          padding: "11px 10px",
                          textAlign: "right",
                          fontFamily: mono,
                          color: C.cinzaEscuro,
                        }}
                      >
                        {fmt(f.valor_tonelada)}
                      </td>
                      <td
                        style={{
                          padding: "11px 20px",
                          textAlign: "right",
                          fontFamily: mono,
                          fontWeight: 600,
                        }}
                      >
                        {fmt(f.valor_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ borderTop: `2px solid ${C.borda}`, background: C.campo }}>
                    <td style={{ padding: "11px 20px", fontWeight: 700 }} colSpan={3}>
                      {D.frete.length} caminhões
                    </td>
                    <td
                      style={{
                        padding: "11px 10px",
                        textAlign: "right",
                        fontFamily: mono,
                        fontWeight: 700,
                      }}
                    >
                      {fmt(
                        D.frete.reduce((a, f) => a + num(f.toneladas), 0),
                        3,
                      )}
                    </td>
                    <td />
                    <td
                      style={{
                        padding: "11px 20px",
                        textAlign: "right",
                        fontFamily: mono,
                        fontWeight: 700,
                      }}
                    >
                      {fmt(D.frete.reduce((a, f) => a + num(f.valor_total), 0))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {D.frete.length === 0 && (
              <div style={{ padding: 28, textAlign: "center", color: C.cinza, fontSize: 12.5 }}>
                Sem frete registrado nesta safra.
              </div>
            )}
          </div>
        )}

        {/* ============ CRONOGRAMA FINANCEIRO ============ */}
        {aba === "cronograma" && (
          <>
            <div style={cardStyle}>
              <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.bordaSuave}` }}>
                <h2 style={{ ...h2Style, margin: 0 }}>Vencimentos por mês</h2>
                <p style={subStyle}>
                  O que a safra {D.safra.codigo} compromete, pelo vencimento negociado com cada
                  fornecedor
                </p>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: C.campo }}>
                      <th style={{ ...th, padding: "10px 20px" }}>Ano</th>
                      {D.meses.map((m) => (
                        <th key={m} style={{ ...th, textAlign: "right" }}>
                          {m}
                        </th>
                      ))}
                      <th style={{ ...th, textAlign: "right", padding: "10px 20px" }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {D.cronograma_matriz.map((linha) => (
                      <tr key={linha.ano} style={{ borderTop: "1px solid #F1EDE6" }}>
                        <td style={{ padding: "11px 20px", fontWeight: 700, fontFamily: mono }}>
                          {linha.ano}
                        </td>
                        {linha.meses.map((v, i) => (
                          <td
                            key={i}
                            style={{
                              padding: "11px 8px",
                              textAlign: "right",
                              fontFamily: mono,
                              fontSize: 11.5,
                              color: v > 0 ? C.tinta : "#CFC8BE",
                            }}
                          >
                            {v > 0 ? compact(v) : "—"}
                          </td>
                        ))}
                        <td
                          style={{
                            padding: "11px 20px",
                            textAlign: "right",
                            fontFamily: mono,
                            fontWeight: 700,
                          }}
                        >
                          {fmt(linha.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {D.cronograma_matriz.length === 0 && (
                <div style={{ padding: 28, textAlign: "center", color: C.cinza, fontSize: 12.5 }}>
                  Nenhum vencimento lançado — a safra ainda não tem insumos com data de pagamento.
                </div>
              )}
            </div>

            <div
              style={{
                ...cardStyle,
                padding: "18px 20px",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "flex-end",
                gap: 16,
                overflow: "visible",
              }}
            >
              <div style={{ flex: 1, minWidth: 260 }}>
                <h2 style={h2Style}>Levar para o contas a pagar</h2>
                <p style={subStyle}>
                  Projeta os vencimentos do ano escolhido na matriz grupo × mês da tela Financeiro.
                  Regravar substitui o grupo, sem duplicar.
                </p>
              </div>
              <label style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 120 }}>
                <span
                  style={{
                    fontSize: 9,
                    letterSpacing: "0.16em",
                    textTransform: "uppercase",
                    color: C.cinza,
                    fontWeight: 700,
                  }}
                >
                  Ano
                </span>
                <select
                  value={anoIntegra}
                  onChange={(e) => setAnoIntegra(Number(e.target.value))}
                  style={{ ...inputStyle, cursor: "pointer" }}
                >
                  {(D.cronograma_matriz.length
                    ? D.cronograma_matriz.map((l) => l.ano)
                    : [anoIntegra]
                  ).map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 180 }}>
                <span
                  style={{
                    fontSize: 9,
                    letterSpacing: "0.16em",
                    textTransform: "uppercase",
                    color: C.cinza,
                    fontWeight: 700,
                  }}
                >
                  Grupo no financeiro
                </span>
                <input
                  value={grupoIntegra}
                  onChange={(e) => setGrupoIntegra(e.target.value.toUpperCase())}
                  style={inputStyle}
                />
              </label>
              <button
                onClick={integrarComFinanceiro}
                disabled={salvando || D.cronograma_matriz.length === 0}
                style={{
                  height: 38,
                  padding: "0 18px",
                  border: "none",
                  borderRadius: 10,
                  background: D.cronograma_matriz.length === 0 ? "#CFC8BE" : C.verde,
                  color: "#fff",
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: "0.09em",
                  textTransform: "uppercase",
                  cursor: D.cronograma_matriz.length === 0 ? "not-allowed" : "pointer",
                }}
              >
                {salvando ? "Integrando…" : "Integrar ao financeiro"}
              </button>
            </div>

            <div style={cardStyle}>
              <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.bordaSuave}` }}>
                <h2 style={{ ...h2Style, margin: 0 }}>Vencimentos detalhados</h2>
                <p style={subStyle}>Por data e fornecedor</p>
              </div>
              <div style={{ maxHeight: 460, overflow: "auto" }}>
                <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: C.campo, position: "sticky", top: 0, zIndex: 2 }}>
                      <th
                        style={{
                          ...th,
                          padding: "10px 20px",
                          borderBottom: `1px solid ${C.borda}`,
                        }}
                      >
                        Vencimento
                      </th>
                      <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>Fornecedor</th>
                      <th
                        style={{ ...th, textAlign: "right", borderBottom: `1px solid ${C.borda}` }}
                      >
                        Itens
                      </th>
                      <th
                        style={{
                          ...th,
                          textAlign: "right",
                          padding: "10px 20px",
                          borderBottom: `1px solid ${C.borda}`,
                        }}
                      >
                        Valor
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {D.cronograma.map((v, i) => (
                      <tr
                        key={`${v.vencimento}-${v.empresa}-${i}`}
                        style={{ borderTop: "1px solid #F1EDE6" }}
                      >
                        <td style={{ padding: "11px 20px", fontFamily: mono }}>
                          {dataBr(v.vencimento)}
                        </td>
                        <td style={{ padding: "11px 10px", fontWeight: 500 }}>{v.empresa}</td>
                        <td
                          style={{
                            padding: "11px 10px",
                            textAlign: "right",
                            fontFamily: mono,
                            color: C.cinzaEscuro,
                          }}
                        >
                          {v.itens}
                        </td>
                        <td
                          style={{
                            padding: "11px 20px",
                            textAlign: "right",
                            fontFamily: mono,
                            fontWeight: 600,
                          }}
                        >
                          {fmt(v.valor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ============ IMPORTAÇÕES ============ */}
        {aba === "import" && (
          <div style={{ ...cardStyle, padding: "26px 24px" }}>
            <h2 style={h2Style}>Importar planilha de safra</h2>
            <p style={{ ...subStyle, marginBottom: 18, lineHeight: 1.8 }}>
              Envie o arquivo{" "}
              <code style={{ background: "#F0ECE5", padding: "1px 6px", borderRadius: 5 }}>
                CONTABILIDADE_&lt;CULTURA&gt;_SAFRA_&lt;ANO&gt;.xlsx
              </code>
              . O sistema lê a aba <b>RESUMO</b> (glebas, área, cultura, cultivar e propósito), a
              aba de cada
              <b> gleba</b> (insumos, doses, preços, fornecedor e vencimento), a <b>COLHEITA</b> e o{" "}
              <b>FRETE</b>.
              <br />
              Reimportar o mesmo arquivo <b>substitui</b> a safra correspondente — pode recarregar
              sempre que atualizar a planilha, sem risco de duplicar lançamento.
            </p>
            <div
              onClick={() => arquivoRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) importarPlanilha(f);
              }}
              style={{
                border: `2px dashed ${C.borda}`,
                borderRadius: 12,
                padding: "38px 20px",
                textAlign: "center",
                cursor: "pointer",
                background: C.campo,
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 600, color: C.cinzaEscuro }}>
                Clique ou arraste a planilha da safra
              </div>
              <div style={{ fontSize: 11.5, color: C.cinza, marginTop: 6 }}>.xlsx ou .xlsm</div>
            </div>

            <div style={{ marginTop: 24 }}>
              <h2 style={h2Style}>Safras já carregadas</h2>
              <div style={{ overflowX: "auto", marginTop: 10 }}>
                <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: C.campo }}>
                      <th style={th}>Safra</th>
                      <th style={th}>Situação</th>
                      <th style={{ ...th, textAlign: "right" }}>Glebas</th>
                      <th style={{ ...th, textAlign: "right" }}>Hectares</th>
                      <th style={{ ...th, textAlign: "right" }}>Custo</th>
                      <th style={{ ...th, textAlign: "right" }}>Colhido (kg)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {safras.map((s) => {
                      const sl = STATUS_SELO[s.status] ?? SELO_PADRAO;
                      return (
                        <tr
                          key={s.id}
                          style={{ borderTop: "1px solid #F1EDE6", cursor: "pointer" }}
                          onClick={() => irPara("geral", s.id)}
                        >
                          <td style={{ padding: "11px 10px", fontWeight: 700 }}>{s.codigo}</td>
                          <td style={{ padding: "11px 10px" }}>
                            <span style={seloStyle(sl.bg, sl.cor)}>{sl.label}</span>
                          </td>
                          <td
                            style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}
                          >
                            {s.glebas}
                          </td>
                          <td
                            style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}
                          >
                            {fmt(s.area_ha)}
                          </td>
                          <td
                            style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}
                          >
                            {fmt(s.custo_total)}
                          </td>
                          <td
                            style={{ padding: "11px 10px", textAlign: "right", fontFamily: mono }}
                          >
                            {num(s.kg_colhidos) > 0 ? fmt(s.kg_colhidos, 0) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
