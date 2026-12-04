import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { Plus, Edit2, PackagePlus } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BotaoSalvar, Esqueleto } from "@/visual";

type Insumo = {
  id: string;
  nome: string;
  unidade_medida: string;
  categoria_id: string | null;
  preco_unitario: number | null;
  observacoes: string | null;
};
type Categoria = { id: string; nome: string };

const UNIDADES = ["L", "kg", "un", "sc", "t", "m", "cx"];
const sel =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const norm = (s: string) => s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const ROTULO = "texto-micro font-semibold uppercase tracking-[.06em] text-ink-3";
/** Tempo para o "Salvo" aparecer no botão antes de o diálogo fechar. */
const MS_FECHAR = 650;

/** Cadastro manual de insumos (tabela insumos). Não gera estoque nem financeiro. */
export function InsumosCadastro() {
  const { data: insumos, mutate, isLoading } = useSWR<Insumo[]>("/insumos", apiFetch);
  const { data: categorias } = useSWR<Categoria[]>("/financeiro/categorias-despesa", apiFetch);
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<Insumo | null>(null);
  const [f, setF] = useState({
    nome: "",
    unidade_medida: "L",
    categoria_id: "",
    preco_unitario: "",
    observacoes: "",
  });
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const fechar = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (fechar.current) clearTimeout(fechar.current);
    },
    [],
  );

  const abrir = (i: Insumo | null) => {
    if (fechar.current) clearTimeout(fechar.current);
    setEditando(i);
    setF({
      nome: i?.nome ?? "",
      unidade_medida: i?.unidade_medida ?? "L",
      categoria_id: i?.categoria_id ?? "",
      preco_unitario: i?.preco_unitario != null ? String(i.preco_unitario) : "",
      observacoes: i?.observacoes ?? "",
    });
    setErro(null);
    setAberto(true);
  };

  /** Mesmas validações e a mesma chamada de antes; o botão mostra salvando → salvo ou o erro. */
  const salvar = async () => {
    const nome = f.nome.trim();
    const falhar = (msg: string): never => {
      setErro(msg);
      throw new Error(msg);
    };
    if (!nome) falhar("Informe o nome");
    const dup = (insumos ?? []).find(
      (i) =>
        norm(i.nome) === norm(nome) &&
        i.unidade_medida === f.unidade_medida &&
        i.id !== editando?.id,
    );
    if (dup) falhar(`Já existe o insumo "${dup.nome}" (${dup.unidade_medida})`);
    const preco = f.preco_unitario === "" ? null : Number(f.preco_unitario);
    if (preco != null && (!Number.isFinite(preco) || preco < 0)) falhar("Preço inválido");
    setErro(null);
    try {
      await apiFetch(editando ? `/insumos/${editando.id}` : "/insumos", {
        method: editando ? "PATCH" : "POST",
        body: JSON.stringify({
          nome,
          unidade_medida: f.unidade_medida,
          categoria_id: f.categoria_id || null,
          preco_unitario: preco,
          observacoes: f.observacoes.trim() || null,
        }),
      });
      await mutate();
      fechar.current = setTimeout(() => setAberto(false), MS_FECHAR);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao salvar");
      throw err;
    }
  };

  const catNome = (id: string | null) => categorias?.find((c) => c.id === id)?.nome ?? "—";
  const lista = (insumos ?? []).filter((i) => !busca || norm(i.nome).includes(norm(busca)));

  return (
    <div className="sup sup--estatico overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sup-linha)] p-4">
        <Input
          placeholder="Buscar insumo..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="max-w-xs"
        />
        <Button onClick={() => abrir(null)} className="gap-2">
          <Plus className="w-4 h-4" aria-hidden /> Cadastrar insumo
        </Button>
      </div>
      <div className="rolagem-x max-h-[70vh] overflow-auto">
        <table className="w-full min-w-[640px] texto-pequeno">
          <thead className="sticky top-0 z-[1] bg-surface-sunk text-left texto-micro uppercase tracking-[.06em] text-ink-3">
            <tr>
              <th className="py-2.5 px-4 font-semibold">Insumo</th>
              <th className="py-2.5 px-4 font-semibold">Unidade</th>
              <th className="py-2.5 px-4 font-semibold">Categoria</th>
              <th className="py-2.5 px-4 font-semibold text-right">Preço padrão</th>
              <th className="py-2.5 px-4 font-semibold">Observações</th>
              <th>
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              [0, 1, 2].map((k) => (
                <tr key={k} className="border-t border-[var(--sup-linha)]">
                  <td colSpan={6} className="py-3 px-4">
                    <Esqueleto altura={14} largura={`${70 - k * 12}%`} />
                  </td>
                </tr>
              ))
            ) : lista.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <div className="vazio">
                    <span className="vazio__icone" aria-hidden>
                      <PackagePlus className="h-5 w-5" />
                    </span>
                    <p className="texto-corpo text-ink-3">Nenhum insumo cadastrado.</p>
                  </div>
                </td>
              </tr>
            ) : (
              lista.map((i) => (
                <tr key={i.id} className="tab-linha border-t border-[var(--sup-linha)]">
                  <td className="py-3 px-4 font-medium text-ink">{i.nome}</td>
                  <td className="py-3 px-4 text-ink-2">{i.unidade_medida}</td>
                  <td className="py-3 px-4 text-ink-2">{catNome(i.categoria_id)}</td>
                  <td className="py-3 px-4 text-right font-display tabular text-ink">
                    {i.preco_unitario != null ? formatCurrency(Number(i.preco_unitario)) : "—"}
                  </td>
                  <td className="py-3 px-4 text-ink-3">{i.observacoes ?? "—"}</td>
                  <td className="py-3 px-4 text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => abrir(i)}
                      aria-label="Editar insumo"
                    >
                      <Edit2 className="w-4 h-4" />
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display tracking-tight">
              {editando ? "Editar insumo" : "Cadastrar insumo"}
            </DialogTitle>
            <DialogDescription>
              O cadastro não gera entrada no estoque nem despesa; isso acontece na compra.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
            <div className="space-y-1">
              <Label className={ROTULO}>Nome *</Label>
              <Input
                value={f.nome}
                onChange={(e) => setF({ ...f, nome: e.target.value })}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className={ROTULO}>Unidade *</Label>
                <select
                  className={sel}
                  value={f.unidade_medida}
                  onChange={(e) => setF({ ...f, unidade_medida: e.target.value })}
                  required
                >
                  {[...new Set([...UNIDADES, f.unidade_medida])].map((u) => (
                    <option key={u} value={u}>
                      {u === "L" ? "L (litros)" : u}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className={ROTULO}>Categoria</Label>
                <select
                  className={sel}
                  value={f.categoria_id}
                  onChange={(e) => setF({ ...f, categoria_id: e.target.value })}
                >
                  <option value="">—</option>
                  {(categorias ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className={ROTULO}>Preço unitário padrão (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min={0}
                value={f.preco_unitario}
                onChange={(e) => setF({ ...f, preco_unitario: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label className={ROTULO}>Observações</Label>
              <Textarea
                rows={2}
                value={f.observacoes}
                onChange={(e) => setF({ ...f, observacoes: e.target.value })}
              />
            </div>
            {erro && (
              <p key={erro} role="alert" className="campo-erro campo-tremer">
                {erro}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setAberto(false)}>
                Cancelar
              </Button>
              <BotaoSalvar type="submit" aoSalvar={salvar} className="h-10 px-4">
                Salvar
              </BotaoSalvar>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
