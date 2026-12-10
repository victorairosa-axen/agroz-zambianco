import { Fragment, useMemo, useState } from "react";
import useSWR from "swr";
import {
  Plus,
  Edit2,
  Trash2,
  AlertCircle,
  Paperclip,
  ChevronDown,
  ListOrdered,
  Wallet,
  Droplets,
  Tag,
  type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { apiFetch } from "@/lib/api";
import { useEffectiveFazendaId } from "@/lib/store";
import { formatCurrency, formatDate, hojeISO } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AnexosDaLinha, AnexosManutencao, enviarAnexo } from "./AnexosManutencao";
import { ROTULO_CAMPO, SELECT_CLASSE } from "./estilos";
import { BotaoSalvar, Esqueleto, KpiCartao, MOLA } from "@/visual";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Chaves =
  | "maquina_id"
  | "fazenda_id"
  | "insumo_id"
  | "data"
  | "vencimento"
  | "combustivel"
  | "origem"
  | "tipo"
  | "categoria"
  | "fornecedor"
  | "litros"
  | "preco_litro"
  | "km"
  | "horimetro"
  | "motorista"
  | "observacoes"
  | "descricao"
  | "pecas"
  | "valor_pecas"
  | "valor_mao_obra"
  | "anexo_url"
  | "documento"
  | "quantidade"
  | "unidade_medida"
  | "valor_unitario"
  | "valor_total"
  | "lancamento_financeiro_id"
  | "maquina"
  | "insumo";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Registro = { id: string } & { [K in Chaves]?: any };
type Form = { [K in Chaves]?: string };
type Opcao = { value: string; label: string };
type MaquinaLite = {
  id: string;
  nome: string;
  tipo: string;
  fazenda_id: string;
  combustivel_padrao?: string | null;
};

type Campo = {
  nome: Chaves;
  rotulo: string;
  tipo: "text" | "number" | "date" | "select" | "textarea";
  opcoes?: Opcao[] | "maquinas" | "veiculos" | "nao_veiculos" | "fazendas" | "insumos";
  obrigatorio?: boolean;
  passo?: string;
  largo?: boolean;
};

export type RecursoFrota =
  "abastecimentos" | "manutencoes" | "compras-combustivel" | "compras-insumos" | "despesas-veiculo";

const VEICULOS = ["Caminhão", "Utilitário"];
const COMBUSTIVEIS: Opcao[] = [
  "Diesel S10",
  "Diesel S500",
  "Gasolina",
  "Etanol",
  "Arla 32",
  "Outro",
].map((v) => ({ value: v, label: v }));
const TIPOS_MANUT: Opcao[] = [
  { value: "preventiva", label: "Preventiva" },
  { value: "corretiva", label: "Corretiva" },
  { value: "revisao", label: "Revisão" },
  { value: "troca_oleo", label: "Troca de óleo" },
  { value: "pneus", label: "Pneus" },
  { value: "outros", label: "Outros" },
];
const CAT_INSUMO: Opcao[] = [
  { value: "oleo_lubrificante", label: "Óleo / lubrificante" },
  { value: "pecas", label: "Peças" },
  { value: "outros", label: "Outros" },
];
/** IPVA, seguro e taxas do veículo (tabela despesas_veiculos). */
const TIPOS_DOC: Opcao[] = [
  { value: "ipva", label: "IPVA" },
  { value: "seguro", label: "Seguro" },
  { value: "licenciamento", label: "Licenciamento" },
  { value: "outros", label: "Outros" },
];

const hoje = hojeISO;

