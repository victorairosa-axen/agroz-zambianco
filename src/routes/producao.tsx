// Produção — o ciclo da safra: planejamento, orçamento e preparo, coleta,
// frete e o cronograma que alimenta o Financeiro.
// Abas: visão geral, planejamento, orçamento e preparo, coleta (colheita),
// frete, cronograma financeiro e importações.
// Porte da tela /producao do repositório original (Next.js) para o TanStack Start.
// As abas ficam em @/components/producao/ (estado e derivações em useProducao).

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { C, mono } from "@/components/producao/grade";
import { ProducaoCapal } from "@/components/capal/ProducaoCapal";
import {
  ABAS,
  SELO_PADRAO,
  STATUS_SELO,
  TITULOS,
  cardStyle,
  inputStyle,
  seloStyle,
} from "@/components/producao/comum";
import { useProducao } from "@/components/producao/useProducao";
import { AbaVisaoGeral } from "@/components/producao/AbaVisaoGeral";
import { AbaPlanejamento } from "@/components/producao/AbaPlanejamento";
import { AbaOrcamentoPreparo } from "@/components/producao/AbaOrcamentoPreparo";
import { AbaColeta } from "@/components/producao/AbaColeta";
import { AbaFrete } from "@/components/producao/AbaFrete";
import { AbaCronograma } from "@/components/producao/AbaCronograma";
import { AbaImportacoes } from "@/components/producao/AbaImportacoes";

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
  if (fin.estado === "tela") return fin.tela;
  const {
    aba,
    arquivoRef,
    divergentes,
    filtroImovel,
    imoveis,
    importarPlanilha,
    irPara,
    q,
    safraId,
    safras,
    selo,
    setFiltroImovel,
    setGlebaSel,
    setQ,
  } = fin;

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
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 20,
          flexWrap: "wrap",
          padding: "16px clamp(14px, 3vw, 28px)",
          background: "#fff",
          borderBottom: `1px solid ${C.borda}`,
        }}
      >
        <div>
          <div
            style={{
              fontSize: 9,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "#9A928A",
            }}
          >
            Produção · {(ABAS.find((t) => t[0] === aba) ?? ABAS[0]!)[1]}
          </div>
          <h1 style={{ margin: 0, fontSize: 21, fontWeight: 700, letterSpacing: "-0.01em" }}>
            {TITULOS[aba] ?? TITULOS["geral"]}
          </h1>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={seloStyle(selo.bg, selo.cor)}>{selo.label}</span>
          <button
            onClick={() => irPara("cronograma")}
            style={{
              height: 38,
              padding: "0 15px",
              border: "1px solid #CFC8BE",
              borderRadius: 10,
              background: "#fff",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.09em",
              textTransform: "uppercase",
              color: C.verde,
              cursor: "pointer",
            }}
          >
            Cronograma
          </button>
          <button
            onClick={() => arquivoRef.current?.click()}
            style={{
              height: 38,
              padding: "0 16px",
              border: "none",
              borderRadius: 10,
              background: C.verde,
              color: "#fff",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.09em",
              textTransform: "uppercase",
              cursor: "pointer",
            }}
          >
            Importar planilha
          </button>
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
      </header>

      {/* abas */}
      <div
        style={{
          display: "flex",
          gap: 4,
          padding: "0 clamp(10px, 3vw, 28px)",
          background: "#fff",
          borderBottom: `1px solid ${C.borda}`,
          overflowX: "auto",
        }}
      >
        {ABAS.map(([id, label]) => (
          <button
            key={id}
            onClick={() => irPara(id)}
            style={{
              padding: "11px 12px",
              border: "none",
              background: "transparent",
              cursor: "pointer",
              fontSize: 12.5,
              whiteSpace: "nowrap",
              color: aba === id ? C.verde : C.cinza,
              fontWeight: aba === id ? 700 : 500,
              boxShadow: aba === id ? `inset 0 -2px 0 ${C.verde}` : "none",
            }}
          >
            {label}
          </button>
        ))}
        {divergentes.length > 0 && (
          <span
            style={{
              marginLeft: "auto",
              alignSelf: "center",
              padding: "0 4px",
              fontSize: 11,
              color: C.cinza,
              whiteSpace: "nowrap",
            }}
          >
            Divergem da planilha:{" "}
            <b style={{ color: C.ambarClaro, fontFamily: mono }}>{divergentes.length}</b>
          </span>
        )}
      </div>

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
          style={{
            ...cardStyle,
            padding: "14px 18px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            gap: 14,
            overflow: "visible",
          }}
        >
          <label
            style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 230 }}
          >
            <span
              style={{
                fontSize: 9,
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                color: C.cinza,
                fontWeight: 700,
              }}
            >
              Safra
            </span>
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
          {(aba === "planejamento" || aba === "orcamento") && (
            <label
              style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 200 }}
            >
              <span
                style={{
                  fontSize: 9,
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  color: C.cinza,
                  fontWeight: 700,
                }}
              >
                Imóvel
              </span>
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
            <label
              style={{ display: "flex", flexDirection: "column", gap: 6, flex: 2, minWidth: 240 }}
            >
              <span
                style={{
                  fontSize: 9,
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  color: C.cinza,
                  fontWeight: 700,
                }}
              >
                Buscar
              </span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={
                  aba === "coleta"
                    ? "Placa, motorista, gleba, destino ou romaneio"
                    : "Gleba, talhão, cultura ou cultivar"
                }
                style={inputStyle}
              />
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
