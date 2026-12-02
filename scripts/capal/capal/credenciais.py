"""Leitura das credenciais CAPAL a partir do ambiente.

O caminho normal são as contas cadastradas em Ajustes › Contas CAPAL, buscadas no app
(senha cifrada, decifrada só nesta máquina: capal/cofre.py).
Esta variável existe para testar o coletor sem o banco::

    CAPAL_CREDENCIAIS='{"8060": {"usuario": "8060", "senha": "..."}, "42": {"senha": "..."}}'

``usuario`` é opcional e assume a própria matrícula.
"""

import json
import os
from collections.abc import Mapping

from capal.tipos import Credencial

VARIAVEL = "CAPAL_CREDENCIAIS"


def carregar_credenciais(env: Mapping[str, str] | None = None, matriculas: list[str] | None = None) -> list[Credencial]:
    """Devolve as credenciais configuradas, opcionalmente filtradas por matrícula."""
    bruto = (env if env is not None else os.environ).get(VARIAVEL, "").strip()
    if not bruto:
        raise ValueError(f"{VARIAVEL} não configurada: informe um JSON com a senha de cada matrícula")
    try:
        dados = json.loads(bruto)
    except json.JSONDecodeError:
        # A mensagem não reproduz o conteúdo: ele contém senhas.
        raise ValueError(f"{VARIAVEL} não é um JSON válido") from None
    if not isinstance(dados, dict) or not dados:
        raise ValueError(f"{VARIAVEL} deve ser um objeto JSON com ao menos uma matrícula")

    credenciais = []
    for matricula, acesso in dados.items():
        if not isinstance(acesso, dict) or not acesso.get("senha"):
            raise ValueError(f"{VARIAVEL}: matrícula {matricula} sem senha")
        credenciais.append(
            Credencial(
                matricula=str(matricula),
                usuario=str(acesso.get("usuario") or matricula),
                senha=str(acesso["senha"]),
            )
        )

    if matriculas:
        ausentes = sorted(set(matriculas) - {c.matricula for c in credenciais})
        if ausentes:
            raise ValueError(f"{VARIAVEL}: sem credencial para a(s) matrícula(s) {', '.join(ausentes)}")
        credenciais = [c for c in credenciais if c.matricula in matriculas]
    return credenciais
