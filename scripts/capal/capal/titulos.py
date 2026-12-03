"""Leitura das contas a pagar do cooperado (consulta PW0007/contaspag_nova da CAPAL).

A resposta mistura títulos com linhas de subtotal ("TOTAL DO DIA dd/mm/aaaa" e
"TOTAL"), que vêm sem número de documento. Só os títulos são devolvidos; o
"TOTAL" serve para conferir a soma.
"""

import json
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from typing import Any

FORMATO_DATA = "%d/%m/%Y"
CENTAVO = Decimal("0.01")


@dataclass(frozen=True)
class TituloCapal:
    documento: str
    codigo_tipo: int | None
    descricao: str
    portador: int | None
    emissao: date | None
    vencimento: date
    valor: Decimal
    valor_pago: Decimal
    pendente: Decimal


@dataclass(frozen=True)
class ContasPagarCapal:
    titulos: list[TituloCapal]
    total_informado: Decimal | None

    @property
    def total_pendente(self) -> Decimal:
        return sum((t.pendente for t in self.titulos), Decimal("0.00"))

    @property
    def total_confere(self) -> bool:
        """True quando a soma dos títulos fecha com a linha TOTAL da CAPAL."""
        return self.total_informado is not None and abs(self.total_pendente - self.total_informado) <= CENTAVO


def _valor(numero: Any) -> Decimal:
    return Decimal(str(numero or 0)).quantize(CENTAVO)


def _data(texto: Any) -> date | None:
    return datetime.strptime(texto, FORMATO_DATA).date() if texto else None


def ler_contas_pagar(conteudo: bytes | str | list) -> ContasPagarCapal:
    """Converte a resposta bruta em títulos tipados, descartando os subtotais."""
    linhas = json.loads(conteudo) if isinstance(conteudo, bytes | str) else conteudo
    if not isinstance(linhas, list):
        raise ValueError("contas a pagar CAPAL: esperava uma lista de títulos")

    titulos: list[TituloCapal] = []
    total = None
    for linha in linhas:
        descricao = (linha.get("descrTipo") or "").strip()
        if not linha.get("numDoc"):
            if descricao.upper() == "TOTAL":
                total = _valor(linha.get("valPendente"))
            continue
        vencimento = _data(linha.get("dtVenc"))
        if vencimento is None:
            raise ValueError(f"contas a pagar CAPAL: título {linha['numDoc']} sem vencimento")
        titulos.append(
            TituloCapal(
                documento=str(linha["numDoc"]).strip(),
                codigo_tipo=linha.get("tipo"),
                descricao=descricao,
                portador=linha.get("portador"),
                emissao=_data(linha.get("dtEmissao")),
                vencimento=vencimento,
                valor=_valor(linha.get("valorTitulo")),
                valor_pago=_valor(linha.get("valorPago")),
                pendente=_valor(linha.get("valPendente")),
            )
        )
    return ContasPagarCapal(titulos=titulos, total_informado=total)
