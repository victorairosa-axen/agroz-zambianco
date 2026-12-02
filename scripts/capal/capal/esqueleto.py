"""Diagnóstico ``--esqueleto``: a estrutura das respostas da CAPAL, sem nenhum valor.

Para cada tipo de dado grava um JSON com, por documento baixado: a consulta
(caminho), o período pedido, o tamanho, quantos itens vieram e o esqueleto — as
chaves e o tipo de cada campo. Textos viram só a sua forma ("data dd/mm/aaaa",
"número em texto", "texto"); números viram "numero". Nenhum valor, nome, documento
ou senha entra no arquivo. Serve para conferir se o app lê os campos certos.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from capal.tipos import DocumentoBruto, TipoDado

PROFUNDIDADE_MAXIMA = 8

_FORMAS = [
    (re.compile(r"^\d{2}/\d{2}/\d{4}$"), "data dd/mm/aaaa"),
    (re.compile(r"^\d{2}/\d{2}/\d{4} \d{2}:\d{2}(:\d{2})?$"), "data-hora dd/mm/aaaa hh:mm"),
    (re.compile(r"^\d{4}-\d{2}-\d{2}$"), "data aaaa-mm-dd"),
    (re.compile(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}"), "data-hora iso"),
    (re.compile(r"^-?\d{1,3}(\.\d{3})*,\d+$|^-?\d+,\d+$"), "número em texto (vírgula decimal)"),
    (re.compile(r"^-?\d+\.\d+$"), "número em texto (ponto decimal)"),
    (re.compile(r"^-?\d+$"), "inteiro em texto"),
]


def forma_do_texto(texto: str) -> str:
    """O formato de um texto, nunca o conteúdo."""
    t = texto.strip()
    if not t:
        return "texto vazio"
    for padrao, nome in _FORMAS:
        if padrao.match(t):
            return nome
    return "texto"


def esqueleto(valor: Any, profundidade: int = 0) -> Any:
    """Troca cada valor pela sua forma, preservando chaves e aninhamento."""
    if profundidade >= PROFUNDIDADE_MAXIMA:
        return "..."
    if isinstance(valor, dict):
        return {str(k): esqueleto(v, profundidade + 1) for k, v in valor.items()}
    if isinstance(valor, list):
        if not valor:
            return []
        return [_unir([esqueleto(item, profundidade + 1) for item in valor]), f"... {len(valor)} item(ns)"]
    if valor is None:
        return "null"
    if isinstance(valor, bool):
        return "bool"
    if isinstance(valor, int | float):
        return "numero"
    return forma_do_texto(str(valor))


def _unir(esqueletos: list[Any]) -> Any:
    """Junta os itens de uma lista: campo que ora é nulo, ora número vira ``null|numero``."""
    if all(isinstance(e, dict) for e in esqueletos):
        chaves = list(dict.fromkeys(chave for e in esqueletos for chave in e))
        return {chave: _unir([e[chave] for e in esqueletos if chave in e]) for chave in chaves}
    distintos = list(dict.fromkeys(json.dumps(e, sort_keys=True, ensure_ascii=False) for e in esqueletos))
    if len(distintos) == 1:
        return esqueletos[0]
    if all(isinstance(e, str) for e in esqueletos):
        return "|".join(sorted(set(esqueletos)))
    return esqueletos[0]


def _primeira_lista(valor: Any, profundidade: int = 0) -> list | None:
    """Mesma busca do app (src/lib/capal/lote.ts): a primeira lista de objetos."""
    if isinstance(valor, list):
        if valor and all(isinstance(i, dict) for i in valor):
            return valor
        for item in valor:
            achado = _primeira_lista(item, profundidade + 1)
            if achado:
                return achado
        return None
    if not isinstance(valor, dict) or profundidade > 4:
        return None
    for item in valor.values():
        achado = _primeira_lista(item, profundidade + 1)
        if achado:
            return achado
    return None


def _contagem_titulos(corpo: Any) -> dict[str, Any]:
    """Contas a pagar: quantas linhas são título (têm numDoc) e se veio a linha TOTAL."""
    if not isinstance(corpo, list):
        return {"formato": "não é lista"}
    linhas = [x for x in corpo if isinstance(x, dict)]
    return {
        "linhas": len(linhas),
        "titulos": sum(1 for x in linhas if x.get("numDoc")),
        "tem_linha_total": any(
            not x.get("numDoc") and str(x.get("descrTipo") or "").strip().upper() == "TOTAL" for x in linhas
        ),
    }


def resumo_documento(doc: DocumentoBruto) -> dict[str, Any]:
    entrada: dict[str, Any] = {
        "consulta": doc.origem,
        "periodo": [doc.inicio.isoformat(), doc.fim.isoformat()],
        "content_type": doc.content_type,
        "tamanho_bytes": len(doc.conteudo),
    }
    try:
        corpo = json.loads(doc.conteudo)
    except ValueError:
        entrada["formato"] = "não é JSON"
        return entrada
    lista = _primeira_lista(corpo)
    entrada["itens_na_primeira_lista"] = len(lista) if lista else 0
    if doc.tipo == TipoDado.TITULOS_PAGAR:
        entrada["contas_a_pagar"] = _contagem_titulos(corpo)
    entrada["estrutura"] = esqueleto(corpo)
    return entrada


def gravar(pasta: Path, matricula: str, documentos: list[DocumentoBruto], sondas: list[DocumentoBruto]) -> list[Path]:
    """Um arquivo por tipo (``<matrícula>-<tipo>.json``) e um para as sondas de diagnóstico."""
    pasta.mkdir(parents=True, exist_ok=True)
    gravados = []
    por_tipo: dict[str, list[DocumentoBruto]] = {}
    for doc in documentos:
        por_tipo.setdefault(str(doc.tipo), []).append(doc)
    if sondas:
        por_tipo["sonda-titulos-janela-unica"] = sondas
    for tipo, docs in por_tipo.items():
        caminho = pasta / f"{matricula}-{tipo}.json"
        conteudo = {"tipo": tipo, "documentos": [resumo_documento(d) for d in docs]}
        caminho.write_text(json.dumps(conteudo, ensure_ascii=False, indent=2), encoding="utf-8")
        gravados.append(caminho)
    return gravados