function camposDe(
  recurso: RecursoFrota,
  escopo: "veiculos" | "nao_veiculos" | "maquinas",
): Campo[] {
  switch (recurso) {
    case "abastecimentos":
      return [
        {
          nome: "maquina_id",
          rotulo: escopo === "veiculos" ? "Veículo" : "Máquina",
          tipo: "select",
          opcoes: escopo,
          obrigatorio: true,
        },
        { nome: "data", rotulo: "Data", tipo: "date", obrigatorio: true },
        {
          nome: "combustivel",
          rotulo: "Combustível",
          tipo: "select",
          opcoes: COMBUSTIVEIS,
          obrigatorio: true,
        },
        {
          nome: "origem",
          rotulo: "Origem",
          tipo: "select",
          opcoes: [
            { value: "posto", label: "Posto (gera despesa)" },
            { value: "estoque_proprio", label: "Tanque próprio" },
          ],
          obrigatorio: true,
        },
        { nome: "fornecedor", rotulo: "Posto/fornecedor", tipo: "text" },
        { nome: "litros", rotulo: "Litros", tipo: "number", passo: "0.01", obrigatorio: true },
        {
          nome: "preco_litro",
          rotulo: "Preço por litro (R$)",
          tipo: "number",
          passo: "0.001",
          obrigatorio: true,
        },
        escopo === "veiculos"
          ? { nome: "km", rotulo: "KM no abastecimento", tipo: "number", passo: "1" }
          : { nome: "horimetro", rotulo: "Horímetro (h)", tipo: "number", passo: "0.1" },
        ...(escopo === "veiculos"
          ? [{ nome: "motorista", rotulo: "Motorista", tipo: "text" } as Campo]
          : []),
        { nome: "observacoes", rotulo: "Observações", tipo: "textarea", largo: true },
      ];
    case "manutencoes":
      return [
        {
          nome: "maquina_id",
          rotulo: "Máquina/veículo",
          tipo: "select",
          opcoes: "maquinas",
          obrigatorio: true,
        },
        { nome: "data", rotulo: "Data", tipo: "date", obrigatorio: true },
        { nome: "tipo", rotulo: "Tipo", tipo: "select", opcoes: TIPOS_MANUT, obrigatorio: true },
        { nome: "fornecedor", rotulo: "Fornecedor/oficina", tipo: "text" },
        {
          nome: "descricao",
          rotulo: "Descrição do serviço",
          tipo: "text",
          obrigatorio: true,
          largo: true,
        },
        { nome: "pecas", rotulo: "Peças utilizadas", tipo: "textarea", largo: true },
        { nome: "valor_pecas", rotulo: "Valor das peças (R$)", tipo: "number", passo: "0.01" },
        { nome: "valor_mao_obra", rotulo: "Mão de obra (R$)", tipo: "number", passo: "0.01" },
        { nome: "km", rotulo: "KM", tipo: "number", passo: "1" },
        { nome: "horimetro", rotulo: "Horímetro (h)", tipo: "number", passo: "0.1" },
        {
          nome: "anexo_url",
          rotulo: "Link externo do documento (opcional)",
          tipo: "text",
          largo: true,
        },
        { nome: "observacoes", rotulo: "Observações", tipo: "textarea", largo: true },
      ];
    case "compras-combustivel":
      return [
        { nome: "data", rotulo: "Data", tipo: "date", obrigatorio: true },
        {
          nome: "combustivel",
          rotulo: "Combustível",
          tipo: "select",
          opcoes: COMBUSTIVEIS,
          obrigatorio: true,
        },
        { nome: "fornecedor", rotulo: "Fornecedor/posto", tipo: "text" },
        { nome: "fazenda_id", rotulo: "Fazenda", tipo: "select", opcoes: "fazendas" },
        { nome: "litros", rotulo: "Litros", tipo: "number", passo: "0.01", obrigatorio: true },
        {
          nome: "preco_litro",
          rotulo: "Preço por litro (R$)",
          tipo: "number",
          passo: "0.001",
          obrigatorio: true,
        },
        { nome: "documento", rotulo: "Documento/NF", tipo: "text" },
        { nome: "observacoes", rotulo: "Observações", tipo: "textarea", largo: true },
      ];
    case "despesas-veiculo":
      return [
        {
          nome: "maquina_id",
          rotulo: "Máquina/veículo",
          tipo: "select",
          opcoes: "maquinas",
          obrigatorio: true,
        },
        { nome: "tipo", rotulo: "Tipo", tipo: "select", opcoes: TIPOS_DOC, obrigatorio: true },
        { nome: "data", rotulo: "Data", tipo: "date", obrigatorio: true },
        { nome: "vencimento", rotulo: "Vencimento", tipo: "date" },
        { nome: "fornecedor", rotulo: "Seguradora/órgão", tipo: "text" },
        {
          nome: "valor_total",
          rotulo: "Valor (R$)",
          tipo: "number",
          passo: "0.01",
          obrigatorio: true,
        },
        { nome: "observacoes", rotulo: "Observações", tipo: "textarea", largo: true },
      ];
    default:
      return [
        {
          nome: "insumo_id",
          rotulo: "Insumo",
          tipo: "select",
          opcoes: "insumos",
          obrigatorio: true,
        },
        {
          nome: "categoria",
          rotulo: "Categoria",
          tipo: "select",
          opcoes: CAT_INSUMO,
          obrigatorio: true,
        },
        { nome: "data", rotulo: "Data da compra", tipo: "date", obrigatorio: true },
        { nome: "fornecedor", rotulo: "Fornecedor", tipo: "text" },
        {
          nome: "quantidade",
          rotulo: "Quantidade",
          tipo: "number",
          passo: "0.01",
          obrigatorio: true,
        },
        { nome: "unidade_medida", rotulo: "Unidade", tipo: "text" },
        {
          nome: "valor_unitario",
          rotulo: "Valor unitário (R$)",
          tipo: "number",
          passo: "0.01",
          obrigatorio: true,
        },
        { nome: "fazenda_id", rotulo: "Fazenda", tipo: "select", opcoes: "fazendas" },
        { nome: "maquina_id", rotulo: "Máquina (opcional)", tipo: "select", opcoes: "maquinas" },
        { nome: "observacoes", rotulo: "Observações", tipo: "textarea", largo: true },
      ];
  }
}

