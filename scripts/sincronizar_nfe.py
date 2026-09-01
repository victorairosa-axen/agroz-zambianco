#!/usr/bin/env python3
"""Envia as NF-e capturadas da SEFAZ para o Agro ERP.

Roda na máquina do coletor — a que tem os certificados .pfx instalados, já que
a distribuição DFe exige mTLS e a chave privada não sai dali. Lê o SQLite que o
coletor alimenta e empurra as notas para POST /api/nfe/sincronizar.

Só a biblioteca padrão do Python 3 é usada, de propósito: o script precisa
rodar no agendador da máquina do escritório sem instalar nada.

Uso:
    python sincronizar_nfe.py                      # envia o que mudou
    python sincronizar_nfe.py --tudo               # reenvia a base inteira
    python sincronizar_nfe.py --certificado "CERT RONALDO ZAMBIANCO CPF"

Configuração (variáveis de ambiente ou argumentos):
    ERP_URL         https://seu-sistema.lovable.app   (--url)
    NFE_SYNC_TOKEN  o mesmo token configurado no servidor   (--token)
    DB_PATH         caminho do dados.db (padrão: dados.db)  (--db)

O envio é idempotente: reenviar não duplica nota — a chave de acesso é a chave
primária no servidor. Por isso --tudo é sempre seguro.
"""

from __future__ import annotations

import argparse
import json
import os
import sqlite3
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

LOTE = 200          # notas por requisição
ESTADO = ".sincronizacao.json"   # marca d'água do último envio por certificado

CAMPOS = [
    "chave", "nsu", "emitente_cnpj", "emitente_nome", "valor", "dh_emissao",
    "situacao", "xml_resumo", "ciencia_protocolo", "ciencia_data",
    "confirmacao_protocolo", "confirmacao_data",
]


def agora() -> str:
    return datetime.now(timezone.utc).astimezone().strftime("%d/%m/%Y %H:%M:%S")


def log(msg: str) -> None:
    print(f"[{agora()}] {msg}", flush=True)


def carregar_estado(caminho: Path) -> dict:
    try:
        return json.loads(caminho.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def gravar_estado(caminho: Path, estado: dict) -> None:
    try:
        caminho.write_text(json.dumps(estado, indent=2, ensure_ascii=False), encoding="utf-8")
    except OSError as e:
        log(f"aviso: não foi possível gravar {caminho.name}: {e}")


def enviar(url: str, token: str, payload: dict) -> dict:
    """POST no endpoint de sincronização. Erros do servidor viram exceção com o detalhe."""
    dados = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        f"{url.rstrip('/')}/api/nfe/sincronizar",
        data=dados,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "x-nfe-token": token,
            "User-Agent": "zambianco-coletor-nfe/1.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        corpo = e.read().decode("utf-8", "replace")
        try:
            detalhe = json.loads(corpo).get("detail", corpo)
        except ValueError:
            detalhe = corpo
        raise RuntimeError(f"HTTP {e.code}: {detalhe}") from None
    except urllib.error.URLError as e:
        raise RuntimeError(f"sem conexão com {url}: {e.reason}") from None


def sincronizar(args: argparse.Namespace) -> int:
    db = Path(args.db)
    if not db.exists():
        log(f"erro: banco do coletor não encontrado em {db.resolve()}")
        return 1

    estado_arq = db.parent / ESTADO
    estado = {} if args.tudo else carregar_estado(estado_arq)

    con = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    cur = con.cursor()

    nsu_por_empresa = {
        linha["empresa"]: linha["ult_nsu"]
        for linha in cur.execute("select empresa, ult_nsu from controle_nsu")
    }
    empresas = [
        linha["empresa"]
        for linha in cur.execute("select distinct empresa from notas order by empresa")
    ]
    if args.certificado:
        empresas = [e for e in empresas if e == args.certificado]
        if not empresas:
            log(f"erro: nenhuma nota do certificado {args.certificado!r} no banco")
            return 1

    total_enviadas = total_novas = 0
    falhas = 0

    for empresa in empresas:
        desde = estado.get(empresa)
        if desde:
            linhas = list(cur.execute(
                f"select {', '.join(CAMPOS)}, criado_em from notas "
                "where empresa = ? and criado_em > ? order by criado_em",
                (empresa, desde),
            ))
        else:
            linhas = list(cur.execute(
                f"select {', '.join(CAMPOS)}, criado_em from notas "
                "where empresa = ? order by criado_em",
                (empresa,),
            ))

        nsu = nsu_por_empresa.get(empresa)
        if not linhas and not nsu:
            log(f"{empresa}: nada novo")
            continue

        notas = [{c: linha[c] for c in CAMPOS} for linha in linhas]
        maior_criado = max((linha["criado_em"] for linha in linhas), default=desde)

        enviadas = novas = 0
        try:
            # o NSU vai no último bloco: só avança a marca depois que as notas
            # daquela varredura entraram
            blocos = [notas[i:i + LOTE] for i in range(0, len(notas), LOTE)] or [[]]
            for i, bloco in enumerate(blocos):
                ultimo = i == len(blocos) - 1
                r = enviar(args.url, args.token, {
                    "certificado": empresa,
                    "notas": bloco,
                    **({"ult_nsu": nsu} if ultimo and nsu else {}),
                })
                enviadas += r.get("recebidas", 0)
                novas += r.get("novas", 0)
        except RuntimeError as e:
            log(f"{empresa}: FALHOU — {e}")
            falhas += 1
            continue

        if maior_criado:
            estado[empresa] = maior_criado
        total_enviadas += enviadas
        total_novas += novas
        log(f"{empresa}: {enviadas} enviadas, {novas} novas" + (f", NSU {nsu}" if nsu else ""))

    con.close()
    gravar_estado(estado_arq, estado)

    log(f"total: {total_enviadas} enviadas, {total_novas} novas, {falhas} certificado(s) com falha")
    return 1 if falhas else 0


def main() -> int:
    p = argparse.ArgumentParser(description="Sincroniza as NF-e do coletor com o Agro ERP")
    p.add_argument("--url", default=os.environ.get("ERP_URL", ""),
                   help="URL do sistema (ou variável ERP_URL)")
    p.add_argument("--token", default=os.environ.get("NFE_SYNC_TOKEN", ""),
                   help="token de sincronização (ou variável NFE_SYNC_TOKEN)")
    p.add_argument("--db", default=os.environ.get("DB_PATH", "dados.db"),
                   help="caminho do dados.db do coletor")
    p.add_argument("--certificado", help="envia só este certificado")
    p.add_argument("--tudo", action="store_true",
                   help="reenvia a base inteira, ignorando a marca do último envio")
    args = p.parse_args()

    if not args.url:
        log("erro: informe a URL do sistema em ERP_URL ou --url")
        return 2
    if not args.token:
        log("erro: informe o token em NFE_SYNC_TOKEN ou --token")
        return 2

    try:
        return sincronizar(args)
    except KeyboardInterrupt:
        log("interrompido")
        return 130


if __name__ == "__main__":
    sys.exit(main())
