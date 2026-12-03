"""Sem esperas nos testes: a pausa entre consultas e a da nova tentativa viram nada."""

import pytest

from capal import cliente


@pytest.fixture(autouse=True)
def sem_esperas(monkeypatch):
    esperas = []
    monkeypatch.setattr(cliente, "_dormir", esperas.append)
    return esperas