function totalCalculado(recurso: RecursoFrota, f: Form) {
  const n = (k: Chaves) => Number(f[k] || 0);
  if (recurso === "manutencoes") return n("valor_pecas") + n("valor_mao_obra");
  if (recurso === "compras-insumos") return n("quantidade") * n("valor_unitario");
  if (recurso === "despesas-veiculo") return n("valor_total");
  return n("litros") * n("preco_litro");
}

interface Props {
  recurso: RecursoFrota;
  titulo: string;
  escopo?: "veiculos" | "nao_veiculos" | "maquinas";
  maquinaId?: string;
}

export function RegistrosFrota({ recurso, titulo, escopo = "maquinas", maquinaId }: Props) {
  const fazendaId = useEffectiveFazendaId();
  const qs = new URLSearchParams();
  if (fazendaId) qs.set("fazenda_id", fazendaId);
  if (maquinaId) qs.set("maquina_id", maquinaId);
  const {
    data: registros,
    mutate,
    isLoading,
  } = useSWR<Registro[]>(`/frota/${recurso}?${qs}`, apiFetch);
  const { data: maquinas } = useSWR<MaquinaLite[]>("/patrimonio/maquinas", apiFetch);
  const { data: fazendas } = useSWR<{ id: string; nome: string }[]>("/fazendas", apiFetch);
  const { data: insumos } = useSWR<{ id: string; nome: string; unidade_medida: string }[]>(
    recurso === "compras-insumos" ? "/insumos" : null,
    apiFetch,
  );

  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<Registro | null>(null);
  const [form, setForm] = useState<Form>({});
  const [flags, setFlags] = useState({ financeiro: true, estoque: true });
  const [salvando, setSalvando] = useState(false);
  const [pendentes, setPendentes] = useState<File[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  // Linha da manutenção com os anexos abertos (só visual; os anexos vêm quando a linha abre).
  const [linhaAberta, setLinhaAberta] = useState<string | null>(null);

  const campos = camposDe(recurso, escopo);
  const maqMap = useMemo(() => new Map((maquinas ?? []).map((m) => [m.id, m])), [maquinas]);

  const lista = (registros ?? []).filter((r) => {
    if (escopo === "maquinas" || !r.maquina_id) return true;
    const t = maqMap.get(r.maquina_id as string)?.tipo ?? "";
    return escopo === "veiculos" ? VEICULOS.includes(t) : !VEICULOS.includes(t);
  });

  const opcoes = (c: Campo): Opcao[] => {
    if (Array.isArray(c.opcoes)) return c.opcoes;
    if (c.opcoes === "fazendas")
      return (fazendas ?? []).map((f) => ({ value: f.id, label: f.nome }));
    if (c.opcoes === "insumos")
      return (insumos ?? []).map((i) => ({
        value: i.id,
        label: `${i.nome} (${i.unidade_medida})`,
      }));
    const ms = (maquinas ?? []).filter((m) => {
      if (fazendaId && m.fazenda_id !== fazendaId) return false;
      if (c.opcoes === "veiculos") return VEICULOS.includes(m.tipo);
      if (c.opcoes === "nao_veiculos") return !VEICULOS.includes(m.tipo);
      return true;
    });
    return ms.map((m) => ({ value: m.id, label: `${m.nome}${m.tipo ? ` · ${m.tipo}` : ""}` }));
  };

  const abrir = (r: Registro | null) => {
    setEditando(r);
    const f: Form = {};
    for (const c of campos) f[c.nome] = r?.[c.nome] != null ? String(r[c.nome]) : "";
    if (!r) {
      f.data = hoje();
      if (recurso === "abastecimentos" || recurso === "compras-combustivel")
        f.combustivel = "Diesel S10";
      if (recurso === "abastecimentos") f.origem = "posto";
      if (recurso === "manutencoes") f.tipo = "corretiva";
      if (recurso === "compras-insumos") f.categoria = "oleo_lubrificante";
      if (recurso === "despesas-veiculo") f.tipo = "ipva";
      if (fazendaId && "fazenda_id" in f) f.fazenda_id = fazendaId;
      if (maquinaId && "maquina_id" in f) f.maquina_id = maquinaId;
      if (recurso === "abastecimentos" && f.maquina_id) {
        const cp = combPadrao(f.maquina_id);
        if (cp) f.combustivel = cp;
      }
    }
    setForm(f);
    setFlags({ financeiro: true, estoque: true });
    setPendentes([]);
    setErro(null);
    setAberto(true);
  };

  // "Flex" é tipo de motor, não combustível de abastecimento: sugere gasolina.
  const combPadrao = (id: string) => {
    const c = maqMap.get(id)?.combustivel_padrao;
    if (!c) return null;
    return c === "Flex" ? "Gasolina" : c;
  };

  const set = (k: Chaves, v: string) => {
    setForm((f) => {
      const n: Form = { ...f, [k]: v };
      if (k === "maquina_id" && recurso === "abastecimentos" && !editando) {
        const cp = combPadrao(v);
        if (cp) n.combustivel = cp;
      }
      if (k === "insumo_id" && !f.unidade_medida) {
        n.unidade_medida = insumos?.find((i) => i.id === v)?.unidade_medida ?? "";
      }
      return n;
    });
  };

  // Lança o erro para o BotaoSalvar mostrar "Tentar de novo"; a mensagem continua no formulário.
  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    let falhaEmAnexo = false;
    try {
      const payload: Record<string, unknown> = {};
      for (const c of campos) payload[c.nome] = form[c.nome] === "" ? null : form[c.nome];
      if (!editando) {
        payload["gerar_financeiro"] = flags.financeiro;
        payload["gerar_estoque"] = flags.estoque;
      }
      const salvo = await apiFetch<{ id: string }>(
        editando ? `/frota/${recurso}/${editando.id}` : `/frota/${recurso}`,
        {
          method: editando ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      );
      if (recurso === "manutencoes" && pendentes.length) {
        // Registro já salvo: falha no envio não perde os dados; o usuário pode reenviar editando.
        if (!editando) setEditando({ ...(salvo as Registro) });
        const falhas: string[] = [];
        for (const f of pendentes) {
          try {
            await enviarAnexo(salvo.id, f);
          } catch (e) {
            falhas.push(`${f.name}: ${e instanceof Error ? e.message : "falha"}`);
          }
        }
        setPendentes([]);
        if (falhas.length) {
          await mutate();
          setErro(`Manutenção salva, mas houve falha em anexos: ${falhas.join("; ")}`);
          falhaEmAnexo = true;
          throw new Error("falha em anexos");
        }
      }
      await mutate();
      setAberto(false);
    } catch (err) {
      if (!falhaEmAnexo) setErro(err instanceof Error ? err.message : "Erro ao salvar");
      throw err;
    } finally {
      setSalvando(false);
    }
  };

  const excluir = async (r: Registro) => {
    if (
      !confirm(
        "Excluir este registro? O lançamento financeiro e a entrada de estoque vinculados serão desfeitos.",
      )
    )
      return;
    try {
      await apiFetch(`/frota/${recurso}/${r.id}`, { method: "DELETE" });
      await mutate();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erro ao excluir");
    }
  };

  const nomeMaq = (r: Registro) =>
    (r.maquina as { nome?: string } | null)?.nome ??
    maqMap.get(r.maquina_id as string)?.nome ??
    "—";

  const colunas: { rot: string; val: (r: Registro) => React.ReactNode; dir?: boolean }[] = [
    { rot: "Data", val: (r) => formatDate(r.data as string) },
    ...(recurso === "compras-combustivel"
      ? [{ rot: "Combustível", val: (r: Registro) => r.combustivel as string }]
      : recurso === "compras-insumos"
        ? [
            {
              rot: "Insumo",
              val: (r: Registro) => (r.insumo as { nome?: string } | null)?.nome ?? "—",
            },
          ]
        : [{ rot: escopo === "veiculos" ? "Veículo" : "Máquina", val: nomeMaq }]),
    ...(recurso === "manutencoes"
      ? [
          {
            rot: "Tipo",
            val: (r: Registro) =>
              TIPOS_MANUT.find((t) => t.value === r.tipo)?.label ?? (r.tipo as string),
          },
          { rot: "Serviço", val: (r: Registro) => r.descricao as string },
          {
            rot: "KM / h",
            val: (r: Registro) => [r.km, r.horimetro].filter((v) => v != null).join(" / ") || "—",
          },
        ]
      : recurso === "compras-insumos"
        ? [
            {
              rot: "Qtd",
              val: (r: Registro) =>
                `${Number(r.quantidade).toLocaleString("pt-BR")} ${r.unidade_medida ?? ""}`,
              dir: true,
            },
            {
              rot: "Unitário",
              val: (r: Registro) => formatCurrency(Number(r.valor_unitario)),
              dir: true,
            },
            { rot: "Máquina", val: (r: Registro) => (r.maquina_id ? nomeMaq(r) : "—") },
          ]
        : recurso === "despesas-veiculo"
          ? [
              {
                rot: "Tipo",
                val: (r: Registro) =>
                  TIPOS_DOC.find((t) => t.value === r.tipo)?.label ?? (r.tipo as string),
              },
              {
                rot: "Vencimento",
                val: (r: Registro) => (r.vencimento ? formatDate(r.vencimento as string) : "—"),
              },
            ]
          : [
              {
                rot: "Litros",
                val: (r: Registro) => Number(r.litros).toLocaleString("pt-BR"),
                dir: true,
              },
              {
                rot: "R$/L",
                val: (r: Registro) =>
                  Number(r.preco_litro).toLocaleString("pt-BR", { minimumFractionDigits: 3 }),
                dir: true,
              },
              ...(recurso === "abastecimentos"
                ? [
                    {
                      rot: escopo === "veiculos" ? "KM" : "Horímetro",
                      val: (r: Registro) =>
                        (
                          (escopo === "veiculos" ? r.km : r.horimetro) as number | null
                        )?.toLocaleString("pt-BR") ?? "—",
                      dir: true,
                    },
                    {
                      rot: "Origem",
                      val: (r: Registro) =>
                        r.origem === "estoque_proprio" ? "Tanque próprio" : "Posto",
                    },
                  ]
                : []),
            ]),
    { rot: "Fornecedor", val: (r) => (r.fornecedor as string) || "—" },
    {
      rot: "Total",
      val: (r) => <span className="font-semibold">{formatCurrency(Number(r.valor_total))}</span>,
      dir: true,
    },
    { rot: "Financeiro", val: (r) => (r.lancamento_financeiro_id ? "Lançado" : "—") },
  ];

  const nCols = colunas.length + 1 + (recurso === "manutencoes" ? 1 : 0);
  const total = lista.reduce((s, r) => s + Number(r.valor_total ?? 0), 0);
  const litros = lista.reduce((s, r) => s + Number(r.litros ?? 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display texto-grande font-bold text-ink">{titulo}</h3>
        <Button size="sm" onClick={() => abrir(null)} className="gap-2 h-9">
          <Plus className="w-4 h-4" /> Novo registro
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Resumo rot="Registros" val={String(lista.length)} icone={ListOrdered} indice={0} />
        <Resumo rot="Valor total" val={formatCurrency(total)} icone={Wallet} indice={1} />
        {(recurso === "abastecimentos" || recurso === "compras-combustivel") && (
          <>
            <Resumo rot="Litros" val={litros.toLocaleString("pt-BR")} icone={Droplets} indice={2} />
            <Resumo
              rot="Preço médio/L"
              val={litros ? formatCurrency(total / litros) : "—"}
              icone={Tag}
              indice={3}
            />
          </>
        )}
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {colunas.map((c) => (
                  <TableHead key={c.rot} className={c.dir ? "text-right" : undefined}>
                    {c.rot}
                  </TableHead>
                ))}
                {recurso === "manutencoes" && <TableHead>Anexos</TableHead>}
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                [0, 1, 2].map((i) => (
                  <TableRow key={i} aria-hidden>
                    <TableCell colSpan={nCols}>
                      <Esqueleto altura={14} />
                    </TableCell>
                  </TableRow>
                ))
              ) : lista.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={nCols} className="text-center py-8 text-ink-3 texto-pequeno">
                    Nenhum registro.
                  </TableCell>
                </TableRow>
              ) : (
                lista.map((r) => {
                  const aberta = linhaAberta === r.id;
                  return (
                    <Fragment key={r.id}>
                      <TableRow data-state={aberta ? "selected" : undefined}>
                        {colunas.map((c) => (
                          <TableCell
                            key={c.rot}
                            className={c.dir ? "text-right tabular-nums" : undefined}
                          >
                            {c.val(r)}
                          </TableCell>
                        ))}
                        {recurso === "manutencoes" && (
                          <TableCell>
                            <button
                              type="button"
                              onClick={() => setLinhaAberta(aberta ? null : r.id)}
                              aria-expanded={aberta}
                              aria-label={`${aberta ? "Fechar" : "Ver"} anexos deste registro`}
                              className="inline-flex items-center gap-1 rounded-full border border-border-strong bg-surface px-2 py-0.5 texto-mini font-semibold text-ink-2 transition-colors hover:border-accent hover:text-accent-ink"
                            >
                              <Paperclip className="w-3 h-3" aria-hidden />
                              {aberta ? "Fechar" : "Ver"}
                              <motion.span
                                animate={{ rotate: aberta ? 180 : 0 }}
                                transition={MOLA}
                                className="inline-flex"
                              >
                                <ChevronDown className="w-3 h-3" aria-hidden />
                              </motion.span>
                            </button>
                          </TableCell>
                        )}
                        <TableCell className="text-right whitespace-nowrap">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => abrir(r)}
                            aria-label="Editar"
                          >
                            <Edit2 className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-error"
                            onClick={() => excluir(r)}
                            aria-label="Excluir"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                      {recurso === "manutencoes" && aberta && (
                        <TableRow className="hover:bg-transparent">
                          <TableCell colSpan={nCols} className="bg-[rgba(26,23,19,.02)] py-2">
                            <AnexosDaLinha
                              manutencaoId={r.id}
                              linkExterno={(r.anexo_url as string | null) ?? null}
                            />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editando ? "Editar" : "Novo"} — {titulo}
            </DialogTitle>
            <DialogDescription>
              {recurso === "despesas-veiculo"
                ? "O valor entra no custo da máquina na aba Custos."
                : "O valor total é calculado automaticamente."}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              salvar().catch(() => undefined);
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {campos.map((c) => (
                <div key={c.nome} className={c.largo ? "space-y-2 sm:col-span-2" : "space-y-2"}>
                  <Label className={ROTULO_CAMPO}>
                    {c.rotulo}
                    {c.obrigatorio ? " *" : ""}
                  </Label>
                  {c.tipo === "select" ? (
                    <select
                      value={form[c.nome] ?? ""}
                      onChange={(e) => set(c.nome, e.target.value)}
                      required={c.obrigatorio}
                      className={SELECT_CLASSE}
                    >
                      <option value="">{c.obrigatorio ? "Selecione..." : "—"}</option>
                      {opcoes(c).map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : c.tipo === "textarea" ? (
                    <Textarea
                      value={form[c.nome] ?? ""}
                      onChange={(e) => set(c.nome, e.target.value)}
                      rows={2}
                    />
                  ) : (
                    <Input
                      type={c.tipo}
                      step={c.passo}
                      min={c.tipo === "number" ? 0 : undefined}
                      value={form[c.nome] ?? ""}
                      onChange={(e) => set(c.nome, e.target.value)}
                      required={c.obrigatorio}
                    />
                  )}
                </div>
              ))}
              {recurso === "manutencoes" && (
                <AnexosManutencao
                  manutencaoId={editando?.id ?? null}
                  pendentes={pendentes}
                  onPendentes={setPendentes}
                />
              )}
            </div>

            {recurso !== "despesas-veiculo" && (
              <div className="rounded-xl border border-[rgba(61,122,79,.18)] bg-accent-soft px-4 py-3 flex items-center justify-between">
                <span className={ROTULO_CAMPO}>Valor total</span>
                <span className="font-display texto-subtitulo font-bold tabular text-accent-ink">
                  {formatCurrency(totalCalculado(recurso, form))}
                </span>
              </div>
            )}

            {!editando && (
              <div className="space-y-2">
                {!(recurso === "abastecimentos" && form.origem === "estoque_proprio") && (
                  <label className="flex items-center gap-2 texto-corpo text-ink-2">
                    <Checkbox
                      checked={flags.financeiro}
                      onCheckedChange={(v) => setFlags((f) => ({ ...f, financeiro: !!v }))}
                    />
                    Lançar despesa no Financeiro
                  </label>
                )}
                {recurso === "compras-insumos" && (
                  <label className="flex items-center gap-2 texto-corpo text-ink-2">
                    <Checkbox
                      checked={flags.estoque}
                      onCheckedChange={(v) => setFlags((f) => ({ ...f, estoque: !!v }))}
                    />
                    Dar entrada no Estoque (requer fazenda)
                  </label>
                )}
              </div>
            )}

            {erro && (
              <div
                role="alert"
                className="campo-erro campo-tremer flex items-center gap-2 rounded-lg border border-error bg-error-soft p-3"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden /> {erro}
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setAberto(false)}>
                Cancelar
              </Button>
              <BotaoSalvar
                type="submit"
                aoSalvar={salvar}
                disabled={salvando}
                className="h-9 min-w-[120px]"
              >
                Salvar
              </BotaoSalvar>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Indicador das telas de frota: mesmo rótulo e valor de antes, agora no KpiCartao da base visual. */
export function Resumo({
  rot,
  val,
  icone,
  indice,
}: {
  rot: string;
  val: string;
  icone?: LucideIcon | undefined;
  indice?: number | undefined;
}) {
  return <KpiCartao rotulo={rot} valor={val} icone={icone} indice={indice} />;
}
