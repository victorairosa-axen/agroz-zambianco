"""Leitura do extrato da conta movimento do cooperado (consulta PW0006 da CAPAL).

A resposta é uma lista em ordem cronológica. A primeira e a última linha são os
saldos inicial e final do período (sem débito nem crédito); as demais são os
lançamentos, cada um com o saldo já acumulado.
"""

import json
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from typing import Any

FORMATO_DATA = "%d/%m/%Y"
CENTAVO = Decimal("0.01")


@dataclass(frozen=True)
class LancamentoCapal:
    data: date
    sequencia: int
    tipo: str  # "entrada" (crédito na conta do cooperado) ou "saida" (débito)
    historico: str
    documento: str
    valor: Decimal
    saldo: Decimal

    @property
    def chave(self) -> tuple[date, int]:
        """Identifica o lançamento dentro da matrícula: estável entre consultas."""
        return (self.data, self.sequencia)


@dataclass(frozen=True)
class ExtratoCapal:
    saldo_inicial: Decimal | None
    saldo_final: Decimal | None
    lancamentos: list[LancamentoCapal]

    @property
    def saldo_confere(self) -> bool:
        """True quando saldo inicial + créditos − débitos fecha com cada saldo informado."""
        if self.saldo_inicial is None:
            return False
        corrente = self.saldo_inicial
        for lanc in self.lancamentos:
            corrente += lanc.valor if lanc.tipo == "entrada" else -lanc.valor
            if abs(corrente - lanc.saldo) > CENTAVO:
                return False
        return self.saldo_final is None or abs(corrente - self.saldo_final) <= CENTAVO


def _valor(numero: Any) -> Decimal:
    return Decimal(str(numero or 0)).quantize(CENTAVO)


def ler_extrato(conteudo: bytes | str | list) -> ExtratoCapal:
    """Converte a resposta bruta da PW0006 em saldos e lançamentos tipados."""
    linhas = json.loads(conteudo) if isinstance(conteudo, bytes | str) else conteudo
    if not isinstance(linhas, list):
        raise ValueError("extrato CAPAL: esperava uma lista de lançamentos")

    saldo_inicial = saldo_final = None
    lancamentos: list[LancamentoCapal] = []
    for linha in linhas:
        sentido = (linha.get("flDebCre") or "").strip().upper()
        historico = (linha.get("dsHistoricoVariavel") or "").strip()
        saldo = _valor(linha.get("vrSaldo"))
        if not sentido:
            if "INICIAL" in historico.upper():
                saldo_inicial = saldo
            elif "FINAL" in historico.upper():
                saldo_final = saldo
            continue
        if sentido not in ("C", "D"):
            raise ValueError(f"extrato CAPAL: sentido desconhecido '{sentido}'")
        lancamentos.append(
            LancamentoCapal(
                data=datetime.strptime(linha["dataSeqCronol"], FORMATO_DATA).date(),
                sequencia=int(linha["numSeq"]),
                tipo="entrada" if sentido == "C" else "saida",
                historico=historico,
                documento=(linha.get("nrDocumento") or "").strip(),
                valor=_valor(linha.get("vrCredito") if sentido == "C" else linha.get("vrDebito")),
                saldo=saldo,
            )
        )
    return ExtratoCapal(saldo_inicial=saldo_inicial, saldo_final=saldo_final, lancamentos=lancamentos)
