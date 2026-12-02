"""Resume uma captura HAR do portal da CAPAL em um mapa de endpoints SEM dados sensíveis.

    python analisar_har.py captura.har > mapa-capal.json

Só usa a biblioteca padrão do Python — roda em qualquer máquina, sem instalar nada.

O HAR gravado pelo navegador contém a senha, o token da sessão e os dados
financeiros. O resumo gerado aqui guarda apenas a estrutura das chamadas: método,
caminho, nomes dos parâmetros, nomes dos cabeçalhos e o formato (chaves e tipos)
do que foi enviado e recebido — nenhum valor. É esse resumo, e não o HAR, que
deve ser compartilhado para mapear a API.
"""

import argparse
import base64
import json
import sys
from pathlib import Path
from typing import Any
from urllib.parse import parse_qsl, urlsplit

EXTENSOES_ESTATICAS = (
    ".js",
    ".css",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".svg",
    ".ico",
    ".woff",
    ".woff2",
    ".ttf",
    ".map",
    ".html",
)
MIMES_DE_DADOS = ("json", "xml", "pdf", "csv", "excel", "spreadsheet", "octet-stream", "text/plain")
CABECALHOS_DE_SESSAO = ("authorization", "cookie", "set-cookie", "token", "x-auth", "x-csrf", "x-xsrf", "api-key")
PROFUNDIDADE_MAXIMA = 8


def esqueleto(valor: Any, profundidade: int = 0) -> Any:
    """Troca cada valor pelo nome do seu tipo, preservando chaves e aninhamento."""
    if profundidade >= PROFUNDIDADE_MAXIMA:
        return "..."
    if isinstance(valor, dict):
        return {str(k): esqueleto(v, profundidade + 1) for k, v in valor.items()}
    if isinstance(valor, list):
        if not valor:
            return []
        itens = [esqueleto(item, profundidade + 1) for item in valor]
        return [_unir(itens), f"... {len(valor)} item(ns)"]
    if valor is None:
        return "null"
    if isinstance(valor, bool):
        return "bool"
    if isinstance(valor, int | float):
        return "numero"
    return "texto"


def _unir(esqueletos: list[Any]) -> Any:
    """Junta os esqueletos dos itens de uma lista: um campo que ora vem nulo, ora
    numérico aparece como ``null|numero`` em vez de refletir só o primeiro item."""
    if all(isinstance(e, dict) for e in esqueletos):
        chaves = list(dict.fromkeys(chave for e in esqueletos for chave in e))
        return {chave: _unir([e[chave] for e in esqueletos if chave in e]) for chave in chaves}
    distintos = list(dict.fromkeys(json.dumps(e, sort_keys=True, ensure_ascii=False) for e in esqueletos))
    if len(distintos) == 1:
        return esqueletos[0]
    if all(isinstance(e, str) for e in esqueletos):
        return "|".join(sorted(set(esqueletos)))
    return esqueletos[0]


def _corpo_em_texto(conteudo: dict) -> str:
    texto = conteudo.get("text") or ""
    if conteudo.get("encoding") == "base64":
        try:
            return base64.b64decode(texto).decode("utf-8", errors="replace")
        except ValueError:
            return ""
    return texto


def _formato(texto: str, mime: str) -> Any:
    """Estrutura de um corpo JSON ou de formulário; para o resto, só o tipo."""
    if not texto:
        return None
    try:
        return esqueleto(json.loads(texto))
    except ValueError:
        pass
    if "x-www-form-urlencoded" in mime:
        return {chave: "texto" for chave, _ in parse_qsl(texto, keep_blank_values=True)}
    return f"({mime or 'desconhecido'}, {len(texto)} caracteres)"


def _e_chamada_de_dados(metodo: str, caminho: str, mime: str) -> bool:
    if metodo != "GET":
        return True
    if caminho.lower().endswith(EXTENSOES_ESTATICAS):
        return False
    return any(m in mime for m in MIMES_DE_DADOS)


def _cabecalhos(lista: list[dict]) -> dict[str, list[str]]:
    nomes = sorted({h.get("name", "").lower() for h in lista} - {""})
    sessao = [n for n in nomes if any(marca in n for marca in CABECALHOS_DE_SESSAO)]
    return {"nomes": nomes, "de_sessao": sessao}


def analisar(har: dict) -> list[dict]:
    """Uma entrada por chamada de dados, na ordem em que aconteceram, sem repetir iguais."""
    vistos: set[str] = set()
    chamadas = []
    for entrada in har.get("log", {}).get("entries", []):
        req, resp = entrada.get("request", {}), entrada.get("response", {})
        url = urlsplit(req.get("url", ""))
        metodo = req.get("method", "GET").upper()
        conteudo = resp.get("content", {})
        mime_resposta = (conteudo.get("mimeType") or "").lower()
        if not _e_chamada_de_dados(metodo, url.path, mime_resposta):
            continue

        corpo = req.get("postData") or {}
        mime_envio = (corpo.get("mimeType") or "").lower()
        chamada = {
            "metodo": metodo,
            "host": url.netloc,
            "caminho": url.path,
            "parametros_url": sorted({chave for chave, _ in parse_qsl(url.query, keep_blank_values=True)}),
            "cabecalhos_envio": _cabecalhos(req.get("headers", [])),
            "tipo_envio": mime_envio or None,
            "formato_envio": _formato(corpo.get("text") or "", mime_envio),
            "status": resp.get("status"),
            "cabecalhos_resposta": _cabecalhos(resp.get("headers", [])),
            "tipo_resposta": mime_resposta or None,
            "formato_resposta": _formato(_corpo_em_texto(conteudo), mime_resposta),
        }
        assinatura = json.dumps(chamada, sort_keys=True, ensure_ascii=False)
        if assinatura not in vistos:
            vistos.add(assinatura)
            chamadas.append(chamada)
    return chamadas


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Resumo sem dados sensíveis de uma captura HAR")
    p.add_argument("har", type=Path, help="arquivo .har exportado do navegador")
    p.add_argument("--saida", type=Path, default=None, help="arquivo de saída (padrão: tela)")
    args = p.parse_args(argv)

    chamadas = analisar(json.loads(args.har.read_text(encoding="utf-8-sig")))
    texto = json.dumps(chamadas, indent=2, ensure_ascii=False)
    if args.saida:
        args.saida.write_text(texto, encoding="utf-8")
        print(f"{len(chamadas)} chamada(s) de dados gravadas em {args.saida}", file=sys.stderr)
    else:
        print(texto)
    return 0


if __name__ == "__main__":
    sys.exit(main())
