"""Conversa do coletor com o app (Agro ERP no Lovable).

Rotas, todas com o cabeçalho ``x-capal-token`` (secret ``CAPAL_SYNC_TOKEN``):

* ``GET  /api/capal/coletor/contas`` — contas cadastradas em Ajustes, com a senha
  **cifrada** (só esta máquina abre);
* ``POST /api/capal/coletor/teste`` — resultado do "Testar acesso";
* ``POST /api/capal/sincronizar`` — lote de uma matrícula (ver ``lote.py``).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import httpx

from capal.cofre import decifrar
from capal.tipos import Credencial


class ErroApp(Exception):  # noqa: N818
    """O app recusou ou não respondeu."""


@dataclass(frozen=True)
class ContaApp:
    matricula: str
    usuario: str
    ativa: bool
    teste_solicitado: bool
    senha_cifrada: str | None = field(default=None, repr=False)


class ClienteApp:
    def __init__(self, url: str, token: str, timeout: float = 120.0, transport: httpx.BaseTransport | None = None):
        if not url:
            raise ErroApp("endereço do app não configurado (ERP_URL)")
        if not token:
            raise ErroApp("token do coletor não configurado (CAPAL_SYNC_TOKEN)")
        self._http = httpx.Client(
            base_url=url.rstrip("/"),
            timeout=timeout,
            transport=transport,
            headers={"x-capal-token": token, "Content-Type": "application/json"},
        )

    def _pedir(self, metodo: str, caminho: str, corpo: Any = None) -> Any:
        try:
            r = self._http.request(metodo, caminho, json=corpo)
        except httpx.HTTPError as e:
            raise ErroApp(f"sem conexão com o app ({type(e).__name__})") from None
        if r.status_code >= 400:
            try:
                detalhe = r.json().get("detail")
            except ValueError:
                detalhe = None
            raise ErroApp(f"{caminho}: HTTP {r.status_code}{' — ' + str(detalhe) if detalhe else ''}")
        return r.json() if r.content else None

    def contas(self) -> list[ContaApp]:
        dados = self._pedir("GET", "/api/capal/coletor/contas") or {}
        return [
            ContaApp(
                matricula=str(c["matricula"]),
                usuario=str(c.get("usuario") or c["matricula"]),
                ativa=bool(c.get("ativa")),
                teste_solicitado=bool(c.get("teste_solicitado_em")),
                senha_cifrada=c.get("senha_cifrada"),
            )
            for c in dados.get("contas", [])
        ]

    def enviar_lote(self, lote: dict[str, Any]) -> dict[str, Any]:
        return self._pedir("POST", "/api/capal/sincronizar", lote) or {}

    def registrar_teste(self, matricula: str, ok: bool, erro: str | None) -> None:
        self._pedir("POST", "/api/capal/coletor/teste", {"matricula": matricula, "ok": ok, "erro": erro})

    def fechar(self) -> None:
        self._http.close()


def credenciais_das_contas(contas: list[ContaApp], privada: Any, matriculas: list[str] | None = None):
    """Abre as senhas das contas pedidas. Devolve (credenciais, erros por matrícula)."""
    credenciais: list[Credencial] = []
    erros: dict[str, str] = {}
    for conta in contas:
        if matriculas and conta.matricula not in matriculas:
            continue
        if not conta.senha_cifrada:
            erros[conta.matricula] = "sem senha cadastrada em Ajustes › Contas CAPAL"
            continue
        try:
            senha = decifrar(privada, conta.matricula, conta.senha_cifrada)
        except Exception as e:  # SenhaIlegivel ou chave quebrada: só esta matrícula
            erros[conta.matricula] = str(e)
            continue
        credenciais.append(Credencial(matricula=conta.matricula, usuario=conta.usuario, senha=senha))
    return credenciais, erros
