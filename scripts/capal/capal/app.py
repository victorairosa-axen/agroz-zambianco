"""Conversa do coletor com o app (Agro ERP no Lovable).

Rotas, todas com o cabeçalho ``x-capal-token`` (secret ``CAPAL_SYNC_TOKEN``):

* ``GET  /api/capal/coletor/contas`` — contas cadastradas em Ajustes, com a senha
  **cifrada** (só esta máquina abre);
* ``POST /api/capal/coletor/teste`` — resultado do "Testar acesso";
* ``POST /api/capal/sincronizar`` — lote de uma matrícula (ver ``lote.py``).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from typing import Any
from urllib.parse import urlparse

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
    # a CAPAL recusou a senha: o coletor não tenta de novo até trocar a senha ou o Testar passar
    pausada_por_login_em: str | None = None
    # dia da última coleta concluída ou parcial (a janela da rotina começa nele)
    ultima_boa_em: date | None = None


class ClienteApp:
    def __init__(self, url: str, token: str, timeout: float = 120.0, transport: httpx.BaseTransport | None = None):
        if not url:
            raise ErroApp("endereço do app não configurado (ERP_URL)")
        partes = urlparse(url)
        local = partes.hostname in ("localhost", "127.0.0.1")
        if partes.scheme != "https" and not (local and partes.scheme == "http"):
            raise ErroApp("ERP_URL precisa começar com https:// (o token vai no cabeçalho)")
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
                pausada_por_login_em=c.get("pausada_por_login_em"),
                ultima_boa_em=_dia(c.get("ultima_boa_em")),
            )
            for c in dados.get("contas", [])
        ]

    def enviar_lote(self, lote: dict[str, Any]) -> dict[str, Any]:
        return self._pedir("POST", "/api/capal/sincronizar", lote) or {}

    def registrar_teste(self, matricula: str, ok: bool, erro: str | None) -> None:
        self._pedir("POST", "/api/capal/coletor/teste", {"matricula": matricula, "ok": ok, "erro": erro})

    def fechar(self) -> None:
        self._http.close()


def _dia(valor: Any) -> date | None:
    try:
        return date.fromisoformat(str(valor)[:10]) if valor else None
    except ValueError:
        return None


def credenciais_das_contas(
    contas: list[ContaApp],
    privada: Any,
    matriculas: list[str] | None = None,
    pular_pausadas: bool = True,
):
    """Abre as senhas das contas pedidas. Devolve (credenciais, erros por matrícula).

    Conta pausada por senha recusada fica de fora da coleta (vira erro, a rotina avisa);
    o "Testar acesso" usa ``pular_pausadas=False``, porque é pedido explícito."""
    credenciais: list[Credencial] = []
    erros: dict[str, str] = {}
    for conta in contas:
        if matriculas and conta.matricula not in matriculas:
            continue
        if pular_pausadas and conta.pausada_por_login_em:
            erros[conta.matricula] = (
                f"pausada: a CAPAL recusou a senha em {conta.pausada_por_login_em[:10]}; "
                "digite a senha de novo em Ajustes › Contas CAPAL ou use Testar acesso"
            )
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
