"""Tipos compartilhados pela coleta CAPAL."""

import hashlib
from dataclasses import dataclass, field
from datetime import date
from enum import StrEnum


class TipoDado(StrEnum):
    """Consultas do aplicativo do cooperado que o coletor baixa."""

    EXTRATO = "extrato"
    TITULOS_PAGAR = "titulos_pagar"
    SALDOS = "saldos"
    SALDO_GRAOS = "saldo_graos"
    VENDAS_FUTURAS = "vendas_futuras"
    ROMANEIOS = "romaneios"
    COMPRAS = "compras"


@dataclass(frozen=True)
class Credencial:
    """Acesso de uma matrícula. A senha nunca aparece em ``repr`` nem em log."""

    matricula: str
    usuario: str
    senha: str = field(repr=False)


@dataclass(frozen=True)
class DocumentoBruto:
    """Resposta da CAPAL exatamente como foi recebida, para reprocessamento."""

    tipo: TipoDado
    inicio: date
    fim: date
    conteudo: bytes = field(repr=False)
    content_type: str = "application/json"
    origem: str = ""

    @property
    def hash(self) -> str:
        return hashlib.sha256(self.conteudo).hexdigest()
