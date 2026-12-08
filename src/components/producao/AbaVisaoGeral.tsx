import { motion } from "motion/react";
import { AlertTriangle, Calculator, LandPlot, Wallet, Wheat } from "lucide-react";
import { mono } from "@/components/producao/grade";
import {
  BotaoAcao,
  Donut,
  KpiCartao,
  MOLA_SUAVE,
  RankingBarras,
  Selo,
  Superficie,
  escalonar,
} from "@/visual";
import { compact, fmt, num, paleta } from "./comum";
import type { Producao } from "./useProducao";

export function AbaVisaoGeral({ fin }: { fin: Producao }) {
  const {
    D,
    areaTotal,
    custoPorHaColhido,
    custoTotal,
    divergentes,
    irPara,
    kgColhidos,
    kpis,
    maxPassada,
    porEspecie,
  } = fin;

  // os textos de apoio continuam vindo do mesmo cálculo; os números rolam no cartão
  const apoio = (i: number) => kpis[i]?.sub;
  const icones = [LandPlot, Wallet, Calculator, Wheat];
  const valores: { valor: number | string; formato?: (v: number) => string }[] = [
    { valor: areaTotal, formato: (v) => `${fmt(v)} ha` },
    { valor: custoTotal, formato: (v) => `R$ ${fmt(v)}` },
    { valor: num(D.safra.custo_ha), formato: (v) => `R$ ${fmt(v)}` },
    kgColhidos > 0 ? { valor: kgColhidos, formato: (v) => `${compact(v)} kg` } : { valor: "—" },
  ];
  const areaCulturas = porEspecie.reduce((a, e) => a + e.area_ha, 0);

  return (
    <>
      {/* celular: 2 por linha; computador: como antes (auto-fit de 220px) */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
        {kpis.map((k, i) => (
          <KpiCartao
            key={k.label}
            rotulo={k.label}
            valor={valores[i]?.valor ?? k.valor}
            formato={valores[i]?.formato}
            icone={icones[i]}
            apoio={apoio(i)}
            indice={i}
          />
        ))}
      </div>

      {divergentes.length > 0 && (
        <div
          role="note"
          className="sup gap-3 px-[18px] py-3.5"
          style={{
            ["--i" as string]: 4,
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            background: "color-mix(in oklab, var(--warn-soft) 70%, #fff)",
            borderColor: "rgba(168,100,28,.22)",
          }}
        >
          <span className="inline-grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--warn-soft)] text-warn">
            <AlertTriangle className="size-4" aria-hidden />
          </span>
          <div className="min-w-[220px] flex-1 text-[12.5px] leading-relaxed text-ink-2">
            <Selo tom="warn">Conferir</Selo>{" "}
            <b className="text-ink">{divergentes.length} gleba(s)</b> têm custo diferente do
            consolidado da planilha de origem. O sistema soma as aplicações lançadas; o RESUMO da
            planilha pode estar com fórmula desatualizada. Confira em <b>Planejamento</b>, coluna{" "}
            <i>Planilha</i>.
          </div>
          <BotaoAcao variante="secondary" tamanho="sm" onClick={() => irPara("planejamento")}>
            Ver no Planejamento
          </BotaoAcao>
        </div>
      )}

      <div
        className="grid-resp-2"
        style={{ "--colunas": "minmax(0,1.55fr) minmax(0,1fr)" } as React.CSSProperties}
      >
        <Superficie
          titulo="Custo por imóvel"
          subtitulo={`${D.safra.codigo} · R$ ${fmt(custoTotal)} em ${fmt(areaTotal)} ha`}
          indice={5}
        >
          {D.por_imovel.length === 0 ? (
            <p className="texto-pequeno text-ink-3">Sem glebas cadastradas.</p>
          ) : (
            <RankingBarras
              rotulo="Custo por imóvel"
              itens={D.por_imovel.map((im) => ({
                id: im.imovel,
                rotulo: im.imovel,
                valor: im.custo_total,
                apoio: `${im.glebas} glebas · ${fmt(im.area_ha)} ha · R$ ${fmt(im.custo_total)}`,
              }))}
              formatar={(v) => `R$ ${compact(v)}`}
            />
          )}
        </Superficie>

        <Superficie
          titulo="Área por cultura"
          subtitulo="Distribuição do plantio da safra"
          indice={6}
        >
          <div className="flex flex-wrap items-center gap-5">
            <Donut
              rotulo={`Área por cultura: ${porEspecie
                .map((e) => `${e.especie} ${fmt(e.area_ha)} ha`)
                .join(", ")}`}
              segmentos={porEspecie.map((e, i) => ({
                rotulo: e.especie,
                valor: e.area_ha,
                cor: paleta[i % paleta.length]!,
              }))}
              tamanho={128}
              espessura={15}
              centro={
                <span className="text-center leading-tight">
                  <span className="block font-display text-[17px] font-bold text-ink">
                    {fmt(areaCulturas, 0)}
                  </span>
                  <span className="texto-micro font-semibold text-ink-3">ha</span>
                </span>
              }
            />
            <ul className="min-w-[170px] flex-1 space-y-2">
              {porEspecie.map((e, i) => (
                <li key={e.especie} className="flex items-baseline gap-2 text-[12.5px]">
                  <span
                    className="legenda__marca translate-y-[-1px]"
                    style={{ background: paleta[i % paleta.length] }}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold text-ink">{e.especie}</span>
                    <span className="block texto-micro text-ink-3">
                      {e.glebas} glebas · R$ {compact(e.custo)}
                    </span>
                  </span>
                  <span className="font-display font-semibold tabular text-ink">
                    {fmt(e.area_ha)} ha
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Superficie>
      </div>

      <div
        className="grid-resp-2"
        style={{ "--colunas": "minmax(0,1fr) minmax(0,1fr)" } as React.CSSProperties}
      >
        <Superficie
          titulo="Custo por tipo de insumo"
          subtitulo="Onde o dinheiro da safra foi aplicado"
          indice={7}
        >
          {D.por_insumo.length === 0 ? (
            <p className="texto-pequeno text-ink-3">Nenhum insumo lançado ainda.</p>
          ) : (
            <RankingBarras
              rotulo="Custo por tipo de insumo"
              itens={D.por_insumo.slice(0, 9).map((it) => ({
                id: it.ingrediente_ativo,
                rotulo: it.ingrediente_ativo,
                valor: it.valor,
                apoio: `${it.produtos.length} produtos · ${it.produtos.join(", ")}`,
              }))}
              formatar={(v) => `R$ ${compact(v)}`}
            />
          )}
        </Superficie>

        <Superficie
          titulo="Custo por passada"
          subtitulo="Plantio (sem número) e cada aplicação no talhão"
          indice={8}
          rodape={
            kgColhidos > 0 ? (
              <span className="text-[12.5px] text-ink-2">
                Custo por saca colhida:{" "}
                <b className="font-display text-ink" style={{ fontFamily: mono }}>
                  R$ {fmt(custoPorHaColhido)}
                </b>
              </span>
            ) : undefined
          }
        >
          <div
            role="img"
            aria-label={`Custo por passada: ${D.por_passada
              .map(
                (p) =>
                  `${p.aplicacao === 0 ? "plantio" : `aplicação ${p.aplicacao}`} R$ ${compact(p.valor)}`,
              )
              .join(", ")}`}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${Math.max(1, D.por_passada.length)}, minmax(0,1fr))`,
                gap: 8,
                alignItems: "end",
                height: 170,
              }}
            >
              {D.por_passada.map((p, i) => (
                <div
                  key={p.aplicacao}
                  className="group relative flex h-full flex-col justify-end"
                  title={`${p.aplicacao === 0 ? "Plantio" : `Aplicação ${p.aplicacao}`} · R$ ${compact(p.valor)} · ${p.itens} itens`}
                >
                  <span className="mb-1 text-center font-display text-[10.5px] font-semibold text-ink-3 opacity-0 transition-opacity group-hover:opacity-100">
                    {compact(p.valor)}
                  </span>
                  <motion.div
                    style={{
                      height: `${Math.max(2, (p.valor / maxPassada) * 100)}%`,
                      background: p.aplicacao === 0 ? "var(--heat-2)" : "var(--accent)",
                      borderRadius: "6px 6px 2px 2px",
                      transformOrigin: "bottom",
                    }}
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ ...MOLA_SUAVE, delay: escalonar(i, 0.05, 0.1) }}
                  />
                </div>
              ))}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${Math.max(1, D.por_passada.length)}, minmax(0,1fr))`,
                gap: 8,
                marginTop: 8,
                paddingTop: 8,
              }}
              className="border-t border-[var(--sup-linha)]"
            >
              {D.por_passada.map((p) => (
                <div
                  key={p.aplicacao}
                  className="text-center texto-micro font-semibold tracking-[0.06em] text-ink-3"
                >
                  {p.aplicacao === 0 ? "PL" : p.aplicacao}
                </div>
              ))}
            </div>
          </div>
        </Superficie>
      </div>
    </>
  );
}
