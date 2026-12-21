import type { ReactNode } from "react";
import useSWR from "swr";
import { AlertTriangle, Info } from "lucide-react";
import { paraNumero } from "@/components/producao/formato";
import { apiFetch } from "@/lib/api";
import type { PainelCompras } from "@/lib/estoque/compras";
import { SEM_PRODUTOR, TODOS_PRODUTORES } from "@/lib/producao/produtores";
import { formatDataBR } from "@/lib/utils";

/** Peças comuns às abas Estoque agrícola, Compras da loja e Notas manuais. */

export const ROTULO =
  "texto-micro max-sm:texto-mini font-semibold uppercase tracking-[.06em] text-ink-3";
export const SEL =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
export const TH = "py-2.5 px-4 font-semibold whitespace-nowrap";
export const THEAD =
  "sticky top-0 z-[1] bg-surface-sunk texto-micro uppercase tracking-[.06em] text-ink-3";
export const LINHA = "tab-linha border-t border-[var(--sup-linha)]";
/** Tempo para o "Salvo" aparecer no botão antes de o diálogo fechar. */
export const MS_FECHAR = 650;
export const POR_PAGINA = 25;

export interface FiltroPainel {
  produtor: string;
  safra: string;
}

export function usePainelCompras(filtro: FiltroPainel) {
  const p = new URLSearchParams();
  if (filtro.produtor !== TODOS_PRODUTORES) p.set("produtor", filtro.produtor);
  if (filtro.safra) p.set("safra", filtro.safra);
  const q = p.toString();
  return useSWR<PainelCompras>(`/estoque/compras${q ? `?${q}` : ""}`, apiFetch, {
    // trocar o filtro mantém a tela no lugar até a resposta chegar
    keepPreviousData: true,
  });
}

export type Painel = ReturnType<typeof usePainelCompras>;

export interface AbaComprasProps {
  painel: Painel;
  filtro: FiltroPainel;
  aoFiltrar: (f: FiltroPainel) => void;
}

const qtd = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
export const fmtQtd = (v: number, unidade: string) => `${qtd.format(v)} ${unidade}`;
/** Fator pode ter mais casas (0,152 kg por mil sementes). */
export const fmtFator = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 6 });

/** Número digitado em português. "0.152" é zero vírgula, não cento e cinquenta e dois. */
export const lerNumero = (t: string): number | null =>
  /^\s*0\.\d+\s*$/.test(t) ? Number(t) : paraNumero(t);

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const nomeDoMes = (mes: string) => {
  const [ano, m] = mes.split("-");
  const nome = MESES[Number(m) - 1];
  return nome ? `${nome}/${ano}` : "sem data";
};

/** Matrícula que ninguém ligou a um produtor aparece assim, nunca some. */
export function nomeDoDono(
  painel: PainelCompras,
  produtorId: string | null,
  matricula: string | null,
): string {
  const p = painel.produtores.find((x) => x.id === produtorId);
  if (p) return p.nome;
  return matricula ? `Sem produtor ligado (matrícula ${matricula})` : "Sem produtor ligado";
}

export function FiltroProdutor({
  painel,
  filtro,
  aoFiltrar,
  comSafra,
}: {
  painel: PainelCompras | undefined;
  filtro: FiltroPainel;
  aoFiltrar: (f: FiltroPainel) => void;
  comSafra?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:flex sm:flex-wrap sm:items-end">
      <label className="block space-y-1 sm:w-64">
        <span className={ROTULO}>Produtor</span>
        <select
          className={SEL}
          value={filtro.produtor}
          onChange={(e) => aoFiltrar({ ...filtro, produtor: e.target.value })}
        >
          <option value={TODOS_PRODUTORES}>Todos os produtores</option>
          {painel?.produtores.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
          <option value={SEM_PRODUTOR}>Sem produtor ligado</option>
        </select>
      </label>
      {comSafra ? (
        <label className="block space-y-1 sm:w-64">
          <span className={ROTULO}>Safra do uso</span>
          <select
            className={SEL}
            value={filtro.safra}
            onChange={(e) => aoFiltrar({ ...filtro, safra: e.target.value })}
          >
            <option value="">Todas as safras</option>
            {painel?.safras.map((s) => (
              <option key={s.id} value={s.id}>
                {s.codigo}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );
}

export function Aviso({
  titulo,
  children,
  tom = "warn",
}: {
  titulo: ReactNode;
  children?: ReactNode;
  tom?: "warn" | "info";
}) {
  const Icone = tom === "warn" ? AlertTriangle : Info;
  return (
    <div
      className={
        tom === "warn"
          ? "flex items-start gap-3 rounded-2xl border border-[color-mix(in_oklab,var(--warn)_35%,transparent)] bg-warn-soft px-4 py-3"
          : "flex items-start gap-3 rounded-2xl border border-[var(--sup-linha)] bg-surface-sunk px-4 py-3"
      }
    >
      <Icone
        className={`mt-0.5 h-4 w-4 shrink-0 ${tom === "warn" ? "text-warn" : "text-ink-3"}`}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="texto-pequeno font-bold text-ink">{titulo}</p>
        {children ? <div className="texto-mini text-ink-2">{children}</div> : null}
      </div>
    </div>
  );
}

/** Avisos que valem nas três abas: banco sem as tabelas, natureza desconhecida
 *  e matrícula desativada. */
export function AvisosGerais({ painel }: { painel: PainelCompras }) {
  const desconhecidas = painel.avisos.natureza_desconhecida;
  const fora = painel.avisos.matriculas_fora;
  return (
    <>
      {painel.migracao_pendente ? (
        <Aviso titulo="Falta uma atualização do banco">
          O estoque abaixo já usa as compras da CAPAL. Lançar nota à mão e ligar produto só
          funcionam depois da atualização.
        </Aviso>
      ) : null}
      {fora.length ? (
        <Aviso tom="info" titulo="Compras fora das contas: matrícula desativada">
          {fora
            .map((f) => `Matrícula ${f.matricula}: ${f.itens} ${f.itens === 1 ? "item" : "itens"}`)
            .join("; ")}
          . Ela não está ativa em Ajustes › Contas CAPAL e não tem produtor ligado. Nada foi
          apagado: reativar a conta traz as compras de volta.
        </Aviso>
      ) : null}
      {desconhecidas.length ? (
        <Aviso
          titulo={`${desconhecidas.length} ${desconhecidas.length === 1 ? "item ficou" : "itens ficaram"} fora das contas: tipo de nota ainda não conhecido`}
        >
          <ul className="mt-1 space-y-0.5">
            {desconhecidas.slice(0, 5).map((d, i) => (
              <li key={i}>
                Natureza {d.natureza}, nota {d.numero ?? "sem número"} de {formatDataBR(d.data)}:{" "}
                {d.descricao}
              </li>
            ))}
            {desconhecidas.length > 5 ? <li>e mais {desconhecidas.length - 5}</li> : null}
          </ul>
        </Aviso>
      ) : null}
    </>
  );
}

export function ErroPainel({ mensagem, aoRepetir }: { mensagem: string; aoRepetir: () => void }) {
  return (
    <div role="alert" className="sup sup--estatico vazio">
      <span className="vazio__icone" aria-hidden>
        <AlertTriangle className="h-5 w-5" />
      </span>
      <p className="texto-corpo font-medium text-ink-2">Não foi possível carregar: {mensagem}</p>
      <button
        type="button"
        onClick={aoRepetir}
        className="texto-pequeno font-semibold text-accent-ink underline underline-offset-2"
      >
        Tentar de novo
      </button>
    </div>
  );
}
