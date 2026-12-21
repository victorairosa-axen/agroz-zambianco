import { useState } from "react";
import { Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import type { ItemALigar, PainelCompras } from "@/lib/estoque/compras";
import { unidadeOrigem } from "@/lib/estoque/regras";
import { formatCurrency } from "@/lib/utils";
import { BarraSelecao, BotaoSalvar, Selo, Superficie } from "@/visual";
import { fmtFator, fmtQtd } from "./comum";
import { ModalLigacao, type AlvoLigacao } from "./ModalLigacao";

type Lista = "a_ligar" | "sem_nota" | "ligados";
const POR_VEZ = 10;

/** Fila "a ligar": diz qual produto da aplicação é cada item da nota. */
export function FilaLigacoes({
  painel,
  aoMudar,
}: {
  painel: PainelCompras;
  aoMudar: () => Promise<unknown>;
}) {
  const [lista, setLista] = useState<Lista>("a_ligar");
  const [limite, setLimite] = useState(POR_VEZ);
  const [alvo, setAlvo] = useState<AlvoLigacao | null>(null);
  const travado = painel.migracao_pendente;

  const ligarItem = (i: ItemALigar): AlvoLigacao => ({
    fonte: "capal",
    chave: i.codigo,
    descricao: i.descricao,
    unidade: i.unidade,
    unidade_base: i.unidade_base,
    fator_base: i.fator_base,
    candidatos: i.candidatos,
  });
  const desfazer = async (id: string) => {
    try {
      await apiFetch(`/estoque/ligacoes/${id}`, { method: "DELETE" });
      await aoMudar();
      toast.success("Ligação desfeita");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível desfazer");
    }
  };

  const total = {
    a_ligar: painel.a_ligar.length,
    sem_nota: painel.usados_sem_nota.length,
    ligados: painel.ligados.length + painel.nomes_ligados.length,
  };

  return (
    <Superficie
      titulo="Ligar produtos"
      subtitulo="A nota e a aplicação nem sempre usam o mesmo nome. Aqui você diz quem é quem, para todos os produtores."
      icone={<Link2 className="h-4 w-4" />}
      estatico
    >
      <div className="-mx-1 mb-1 overflow-x-auto px-1">
        <BarraSelecao<Lista>
          tamanho="sm"
          rotulo="Lista de ligações"
          ativa={lista}
          aoTrocar={(v) => {
            setLista(v);
            setLimite(POR_VEZ);
          }}
          opcoes={[
            { id: "a_ligar", rotulo: `Comprados a ligar · ${total.a_ligar}` },
            { id: "sem_nota", rotulo: `Usados sem nota · ${total.sem_nota}` },
            { id: "ligados", rotulo: `Já ligados · ${total.ligados}` },
          ]}
        />
      </div>

      {total[lista] === 0 ? (
        <p className="py-6 text-center texto-pequeno text-ink-3">Nada nesta lista.</p>
      ) : null}

      <ul>
        {lista === "a_ligar"
          ? painel.a_ligar.slice(0, limite).map((i) => (
              <Item
                key={`${i.codigo}|${i.unidade}`}
                nome={i.descricao}
                apoio={`${fmtQtd(i.quantidade, i.unidade)} · ${formatCurrency(i.valor)}`}
                dica={
                  i.candidatos.length
                    ? `Pode ser: ${i.candidatos.map((c) => c.produto).join(", ")}`
                    : "Nenhum nome parecido nas aplicações"
                }
              >
                <Button
                  variant="outline"
                  size="sm"
                  disabled={travado}
                  onClick={() => setAlvo(ligarItem(i))}
                >
                  Ligar
                </Button>
              </Item>
            ))
          : null}

        {lista === "sem_nota"
          ? painel.usados_sem_nota.slice(0, limite).map((u) => (
              <Item
                key={`${u.nome}|${u.unidade}`}
                nome={u.nome}
                apoio={`${fmtQtd(u.quantidade, u.unidade)} nas aplicações`}
                dica={
                  u.candidatos.length
                    ? `Pode ser: ${u.candidatos.map((c) => c.produto).join(", ")}`
                    : "Nenhuma compra parecida: pode ter sido comprado fora da CAPAL"
                }
              >
                <Button
                  variant="outline"
                  size="sm"
                  disabled={travado}
                  onClick={() =>
                    setAlvo({
                      fonte: "nome",
                      chave: u.nome,
                      descricao: u.nome,
                      unidade: u.unidade,
                      unidade_base: u.unidade,
                      fator_base: 1,
                      candidatos: u.candidatos,
                    })
                  }
                >
                  É outro nome
                </Button>
              </Item>
            ))
          : null}

        {lista === "ligados"
          ? [
              ...painel.ligados.map((i) => (
                <Item
                  key={`${i.codigo}|${i.unidade}`}
                  nome={`${i.descricao} → ${i.produto ?? ""}`}
                  apoio={`${fmtQtd(i.quantidade, i.unidade)} · ${formatCurrency(i.valor)}${conversao(i.unidade, i.fator, i.unidade_estoque)}`}
                  selo={
                    i.estado === "sugerida" ? (
                      <Selo tom="info">Sugerida</Selo>
                    ) : (
                      <Selo tom="ok">Confirmada</Selo>
                    )
                  }
                >
                  {i.estado === "sugerida" ? (
                    <BotaoSalvar
                      tamanho="sm"
                      variante="secondary"
                      disabled={travado}
                      aoSalvar={async () => {
                        try {
                          await apiFetch("/estoque/ligacoes", {
                            method: "POST",
                            body: JSON.stringify({
                              fonte: "capal",
                              chave: i.codigo,
                              descricao: i.descricao,
                              unidade_origem: i.unidade,
                              produto: i.produto,
                              unidade_base: i.unidade_estoque,
                              fator: i.fator,
                            }),
                          });
                        } catch (e) {
                          toast.error(
                            e instanceof Error ? e.message : "Não foi possível confirmar",
                          );
                          throw e;
                        }
                        await aoMudar();
                      }}
                    >
                      Confirmar
                    </BotaoSalvar>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={travado}
                    onClick={() => setAlvo(ligarItem(i))}
                  >
                    Trocar
                  </Button>
                  {i.ligacao_id ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={travado}
                      onClick={() => void desfazer(i.ligacao_id!)}
                    >
                      Desfazer
                    </Button>
                  ) : null}
                </Item>
              )),
              ...painel.nomes_ligados.map((l) => (
                <Item
                  key={l.id}
                  nome={`${l.chave} → ${l.produto}`}
                  apoio={`nome escrito em ${l.unidade_origem}${conversao(l.unidade_origem, l.fator, l.unidade_base)}`}
                  selo={<Selo tom="ok">Confirmada</Selo>}
                >
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={travado}
                    onClick={() => void desfazer(l.id)}
                  >
                    Desfazer
                  </Button>
                </Item>
              )),
            ].slice(0, limite)
          : null}
      </ul>

      {total[lista] > limite ? (
        <div className="border-t border-[var(--sup-linha)] pt-3 text-center">
          <Button variant="outline" size="sm" onClick={() => setLimite((n) => n + 25)}>
            Ver mais ({total[lista] - limite})
          </Button>
        </div>
      ) : null}

      {alvo ? (
        <ModalLigacao
          key={`${alvo.fonte}|${alvo.chave}|${alvo.unidade}`}
          alvo={alvo}
          produtos={painel.produtos}
          aoFechar={() => setAlvo(null)}
          aoLigar={aoMudar}
        />
      ) : null}
    </Superficie>
  );
}

/** " · 1 TN vale 1.000 KG", só quando há o que converter. */
const conversao = (de: string, fator: number, para: string) =>
  fator === 1 && unidadeOrigem(de) === para ? "" : ` · 1 ${de} vale ${fmtFator(fator)} ${para}`;

function Item({
  nome,
  apoio,
  dica,
  selo,
  children,
}: {
  nome: string;
  apoio: string;
  dica?: string;
  selo?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--sup-linha)] py-2.5 first:border-t-0">
      <span className="min-w-0 flex-1 basis-56">
        <span className="flex flex-wrap items-center gap-2 texto-pequeno font-medium text-ink">
          {nome} {selo}
        </span>
        <span className="block texto-mini text-ink-3">{apoio}</span>
        {dica ? <span className="block texto-mini text-ink-2">{dica}</span> : null}
      </span>
      <span className="flex shrink-0 flex-wrap items-center gap-1.5">{children}</span>
    </li>
  );
}
