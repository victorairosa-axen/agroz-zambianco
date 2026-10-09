import { useRef, useState } from "react";
import useSWR from "swr";
import { Paperclip, Trash2, Loader2, FileText } from "lucide-react";
import { apiFetch, apiUpload } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

type Anexo = { id: string; nome_arquivo: string; tamanho_bytes: number | null; url: string | null };

export const ANEXO_TIPOS = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const ANEXO_MAX = 10 * 1024 * 1024;

export function validarAnexo(f: File): string | null {
  if (!ANEXO_TIPOS.includes(f.type)) return `${f.name}: tipo não permitido (use PDF, JPG, PNG ou WEBP)`;
  if (f.size > ANEXO_MAX) return `${f.name}: maior que 10 MB`;
  return null;
}

export async function enviarAnexo(manutencaoId: string, f: File) {
  const fd = new FormData();
  fd.append("arquivo", f);
  return apiUpload(`/frota/manutencoes/${manutencaoId}/anexos`, fd);
}

const kb = (b: number | null) => (b == null ? "" : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`);

interface Props {
  manutencaoId: string | null;
  pendentes: File[];
  onPendentes: (f: File[]) => void;
}

/** Anexos da manutenção: com registro salvo envia direto; em registro novo, guarda os arquivos para enviar após salvar. */
export function AnexosManutencao({ manutencaoId, pendentes, onPendentes }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const { data: anexos, mutate } = useSWR<Anexo[]>(manutencaoId ? `/frota/manutencoes/${manutencaoId}/anexos` : null, apiFetch);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const escolher = async (files: FileList | null) => {
    setErro(null);
    const lista = Array.from(files ?? []);
    if (ref.current) ref.current.value = "";
    const erros = lista.map(validarAnexo).filter(Boolean);
    const validos = lista.filter((f) => !validarAnexo(f));
    if (erros.length) setErro(erros.join("; "));
    if (!manutencaoId) return onPendentes([...pendentes, ...validos]);
    for (const f of validos) {
      setEnviando(f.name);
      try {
        await enviarAnexo(manutencaoId, f);
      } catch (e) {
        setErro(`${f.name}: ${e instanceof Error ? e.message : "falha no envio"}`);
      }
    }
    setEnviando(null);
    await mutate();
  };

  const remover = async (a: Anexo) => {
    if (!confirm(`Remover o anexo "${a.nome_arquivo}"? A manutenção não será excluída.`)) return;
    try {
      await apiFetch(`/frota/anexos/${a.id}`, { method: "DELETE" });
      await mutate();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao remover");
    }
  };

  return (
    <div className="space-y-2 sm:col-span-2">
      <Label className="text-[10px] uppercase font-bold text-muted-foreground">Arquivos anexados (PDF ou imagem, até 10 MB)</Label>
      <ul className="space-y-1">
        {(anexos ?? []).map((a) => (
          <li key={a.id} className="flex items-center gap-2 text-sm rounded-md border border-border px-2 py-1">
            <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
            {a.url ? (
              <a href={a.url} target="_blank" rel="noreferrer" className="truncate underline">{a.nome_arquivo}</a>
            ) : (
              <span className="truncate">{a.nome_arquivo}</span>
            )}
            <span className="text-xs text-muted-foreground ml-auto">{kb(a.tamanho_bytes)}</span>
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => remover(a)} aria-label="Remover anexo">
              <Trash2 className="w-4 h-4" />
            </Button>
          </li>
        ))}
        {pendentes.map((f, i) => (
          <li key={`${f.name}-${i}`} className="flex items-center gap-2 text-sm rounded-md border border-dashed border-border px-2 py-1">
            <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="truncate">{f.name}</span>
            <span className="text-xs text-muted-foreground ml-auto">aguardando salvar · {kb(f.size)}</span>
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => onPendentes(pendentes.filter((_, j) => j !== i))} aria-label="Retirar">
              <Trash2 className="w-4 h-4" />
            </Button>
          </li>
        ))}
      </ul>
      <input ref={ref} type="file" multiple accept=".pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => escolher(e.target.files)} />
      <Button type="button" variant="outline" size="sm" disabled={!!enviando} onClick={() => ref.current?.click()} className="gap-2">
        {enviando ? <><Loader2 className="w-4 h-4 animate-spin" /> Enviando {enviando}...</> : <><Paperclip className="w-4 h-4" /> Anexar arquivo</>}
      </Button>
      {erro && <p className="text-xs text-destructive">{erro}</p>}
    </div>
  );
}
