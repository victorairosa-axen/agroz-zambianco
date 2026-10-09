import { useState } from "react";
import useSWR from "swr";
import { Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useEffectiveFazendaId } from "@/lib/store";
import { formatDate, hojeISO, parseDataLocal } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Resumo } from "./RegistrosFrota";

type Leitura = { id: string; horimetro: number; data_registro: string; obs: string | null };
type MaquinaLite = { id: string; nome: string; tipo: string; fazenda_id: string; horimetro_atual: number };

export function HorimetroPainel() {
  const fazendaId = useEffectiveFazendaId();
  const { data: maquinas, mutate: mutateMaq } = useSWR<MaquinaLite[]>("/patrimonio/maquinas", apiFetch);
  const [maqId, setMaqId] = useState("");
  const { data: leituras, mutate } = useSWR<Leitura[]>(maqId ? `/patrimonio/maquinas/${maqId}/horimetro` : null, apiFetch);
  const [valor, setValor] = useState("");
  const [data, setData] = useState(hojeISO());
  const [obs, setObs] = useState("");
  const [salvando, setSalvando] = useState(false);

  const lista = (maquinas ?? []).filter((m) => !fazendaId || m.fazenda_id === fazendaId);
  const ls = leituras ?? [];
  const horas = ls.length > 1 ? Number(ls[ls.length - 1]!.horimetro) - Number(ls[0]!.horimetro) : 0;
  const dias =
    ls.length > 1
      ? (parseDataLocal(ls[ls.length - 1]!.data_registro).getTime() - parseDataLocal(ls[0]!.data_registro).getTime()) / 86400000
      : 0;

  const registrar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    try {
      await apiFetch(`/patrimonio/maquinas/${maqId}/horimetro`, {
        method: "POST",
        body: JSON.stringify({ horimetro: Number(valor), data_registro: data, obs: obs || null }),
      });
      setValor("");
      setObs("");
      await Promise.all([mutate(), mutateMaq()]);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erro ao registrar");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Horímetro</h3>
      <div className="max-w-sm space-y-2">
        <Label className="text-[10px] uppercase font-bold text-muted-foreground">Máquina</Label>
        <select value={maqId} onChange={(e) => setMaqId(e.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
          <option value="">Selecione...</option>
          {lista.map((m) => <option key={m.id} value={m.id}>{m.nome} · {m.tipo}</option>)}
        </select>
      </div>

      {maqId && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Resumo rot="Horímetro atual" val={`${Number(lista.find((m) => m.id === maqId)?.horimetro_atual ?? 0).toLocaleString("pt-BR")} h`} />
            <Resumo rot="Leituras" val={String(ls.length)} />
            <Resumo rot="Horas no histórico" val={`${horas.toLocaleString("pt-BR")} h`} />
            <Resumo rot="Média de uso" val={dias > 0 ? `${(horas / dias).toFixed(1)} h/dia` : "—"} />
          </div>

          <Card>
            <CardHeader><CardTitle className="text-sm uppercase">Nova leitura</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={registrar} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div className="space-y-1"><Label className="text-[10px] uppercase font-bold text-muted-foreground">Horímetro (h)</Label><Input type="number" step="0.1" min={0} value={valor} onChange={(e) => setValor(e.target.value)} required /></div>
                <div className="space-y-1"><Label className="text-[10px] uppercase font-bold text-muted-foreground">Data</Label><Input type="date" value={data} onChange={(e) => setData(e.target.value)} required /></div>
                <div className="space-y-1"><Label className="text-[10px] uppercase font-bold text-muted-foreground">Observação</Label><Input value={obs} onChange={(e) => setObs(e.target.value)} /></div>
                <Button type="submit" disabled={salvando} className="uppercase font-bold text-xs bg-sidebar-primary text-sidebar-primary-foreground">
                  {salvando ? <Loader2 className="w-4 h-4 animate-spin" /> : "Registrar"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader><TableRow><TableHead>Data</TableHead><TableHead className="text-right">Horímetro</TableHead><TableHead className="text-right">Horas trabalhadas</TableHead><TableHead>Observação</TableHead></TableRow></TableHeader>
                <TableBody>
                  {ls.length === 0 ? (
                    <TableRow><TableCell colSpan={4} className="text-center py-6 text-muted-foreground text-sm">Sem leituras.</TableCell></TableRow>
                  ) : (
                    [...ls].reverse().map((l, i, arr) => {
                      const ant = arr[i + 1];
                      return (
                        <TableRow key={l.id}>
                          <TableCell>{formatDate(l.data_registro)}</TableCell>
                          <TableCell className="text-right tabular-nums">{Number(l.horimetro).toLocaleString("pt-BR")} h</TableCell>
                          <TableCell className="text-right tabular-nums">{ant ? `${(Number(l.horimetro) - Number(ant.horimetro)).toLocaleString("pt-BR")} h` : "—"}</TableCell>
                          <TableCell>{l.obs ?? "—"}</TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
