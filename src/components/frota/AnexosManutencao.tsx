import { useRef, useState } from "react";
import useSWR from "swr";
import { ExternalLink, Paperclip, Trash2, FileText } from "lucide-react";
import { motion } from "motion/react";
import { apiFetch, apiUpload } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Esqueleto, EXPO } from "@/visual";
import { ROTULO_CAMPO } from "./estilos";

type Anexo = { id: string; nome_arquivo: string; tamanho_bytes: number | null; url: string | null };

export const ANEXO_TIPOS = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const ANEXO_MAX = 10 * 1024 * 1024;

export function validarAnexo(f: File): string | null {
  if (!ANEXO_TIPOS.includes(f.type))
    return `${f.name}: tipo não permitido (use PDF, JPG, PNG ou WEBP)`;
  if (f.size > ANEXO_MAX) return `${f.name}: maior que 10 MB`;
  return null;
}

export async function enviarAnexo(manutencaoId: string, f: File) {
  const fd = new FormData();
  fd.append("arquivo", f);
  return apiUpload(`/frota/manutencoes/${manutencaoId}/anexos`, fd);
}

const kb = (b: number | null) =>
  b == null ? "" : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`;

interface Props {
  manutencaoId: string | null;
  pendentes: File[];
  onPendentes: (f: File[]) => void;
}

/** Anexos da manutenção: com registro salvo envia direto; em registro novo, guarda os arquivos para enviar após salvar. */
export function AnexosManutencao({ manutencaoId, pendentes, onPendentes }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const { data: anexos, mutate } = useSWR<Anexo[]>(
    manutencaoId ? `/frota/manutencoes/${manutencaoId}/anexos` : null,
    apiFetch,
  );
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
      <Label className={ROTULO_CAMPO}>Arquivos anexados (PDF ou imagem, até 10 MB)</Label>
      <ul className="space-y-1">
        {(anexos ?? []).map((a) => (
          <li
            key={a.id}
            className="flex items-center gap-2 texto-pequeno rounded-lg border border-[var(--sup-borda)] bg-surface px-2.5 py-1.5"
          >
            <FileText className="w-4 h-4 text-accent-ink shrink-0" aria-hidden />
            {a.url ? (
              <a
                href={a.url}
                target="_blank"
                rel="noreferrer"
                className="truncate font-medium text-ink underline decoration-[var(--ink-4)] underline-offset-2 hover:text-accent-ink"
              >
                {a.nome_arquivo}
              </a>
            ) : (
              <span className="truncate text-ink">{a.nome_arquivo}</span>
            )}
            <span className="texto-mini text-ink-3 ml-auto tabular">{kb(a.tamanho_bytes)}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-error"
              onClick={() => remover(a)}
              aria-label="Remover anexo"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </li>
        ))}
        {pendentes.map((f, i) => (
          <li
            key={`${f.name}-${i}`}
            className="flex items-center gap-2 texto-pequeno rounded-lg border border-dashed border-border-strong px-2.5 py-1.5"
          >
            <FileText className="w-4 h-4 text-ink-3 shrink-0" aria-hidden />
            <span className="truncate text-ink-2">{f.name}</span>
            <span className="texto-mini text-ink-3 ml-auto">aguardando salvar · {kb(f.size)}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => onPendentes(pendentes.filter((_, j) => j !== i))}
              aria-label="Retirar"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </li>
        ))}
      </ul>
      <input
        ref={ref}
        type="file"
        multiple
        accept=".pdf,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => escolher(e.target.files)}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!!enviando}
        onClick={() => ref.current?.click()}
        className="gap-2"
      >
        {enviando ? (
          <>
            <span aria-hidden className="btn-giro" /> Enviando {enviando}...
          </>
        ) : (
          <>
            <Paperclip className="w-4 h-4" /> Anexar arquivo
          </>
        )}
      </Button>
      {erro && (
        <p role="alert" className="campo-erro">
          {erro}
        </p>
      )}
    </div>
  );
}

/**
 * Anexos na própria linha da manutenção (onda 7 do redesign): lista só para abrir os arquivos.
 * Usa a mesma leitura da API do formulário e o link que ela devolve (URL assinada), sem mudar caminho.
 * Para anexar ou remover, continua o formulário de edição.
 */
export function AnexosDaLinha({
  manutencaoId,
  linkExterno: link,
}: {
  manutencaoId: string;
  linkExterno: string | null;
}) {
  // O link externo é texto digitado: só vira link se for http(s) (evita "javascript:" e afins).
  const linkExterno = link && /^https?:\/\//i.test(link.trim()) ? link.trim() : null;
  const {
    data: anexos,
    isLoading,
    error,
  } = useSWR<Anexo[]>(`/frota/manutencoes/${manutencaoId}/anexos`, apiFetch);
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto", transition: EXPO }}
      className="overflow-hidden"
    >
      <div className="flex flex-wrap items-center gap-2 py-1">
        <span className={ROTULO_CAMPO}>Anexos</span>
        {isLoading ? (
          <Esqueleto altura={26} largura={160} raio={999} />
        ) : error ? (
          <span className="campo-erro">Não foi possível carregar os anexos.</span>
        ) : (anexos ?? []).length === 0 && !linkExterno ? (
          <span className="texto-mini text-ink-3">Nenhum arquivo anexado.</span>
        ) : (
          <>
            {(anexos ?? []).map((a) =>
              a.url ? (
                <a
                  key={a.id}
                  href={a.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex max-w-[260px] items-center gap-1.5 rounded-full border border-[var(--sup-borda)] bg-surface px-2.5 py-1 texto-mini font-medium text-ink transition-colors hover:border-accent hover:text-accent-ink"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0 text-accent-ink" aria-hidden />
                  <span className="truncate">{a.nome_arquivo}</span>
                  <span className="text-ink-3 tabular">{kb(a.tamanho_bytes)}</span>
                </a>
              ) : (
                <span
                  key={a.id}
                  className="inline-flex max-w-[260px] items-center gap-1.5 rounded-full border border-[var(--sup-borda)] bg-surface px-2.5 py-1 texto-mini text-ink-2"
                  title="Arquivo sem link disponível agora"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0 text-ink-3" aria-hidden />
                  <span className="truncate">{a.nome_arquivo}</span>
                  <span className="text-ink-3 tabular">{kb(a.tamanho_bytes)}</span>
                </span>
              ),
            )}
            {linkExterno ? (
              <a
                href={linkExterno}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--sup-borda)] bg-surface px-2.5 py-1 texto-mini font-medium text-ink transition-colors hover:border-accent hover:text-accent-ink"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden /> Link externo
              </a>
            ) : null}
          </>
        )}
      </div>
    </motion.div>
  );
}
