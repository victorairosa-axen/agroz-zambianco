import { useState } from "react";
import useSWR from "swr";
import { CalendarClock, Gauge, ListOrdered, Timer } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useEffectiveFazendaId } from "@/lib/store";
import { formatDate, hojeISO, parseDataLocal } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BotaoSalvar, Spark } from "@/visual";
import { Resumo } from "./RegistrosFrota";
import { ROTULO_CAMPO, SELECT_CLASSE } from "./estilos";

const ROTULO = ROTULO_CAMPO;

type Leitura = { id: string; horimetro: number; data_registro: string; obs: string | null };
type MaquinaLite = {
  id: string;
  nome: string;
  tipo: string;
  fazenda_id: string;
  horimetro_atual: number;
};

export function HorimetroPainel() {
  const fazendaId = useEffectiveFazendaId();
  const { data: maquinas, mutate: mutateMaq } = useSWR<MaquinaLite[]>(
    "/patrimonio/maquinas",
    apiFetch,
  );
  const [maqId, setMaqId] = useState("");
  const { data: leituras, mutate } = useSWR<Leitura[]>(
    maqId ? `/patrimonio/maquinas/${maqId}/horimetro` : null,
    apiFetch,
  );
  const [valor, setValor] = useState("");
  const [data, setData] = useState(hojeISO());
  const [obs, setObs] = useState("");
  const [salvando, setSalvando] = useState(false);

  const lista = (maquinas ?? []).filter((m) => !fazendaId || m.fazenda_id === fazendaId);
  const ls = leituras ?? [];
  const horas = ls.length > 1 ? Number(ls[ls.length - 1]!.horimetro) - Number(ls[0]!.horimetro) : 0;
  const dias =
    ls.length > 1
      ? (parseDataLocal(ls[ls.length - 1]!.data_registro).getTime() -
          parseDataLocal(ls[0]!.data_registro).getTime()) /
        86400000
      : 0;

  // Lança o erro para o BotaoSalvar mostrar "Tentar de novo"; o aviso ao usuário continua o mesmo.
  const registrar = async () => {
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
      throw err;
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-display texto-grande font-bold text-ink">Horímetro</h3>
        <p className="texto-mini text-ink-3">Leituras de horas trabalhadas por máquina</p>
      </div>
      <div className="max-w-sm space-y-1.5">
        <Label className={ROTULO}>Máquina</Label>
        <select value={maqId} onChange={(e) => setMaqId(e.target.value)} className={SELECT_CLASSE}>
          <option value="">Selecione...</option>
          {lista.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nome} · {m.tipo}
            </option>
          ))}
        </select>
      </div>

      {maqId && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Resumo
              rot="Horímetro atual"
              val={`${Number(lista.find((m) => m.id === maqId)?.horimetro_atual ?? 0).toLocaleString("pt-BR")} h`}
              icone={Gauge}
              indice={0}
            />
            <Resumo rot="Leituras" val={String(ls.length)} icone={ListOrdered} indice={1} />
            <Resumo
              rot="Horas no histórico"
              val={`${horas.toLocaleString("pt-BR")} h`}
              icone={Timer}
              indice={2}
            />
            <Resumo
              rot="Média de uso"
              val={dias > 0 ? `${(horas / dias).toFixed(1)} h/dia` : "—"}
              icone={CalendarClock}
              indice={3}
            />
          </div>

          {ls.length > 1 ? (
            <Card>
              <CardContent className="p-4">
                <p className={`${ROTULO} mb-2`}>Evolução do horímetro</p>
                <Spark
                  valores={ls.map((l) => Number(l.horimetro))}
                  altura={48}
                  rotulo="Evolução do horímetro nas leituras"
                />
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="p-4 pb-2">
              <CardTitle className="texto-medio">Nova leitura</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  registrar().catch(() => undefined);
                }}
                className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
              >
                <div className="space-y-1">
                  <Label className={ROTULO}>Horímetro (h)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    min={0}
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className={ROTULO}>Data</Label>
                  <Input
                    type="date"
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className={ROTULO}>Observação</Label>
                  <Input value={obs} onChange={(e) => setObs(e.target.value)} />
                </div>
                <BotaoSalvar
                  type="submit"
                  aoSalvar={registrar}
                  disabled={salvando}
                  className="h-10"
                >
                  Registrar
                </BotaoSalvar>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead className="text-right">Horímetro</TableHead>
                    <TableHead className="text-right">Horas trabalhadas</TableHead>
                    <TableHead>Observação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ls.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-ink-3 texto-pequeno">
                        Sem leituras.
                      </TableCell>
                    </TableRow>
                  ) : (
                    [...ls].reverse().map((l, i, arr) => {
                      const ant = arr[i + 1];
                      return (
                        <TableRow key={l.id}>
                          <TableCell>{formatDate(l.data_registro)}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {Number(l.horimetro).toLocaleString("pt-BR")} h
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {ant
                              ? `${(Number(l.horimetro) - Number(ant.horimetro)).toLocaleString("pt-BR")} h`
                              : "—"}
                          </TableCell>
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
