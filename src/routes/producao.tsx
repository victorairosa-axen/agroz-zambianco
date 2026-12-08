// Produção — o ciclo da safra: planejamento, orçamento e preparo, coleta,
// frete e o cronograma que alimenta o Financeiro.
// Abas: visão geral, planejamento, orçamento e preparo, coleta (colheita),
// frete, cronograma financeiro e importações.
// Porte da tela /producao do repositório original (Next.js) para o TanStack Start.
// As abas ficam em @/components/producao/ (estado e derivações em useProducao).

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { CalendarRange, Search, Upload } from "lucide-react";
import { C } from "@/components/producao/grade";
import { BotaoAcao, EXPO, MOLA, SAIDA, Selo } from "@/visual";
import { ProducaoCapal } from "@/components/capal/ProducaoCapal";
import {
  ABAS,
  SELO_PADRAO,
  STATUS_SELO,
  TITULOS,
  inputStyle,
  rotuloCampo,
} from "@/components/producao/comum";
import { useProducao } from "@/components/producao/useProducao";
import { AbaVisaoGeral } from "@/components/producao/AbaVisaoGeral";
import { AbaPlanejamento } from "@/components/producao/AbaPlanejamento";
import { AbaOrcamentoPreparo } from "@/components/producao/AbaOrcamentoPreparo";
import { AbaColeta } from "@/components/producao/AbaColeta";
import { AbaFrete } from "@/components/producao/AbaFrete";
import { AbaCronograma } from "@/components/producao/AbaCronograma";
import { AbaImportacoes } from "@/components/producao/AbaImportacoes";
import { SEM_PRODUTOR, TODOS_PRODUTORES } from "@/lib/producao/produtores";

export const Route = createFileRoute("/producao")({
  validateSearch: (search: Record<string, unknown>): { aba: string; safra?: string } => ({
    aba: typeof search["aba"] === "string" ? search["aba"] : "geral",
    ...(typeof search["safra"] === "string" ? { safra: search["safra"] } : {}),
  }),
  component: Producao,
});

