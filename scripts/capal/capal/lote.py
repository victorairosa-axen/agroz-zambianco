"""Monta o lote que o coletor envia ao app (``POST /api/capal/sincronizar``).

Um lote = uma matrícula numa execução. Leva:

* a situação da coleta (para a tela Coletas);
* os documentos brutos, como vieram da CAPAL (reprocessáveis);
* o extrato e os títulos já lidos e conferidos aqui, perto da fonte.

O app grava sem duplicar: documentos por hash, extrato por
``(matrícula, data, sequência)``, títulos pela chave CAPAL (com atualização da baixa).
Valores monetários vão como texto decimal (``"1234.56"``) para não perder centavos.
"""

from __future__ import annotations

import base64
import json
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from capal.extrato import ler_extrato
from capal.tipos import DocumentoBruto, TipoDado
from capal.titulos import ler_contas_pagar

VERSAO_LOTE = 1


def _iso(valor: date | datetime | None) -> str | None:
    return valor.isoformat() if valor else None


def _documento(doc: DocumentoBruto) -> dict[str, Any]:
    conteudo_json: Any = None
    if "json" in doc.content_type.lower():
        try:
            conteudo_json = json.loads(doc.conteudo)
        except ValueError:
            conteudo_json = None
    return {
        "tipo": str(doc.tipo),
        "inicio": doc.inicio.isoformat(),
        "fim": doc.fim.isoformat(),
        "hash": doc.hash,
        "content_type": doc.content_type,
        "origem": doc.origem,
        "tamanho": len(doc.conteudo),
        "conteudo_json": conteudo_json,
        "conteudo_base64": None if conteudo_json is not None else base64.b64encode(doc.conteudo).decode(),
    }


def _extrato(docs: list[DocumentoBruto]) -> dict[str, Any] | None:
    do_tipo = [d for d in docs if d.tipo == TipoDado.EXTRATO]
    if not do_tipo:
        return None
    extrato = ler_extrato(do_tipo[-1].conteudo)
    return {
        "inicio": do_tipo[-1].inicio.isoformat(),
        "fim": do_tipo[-1].fim.isoformat(),
        "saldo_inicial": None if extrato.saldo_inicial is None else str(extrato.saldo_inicial),
        "saldo_final": None if extrato.saldo_final is None else str(extrato.saldo_final),
        "saldo_confere": extrato.saldo_confere,
        "lancamentos": [
            {
                "data": lanc.data.isoformat(),
                "sequencia": lanc.sequencia,
                "tipo": lanc.tipo,
                "historico": lanc.historico,
                "documento": lanc.documento,
                "valor": str(lanc.valor),
                "saldo": str(lanc.saldo),
            }
            for lanc in extrato.lancamentos
        ],
    }


def _titulos(docs: list[DocumentoBruto]) -> dict[str, Any] | None:
    do_tipo = [d for d in docs if d.tipo == TipoDado.TITULOS_PAGAR]
    if not do_tipo:
        return None
    # uma resposta por fatia de vencimentos; cada fatia traz o seu "TOTAL", inclusive
    # a vazia (visto no esqueleto de 02/12/2026). Fatia sem TOTAL é resposta fora do
    # formato: vira erro do tipo, e nada de títulos é gravado nem baixado no app.
    fatias = [ler_contas_pagar(d.conteudo) for d in do_tipo]
    sem_total = sum(1 for c in fatias if c.total_informado is None)
    if sem_total:
        raise ValueError(f"{sem_total} de {len(fatias)} resposta(s) sem a linha TOTAL")
    titulos = list({(t.documento, t.vencimento, t.valor): t for c in fatias for t in c.titulos}.values())
    totais = [c.total_informado for c in fatias if c.total_informado is not None]
    confere = all(c.total_confere for c in fatias)
    return {
        # janela de vencimentos consultada: título aberto da matrícula nessa janela
        # que sumiu da resposta foi baixado na CAPAL
        "inicio": min(d.inicio for d in do_tipo).isoformat(),
        "fim": max(d.fim for d in do_tipo).isoformat(),
        "total_informado": str(sum(totais, Decimal("0.00"))) if totais else None,
        "total_confere": confere,
        "fatias": len(fatias),
        "fatias_sem_total": sem_total,
        "titulos": [
            {
                "documento": t.documento,
                "codigo_tipo": t.codigo_tipo,
                "descricao": t.descricao,
                "emissao": _iso(t.emissao),
                "vencimento": t.vencimento.isoformat(),
                "valor": str(t.valor),
                "valor_pago": str(t.valor_pago),
                "pendente": str(t.pendente),
            }
            for t in titulos
        ],
    }


