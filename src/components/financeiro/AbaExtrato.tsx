import { C, cardStyle, dataBr, fmt, mono, th } from "./comum";
import type { Financeiro } from "./useFinanceiro";

export function AbaExtrato({ fin }: { fin: Financeiro }) {
  const {
    D,
    classificar,
    doMes,
    filtrados,
    filtroCat,
    filtroTipo,
    inputStyle,
    limit,
    q,
    setFiltroCat,
    setFiltroTipo,
    setLimit,
    setQ,
    somaEnt,
    somaSai,
  } = fin;
  return (
    <div style={cardStyle}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "14px 18px",
          borderBottom: `1px solid ${C.bordaSuave}`,
          flexWrap: "wrap",
        }}
      >
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setLimit(50);
          }}
          placeholder="Buscar fornecedor, histórico ou observação"
          style={{ ...inputStyle, flex: 1, minWidth: 240, height: 36, fontSize: 13 }}
        />
        <select
          value={filtroCat}
          onChange={(e) => {
            setFiltroCat(e.target.value);
            setLimit(50);
          }}
          style={{ ...inputStyle, height: 36, cursor: "pointer" }}
        >
          <option value="TODAS">Todas as categorias</option>
          <option value="SEM">⚠ Sem categoria</option>
          {D.categorias.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <div
          style={{
            display: "flex",
            border: `1px solid ${C.borda}`,
            borderRadius: 9,
            overflow: "hidden",
          }}
        >
          {(
            [
              ["TODOS", "Tudo"],
              ["entrada", "Entradas"],
              ["saida", "Saídas"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                setFiltroTipo(id);
                setLimit(50);
              }}
              style={{
                height: 36,
                padding: "0 13px",
                border: "none",
                borderRight: `1px solid ${C.borda}`,
                background: filtroTipo === id ? C.verde : C.campo,
                color: filtroTipo === id ? "#fff" : C.cinzaEscuro,
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.07em",
                textTransform: "uppercase",
                cursor: "pointer",
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <span style={{ fontSize: 11, color: C.cinza, fontFamily: mono }}>
          {filtrados.length} de {doMes.length} linhas
        </span>
      </div>
      <div style={{ maxHeight: 620, overflow: "auto" }}>
        <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: C.campo, position: "sticky", top: 0, zIndex: 2 }}>
              <th style={{ ...th, padding: "10px 18px", borderBottom: `1px solid ${C.borda}` }}>
                Data
              </th>
              <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>Histórico</th>
              <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>
                Fornecedor / favorecido
              </th>
              <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>Categoria</th>
              <th style={{ ...th, borderBottom: `1px solid ${C.borda}` }}>Observação</th>
              <th
                style={{
                  ...th,
                  textAlign: "right",
                  padding: "10px 18px",
                  borderBottom: `1px solid ${C.borda}`,
                }}
              >
                Valor
              </th>
            </tr>
          </thead>
          <tbody>
            {filtrados.slice(0, limit).map((r) => (
              <tr
                key={r.id}
                style={{
                  borderTop: "1px solid #F4F1EB",
                  background: r.categoria ? "#fff" : "#FDF7EC",
                }}
              >
                <td
                  style={{
                    padding: "9px 18px",
                    fontFamily: mono,
                    color: C.cinzaEscuro,
                    whiteSpace: "nowrap",
                  }}
                >
                  {dataBr(r.data)}
                </td>
                <td style={{ padding: "9px 10px", color: "#78716C", whiteSpace: "nowrap" }}>
                  {r.historico}
                </td>
                <td style={{ padding: "9px 10px", fontWeight: 500 }}>{r.fornecedor || "—"}</td>
                <td style={{ padding: "9px 10px" }}>
                  <select
                    value={r.categoria ?? ""}
                    onChange={(e) => classificar(r.id, e.target.value)}
                    style={{
                      height: 30,
                      maxWidth: 210,
                      padding: "0 8px",
                      border: `1px solid ${r.categoria ? C.borda : C.ambarClaro}`,
                      borderRadius: 8,
                      background: r.categoria ? C.campo : "#FCEFD6",
                      fontSize: 11.5,
                      color: "#3A342F",
                      cursor: "pointer",
                    }}
                  >
                    <option value="">— sem categoria —</option>
                    {D.categorias.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </td>
                <td style={{ padding: "9px 10px", color: C.cinza, fontSize: 11.5 }}>
                  {r.observacao || "—"}
                </td>
                <td
                  style={{
                    padding: "9px 18px",
                    textAlign: "right",
                    fontFamily: mono,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    color: r.tipo === "entrada" ? C.verde : C.vermelho,
                  }}
                >
                  {r.tipo === "entrada" ? "+ " : "− "}
                  {fmt(r.v)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div
        style={{
          padding: "14px 18px",
          borderTop: `1px solid ${C.bordaSuave}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          background: C.campo,
          flexWrap: "wrap",
        }}
      >
        <button
          onClick={() => setLimit(limit + 50)}
          style={{
            height: 34,
            padding: "0 14px",
            border: "1px solid #CFC8BE",
            borderRadius: 9,
            background: "#fff",
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "#3A342F",
            cursor: "pointer",
          }}
        >
          Carregar mais 50
        </button>
        <div style={{ display: "flex", gap: 22, fontFamily: mono, fontSize: 12.5 }}>
          <span style={{ color: C.verde }}>Entradas R$ {fmt(somaEnt)}</span>
          <span style={{ color: C.vermelho }}>Saídas R$ {fmt(somaSai)}</span>
          <span style={{ fontWeight: 600 }}>Saldo R$ {fmt(somaEnt - somaSai)}</span>
        </div>
      </div>
    </div>
  );
}
