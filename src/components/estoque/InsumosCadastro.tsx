import { useState } from "react";
import useSWR from "swr";
import { Plus, Edit2, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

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
const sel = "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
const norm = (s: string) => s.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Cadastro manual de insumos (tabela insumos). Não gera estoque nem financeiro. */
export function InsumosCadastro() {
  const { data: insumos, mutate, isLoading } = useSWR<Insumo[]>("/insumos", apiFetch);
  const { data: categorias } = useSWR<Categoria[]>("/financeiro/categorias-despesa", apiFetch);
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<Insumo | null>(null);
  const [f, setF] = useState({ nome: "", unidade_medida: "L", categoria_id: "", preco_unitario: "", observacoes: "" });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");

  const abrir = (i: Insumo | null) => {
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

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const nome = f.nome.trim();
    if (!nome) return setErro("Informe o nome");
    const dup = (insumos ?? []).find((i) => norm(i.nome) === norm(nome) && i.unidade_medida === f.unidade_medida && i.id !== editando?.id);
    if (dup) return setErro(`Já existe o insumo "${dup.nome}" (${dup.unidade_medida})`);
    const preco = f.preco_unitario === "" ? null : Number(f.preco_unitario);
    if (preco != null && (!Number.isFinite(preco) || preco < 0)) return setErro("Preço inválido");
    setSalvando(true);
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
      setAberto(false);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setSalvando(false);
    }
  };

  const catNome = (id: string | null) => categorias?.find((c) => c.id === id)?.nome ?? "—";
  const lista = (insumos ?? []).filter((i) => !busca || norm(i.nome).includes(norm(busca)));

  return (
    <div className="bg-card border border-border rounded-xl flex flex-col h-full overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-border">
        <Input placeholder="Buscar insumo..." value={busca} onChange={(e) => setBusca(e.target.value)} className="max-w-xs" />
        <Button onClick={() => abrir(null)} className="gap-2 font-semibold uppercase tracking-wide">
          <Plus className="w-4 h-4" /> Cadastrar insumo
        </Button>
      </div>
      <div className="flex-1 overflow-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="py-3 px-4 font-semibold">Insumo</th>
              <th className="py-3 px-4 font-semibold">Unidade</th>
              <th className="py-3 px-4 font-semibold">Categoria</th>
              <th className="py-3 px-4 font-semibold text-right">Preço padrão</th>
              <th className="py-3 px-4 font-semibold">Observações</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={6} className="py-8 text-center"><Loader2 className="w-4 h-4 animate-spin inline" /></td></tr>
            ) : lista.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Nenhum insumo cadastrado.</td></tr>
            ) : (
              lista.map((i) => (
                <tr key={i.id} className="border-t border-border">
                  <td className="py-3 px-4 font-medium">{i.nome}</td>
                  <td className="py-3 px-4">{i.unidade_medida}</td>
                  <td className="py-3 px-4">{catNome(i.categoria_id)}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{i.preco_unitario != null ? formatCurrency(Number(i.preco_unitario)) : "—"}</td>
                  <td className="py-3 px-4 text-muted-foreground">{i.observacoes ?? "—"}</td>
                  <td className="py-3 px-4 text-right">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => abrir(i)} aria-label="Editar insumo"><Edit2 className="w-4 h-4" /></Button>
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
            <DialogTitle className="uppercase tracking-tight font-bold">{editando ? "Editar insumo" : "Cadastrar insumo"}</DialogTitle>
            <DialogDescription>O cadastro não gera entrada no estoque nem despesa; isso acontece na compra.</DialogDescription>
          </DialogHeader>
          <form onSubmit={salvar} className="space-y-4">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">Nome *</Label>
              <Input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px] uppercase font-bold text-muted-foreground">Unidade *</Label>
                <select className={sel} value={f.unidade_medida} onChange={(e) => setF({ ...f, unidade_medida: e.target.value })} required>
                  {[...new Set([...UNIDADES, f.unidade_medida])].map((u) => <option key={u} value={u}>{u === "L" ? "L (litros)" : u}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] uppercase font-bold text-muted-foreground">Categoria</Label>
                <select className={sel} value={f.categoria_id} onChange={(e) => setF({ ...f, categoria_id: e.target.value })}>
                  <option value="">—</option>
                  {(categorias ?? []).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">Preço unitário padrão (R$)</Label>
              <Input type="number" step="0.01" min={0} value={f.preco_unitario} onChange={(e) => setF({ ...f, preco_unitario: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase font-bold text-muted-foreground">Observações</Label>
              <Textarea rows={2} value={f.observacoes} onChange={(e) => setF({ ...f, observacoes: e.target.value })} />
            </div>
            {erro && <p className="text-xs text-destructive">{erro}</p>}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setAberto(false)}>Cancelar</Button>
              <Button type="submit" disabled={salvando}>{salvando ? <Loader2 className="w-4 h-4 animate-spin" /> : "Salvar"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