def montar_lote(
    *,
    matricula: str,
    inicio: date,
    fim: date,
    iniciada_em: datetime,
    concluida_em: datetime,
    status: str,
    tipos: list[TipoDado],
    documentos: list[DocumentoBruto],
    erro: str | None,
    erros_por_tipo: dict[str, str],
    senha_recusada: bool = False,
) -> dict[str, Any]:
    """Lote pronto para envio. Leitor que falhar vira erro do tipo, não do lote."""
    erros = dict(erros_por_tipo)
    extrato = titulos = None
    try:
        extrato = _extrato(documentos)
    except (ValueError, KeyError, TypeError, AttributeError) as e:
        erros[str(TipoDado.EXTRATO)] = f"leitura do extrato: {e}"
    try:
        titulos = _titulos(documentos)
    except (ValueError, KeyError, TypeError, AttributeError) as e:
        erros[str(TipoDado.TITULOS_PAGAR)] = f"leitura das contas a pagar: {e}"
    if status == "concluida" and erros:
        status = "parcial"
    return {
        "versao": VERSAO_LOTE,
        "matricula": matricula,
        "periodo": {"inicio": inicio.isoformat(), "fim": fim.isoformat()},
        "coleta": {
            "iniciada_em": iniciada_em.isoformat(),
            "concluida_em": concluida_em.isoformat(),
            "status": status,
            "tipos": [str(t) for t in tipos],
            "erro": erro,
            "erros_por_tipo": erros,
            # o app pausa a conta: repetir a senha errada todo dia pode bloquear o acesso
            "senha_recusada": senha_recusada,
        },
        "documentos": [_documento(d) for d in documentos],
        "extrato": extrato,
        "titulos_pagar": titulos,
    }


def _decimal(valor: Any) -> Decimal | None:
    if isinstance(valor, bool) or not isinstance(valor, (int, float, str)):
        return None
    try:
        return Decimal(str(valor))
    except ArithmeticError:
        return None


def a_pagar_dos_saldos(lote: dict[str, Any]) -> Decimal | None:
    """Vencido + a vencer da posição de saldos (PW0007/saldos_nova), ou None."""
    saldos = [
        d for d in lote["documentos"] if d["tipo"] == str(TipoDado.SALDOS) and isinstance(d["conteudo_json"], dict)
    ]
    if not saldos:
        return None
    raiz = saldos[-1]["conteudo_json"]
    partes = [_decimal(raiz.get(k)) for k in ("valorVencidoTotal", "valorAVencerTotal")]
    if all(p is None for p in partes):
        return None
    return sum((p for p in partes if p is not None), Decimal("0"))


def titulos_conferem_com_saldos(lote: dict[str, Any]) -> bool | None:
    """Os títulos em aberto lidos somam o "a pagar" da posição de saldos? (mesma regra do app)"""
    erros = lote["coleta"]["erros_por_tipo"]
    titulos = lote.get("titulos_pagar")
    if not titulos or str(TipoDado.TITULOS_PAGAR) in erros or str(TipoDado.SALDOS) in erros:
        return None
    informado = a_pagar_dos_saldos(lote)
    if informado is None:
        return None
    pendente = sum((Decimal(t["pendente"]) for t in titulos["titulos"]), Decimal("0"))
    return abs(pendente - informado) < Decimal("0.005")


def resumo_sem_valores(lote: dict[str, Any]) -> str:
    """Conferência para o terminal: quantidades e se as somas fecham, sem valores."""
    partes = [f"{len(lote['documentos'])} documentos"]
    if lote.get("extrato"):
        e = lote["extrato"]
        partes.append(
            f"{len(e['lancamentos'])} lançamentos (saldo {'confere' if e['saldo_confere'] else 'NÃO confere'})"
        )
    if lote.get("titulos_pagar"):
        t = lote["titulos_pagar"]
        partes.append(f"{len(t['titulos'])} títulos (total {'confere' if t['total_confere'] else 'NÃO confere'})")
    cruzamento = titulos_conferem_com_saldos(lote)
    if cruzamento is not None:
        partes.append(f"em aberto × saldos {'confere' if cruzamento else 'NÃO confere'}")
    return ", ".join(partes)
