"""Carga inicial (ou recarga) de um período longo, em fatias e com retomada.

Decisão do Victor (2026-12-03): a primeira carga começa em 01/01/2026. Em vez de um
lote só, a carga vai em pedaços que a CAPAL e o app aguentam:

* extrato e romaneios: um lote por mês do calendário (consultas com período);
* compras: um lote só, com até ``PAGINAS_COMPRAS_CARGA`` páginas (a consulta não
  tem filtro de data: pagina do mais recente para trás até passar do início);
* contas a pagar e as posições do dia (saldos, grãos, vendas futuras): um lote no
  fim, com a janela de vencimentos calculada sobre o período inteiro.

O progresso fica num arquivo local (só matrícula e fatias concluídas, nenhum valor
nem senha). Se a execução parar, a seguinte pula o que o app já gravou sem erro.
Repetir uma fatia não duplica nada no app (chaves únicas), então a retomada é segura.
"""

from __future__ import annotations

import json
import os
from datetime import date, timedelta
from pathlib import Path

from capal.coletor import Fatia
from capal.tipos import TipoDado

TIPOS_MENSAIS = (TipoDado.EXTRATO, TipoDado.ROMANEIOS)
TIPOS_DO_FIM = (TipoDado.TITULOS_PAGAR, TipoDado.SALDOS, TipoDado.SALDO_GRAOS, TipoDado.VENDAS_FUTURAS)
# o app aceita até 120 documentos por lote; compras vai sozinho no seu lote
PAGINAS_COMPRAS_CARGA = 110


def meses(inicio: date, fim: date) -> list[tuple[date, date]]:
    """Divide [inicio, fim] em meses do calendário (o primeiro e o último podem ser parciais)."""
    if inicio > fim:
        raise ValueError("período inválido: início depois do fim")
    partes = []
    atual = inicio
    while atual <= fim:
        proximo = date(atual.year + (atual.month == 12), atual.month % 12 + 1, 1)
        ultimo = min(proximo - timedelta(days=1), fim)
        partes.append((atual, ultimo))
        atual = ultimo + timedelta(days=1)
    return partes


def plano(inicio: date, fim: date, tipos: list[TipoDado] | None = None) -> list[Fatia]:
    """Fatias da carga, na ordem em que vão ao app. ``tipos`` restringe (padrão: todos)."""
    pedidos = set(tipos or TipoDado)
    fatias: list[Fatia] = []
    mensais = tuple(t for t in TIPOS_MENSAIS if t in pedidos)
    if mensais:
        fatias += [Fatia(a, b, mensais) for a, b in meses(inicio, fim)]
    if TipoDado.COMPRAS in pedidos:
        fatias.append(Fatia(inicio, fim, (TipoDado.COMPRAS,)))
    do_fim = tuple(t for t in TIPOS_DO_FIM if t in pedidos)
    if do_fim:
        fatias.append(Fatia(inicio, fim, do_fim))
    return fatias


def pasta_padrao() -> Path:
    base = os.environ.get("LOCALAPPDATA") or str(Path.home())
    return Path(base) / "ZambiancoCapal"


class Progresso:
    """Fatias concluídas por matrícula, num JSON por início de carga.

    Mudar o início começa outro arquivo. O fim entra na chave da fatia: retomar
    noutro dia refaz só as fatias que terminam "hoje" (as de meses fechados ficam)."""

    def __init__(self, inicio: date, pasta: Path | None = None) -> None:
        self.caminho = (pasta or pasta_padrao()) / f"carga-{inicio.isoformat()}.json"
        self._dados: dict[str, list[str]] = {}
        if self.caminho.exists():
            bruto = json.loads(self.caminho.read_text(encoding="utf-8"))
            self._dados = {str(m): list(v) for m, v in (bruto.get("feitas") or {}).items()}

    def feitas(self, matricula: str) -> set[str]:
        return set(self._dados.get(matricula, []))

    def concluir(self, matricula: str, chave: str) -> None:
        lista = self._dados.setdefault(matricula, [])
        if chave not in lista:
            lista.append(chave)
        self.caminho.parent.mkdir(parents=True, exist_ok=True)
        temporario = self.caminho.with_suffix(".tmp")
        temporario.write_text(json.dumps({"versao": 1, "feitas": self._dados}, indent=1), encoding="utf-8")
        temporario.replace(self.caminho)  # troca atômica: um corte de energia não deixa JSON pela metade