function Producao() {
  const navigate = useNavigate();
  const fin = useProducao(navigate, Route.useSearch());
  // no celular a barra de abas rola de lado: traz a aba ativa para a vista (só visual)
  const abasRef = useRef<HTMLElement>(null);
  const abaAtiva = fin.estado === "ok" ? fin.aba : "";
  useEffect(() => {
    const barra = abasRef.current;
    const botao = barra?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!barra || !botao || barra.scrollWidth <= barra.clientWidth) return;
    barra.scrollLeft = botao.offsetLeft - (barra.clientWidth - botao.offsetWidth) / 2;
  }, [abaAtiva]);
  if (fin.estado === "tela") return fin.tela;
  const {
    aba,
    arquivoRef,
    divergentes,
    filtroImovel,
    filtroProdutor,
    imoveis,
    importarPlanilha,
    irPara,
    produtores,
    q,
    safraId,
    safras,
    selo,
    setFiltroImovel,
    setFiltroProdutor,
    setGlebaSel,
    setQ,
  } = fin;

  const tituloAba = (ABAS.find((t) => t[0] === aba) ?? ABAS[0]!)[1];

  return (
    <div
      className="tela-cheia"
      style={{
        padding: "0 0 48px",
        background: C.fundo,
        minHeight: "100%",
        color: C.tinta,
      }}
    >
      {/* cabeçalho */}
      <header
        className="border-b border-[var(--sup-linha)] bg-[rgba(255,255,255,.72)] backdrop-blur-md"
        style={{ padding: "16px clamp(14px, 3vw, 28px) 0" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
          <div className="min-w-0">
            <p className="texto-micro font-semibold uppercase tracking-[0.12em] text-ink-3">
              Produção · {tituloAba}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
              <AnimatePresence mode="wait" initial={false}>
                <motion.h1
                  key={aba}
                  className="m-0 font-display text-[22px] font-bold leading-tight tracking-[-0.01em] text-ink"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0, transition: EXPO }}
                  exit={{ opacity: 0, transition: SAIDA }}
                >
                  {TITULOS[aba] ?? TITULOS["geral"]}
                </motion.h1>
              </AnimatePresence>
              <Selo tom={selo.tom}>{selo.label}</Selo>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <BotaoAcao variante="secondary" onClick={() => irPara("cronograma")}>
              <CalendarRange className="size-4" aria-hidden />
              Cronograma
            </BotaoAcao>
            <BotaoAcao variante="primary" onClick={() => arquivoRef.current?.click()}>
              <Upload className="size-4" aria-hidden />
              Importar planilha
            </BotaoAcao>
            <input
              ref={arquivoRef}
              type="file"
              accept=".xlsx,.csv"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importarPlanilha(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        {/* abas (no celular os botões ficam só na barra de baixo; o selo fica) */}
        <LayoutGroup id="producao-abas">
          <nav
            ref={abasRef}
            className="rolagem-x flex items-center gap-0.5"
            style={{ margin: "12px -6px 0" }}
            aria-label="Abas da Produção"
          >
            {ABAS.map(([id, label]) => {
              const ativa = aba === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => irPara(id)}
                  aria-current={ativa ? "page" : undefined}
                  className={`relative cursor-pointer whitespace-nowrap rounded-t-lg px-3 pb-3 pt-2 text-[13px] transition-colors max-lg:hidden ${
                    ativa
                      ? "font-semibold text-ink"
                      : "font-medium text-ink-3 hover:bg-[rgba(28,25,23,.04)] hover:text-ink"
                  }`}
                >
                  {label}
                  {ativa && (
                    <motion.span
                      layoutId="producao-aba-cursor"
                      className="absolute inset-x-2 -bottom-px h-[2.5px] rounded-full bg-accent"
                      transition={MOLA}
                      aria-hidden
                    />
                  )}
                </button>
              );
            })}
            {divergentes.length > 0 && (
              <span className="ml-auto shrink-0 self-center pb-1.5 pl-3 pr-1.5 max-lg:ml-0 max-lg:pb-3 max-lg:pl-1.5">
                <Selo tom="warn" title="Glebas com custo diferente do RESUMO da planilha de origem">
                  Divergem da planilha: <b className="font-display">{divergentes.length}</b>
                </Selo>
              </span>
            )}
          </nav>
        </LayoutGroup>
      </header>

      <div
        style={{
          padding: "18px clamp(14px, 3vw, 28px) 0",
          display: "flex",
          flexDirection: "column",
          gap: 20,
        }}
      >
        {/* seletor de safra */}
        <div
          className="sup gap-3.5 px-[18px] py-3.5"
          style={{
            ["--i" as string]: 0,
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "flex-end",
          }}
        >
          <label className="flex min-w-[230px] flex-1 flex-col gap-1.5">
            <span className={rotuloCampo}>Safra</span>
            <select
              value={safraId}
              onChange={(e) => {
                setGlebaSel(null);
                irPara(aba, e.target.value);
              }}
              style={{ ...inputStyle, cursor: "pointer" }}
            >
              {safras.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.codigo} — {(STATUS_SELO[s.status] ?? SELO_PADRAO).label}
                </option>
              ))}
            </select>
          </label>
          {/* produtor: recorta glebas, custos, colheita e cronograma; vale em todas as safras */}
          {produtores.length > 0 && aba !== "capal" && aba !== "import" && (
            <label className="flex min-w-[200px] flex-1 flex-col gap-1.5">
              <span className={rotuloCampo}>Produtor</span>
              <select
                value={filtroProdutor}
                onChange={(e) => {
                  setGlebaSel(null);
                  setFiltroProdutor(e.target.value);
                }}
                style={{ ...inputStyle, cursor: "pointer" }}
              >
                <option value={TODOS_PRODUTORES}>Todos os produtores</option>
                {produtores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
                <option value={SEM_PRODUTOR}>Sem produtor</option>
              </select>
            </label>
          )}
          {(aba === "planejamento" || aba === "orcamento") && (
            <label className="flex min-w-[200px] flex-1 flex-col gap-1.5">
              <span className={rotuloCampo}>Imóvel</span>
              <select
                value={filtroImovel}
                onChange={(e) => setFiltroImovel(e.target.value)}
                style={{ ...inputStyle, cursor: "pointer" }}
              >
                <option value="TODOS">Todos os imóveis</option>
                {imoveis.map((i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(aba === "planejamento" || aba === "coleta") && (
            <label className="flex min-w-[240px] flex-[2] flex-col gap-1.5">
              <span className={rotuloCampo}>Buscar</span>
              <span className="relative block">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-4"
                  aria-hidden
                />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={
                    aba === "coleta"
                      ? "Placa, motorista, gleba, destino ou romaneio"
                      : "Gleba, talhão, produtor, cultura ou cultivar"
                  }
                  style={{ ...inputStyle, width: "100%", paddingLeft: 34 }}
                />
              </span>
            </label>
          )}
        </div>

        {/* ============ VISÃO GERAL ============ */}
        {aba === "geral" && <AbaVisaoGeral fin={fin} />}

        {/* ============ PLANEJAMENTO ============ */}
        {aba === "planejamento" && <AbaPlanejamento fin={fin} />}

        {/* ============ ORÇAMENTO E PREPARO ============ */}
        {aba === "orcamento" && <AbaOrcamentoPreparo fin={fin} />}

        {/* ============ COLETA ============ */}
        {aba === "coleta" && <AbaColeta fin={fin} />}

        {/* ============ FRETE ============ */}
        {aba === "frete" && <AbaFrete fin={fin} />}

        {/* ============ GRÃOS CAPAL ============ */}
        {aba === "capal" && <ProducaoCapal safraId={safraId} />}

        {/* ============ CRONOGRAMA FINANCEIRO ============ */}
        {aba === "cronograma" && <AbaCronograma fin={fin} />}

        {/* ============ IMPORTAÇÕES ============ */}
        {aba === "import" && <AbaImportacoes fin={fin} />}
      </div>
    </div>
  );
}
