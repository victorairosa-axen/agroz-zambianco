"""Orquestra a coleta CAPAL: uma sessão por matrícula, um download por tipo de dado.

A falha de uma matrícula (ou de um tipo de dado) não interrompe as demais. Cada
matrícula vira um lote enviado ao app; sem ``enviar`` (teste de fumaça), o lote
só é montado e conferido aqui.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from typing import Any

from capal.cliente import ClienteCapal, SenhaRecusada
from capal.lote import montar_lote, resumo_sem_valores
from capal.tipos import Credencial, DocumentoBruto, TipoDado

logger = logging.getLogger(__name__)

CONCLUIDA = "concluida"
PARCIAL = "parcial"
FALHA = "falha"


@dataclass
class ResultadoMatricula:
    matricula: str
    status: str = CONCLUIDA
    erro: str | None = None
    erros_por_tipo: dict[str, str] = field(default_factory=dict)
    conferencia: str = ""
    senha_recusada: bool = False
    resposta_app: dict[str, Any] | None = None
    erro_envio: str | None = None
    # só com guardar_documentos (diagnóstico --esqueleto): ficam na memória, não vão ao app
    documentos: list[DocumentoBruto] = field(default_factory=list)
    sondas: list[DocumentoBruto] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return self.status == CONCLUIDA and not self.erro_envio


def descrever(erro: Exception, credencial: Credencial) -> str:
    """Mensagem de erro para log e para o app, sem jamais carregar a senha."""
    texto = f"{type(erro).__name__}: {erro}"
    return texto.replace(credencial.senha, "***") if credencial.senha else texto


# Consulta extra de diagnóstico, feita na mesma sessão; o resultado não entra no lote.
Sonda = Callable[[ClienteCapal, date, date], list[DocumentoBruto]]


def _agora() -> datetime:
    return datetime.now(UTC)


def coletar(
    credenciais: list[Credencial],
    criar_cliente: Callable[[], ClienteCapal],
    tipos: list[TipoDado],
    inicio: date,
    fim: date,
    enviar: Callable[[dict[str, Any]], dict[str, Any]] | None = None,
    agora: Callable[[], datetime] = _agora,
    guardar_documentos: bool = False,
    sonda: Sonda | None = None,
    inicios: dict[str, date] | None = None,
) -> list[ResultadoMatricula]:
    """``inicios`` antecipa o início de uma matrícula (ex.: desde a última coleta boa)."""
    if inicio > fim:
        raise ValueError("período inválido: início depois do fim")
    return [
        _coletar_matricula(
            c,
            criar_cliente,
            tipos,
            min(inicio, (inicios or {}).get(c.matricula, inicio)),
            fim,
            enviar,
            agora,
            guardar_documentos,
            sonda,
        )
        for c in credenciais
    ]


def _coletar_matricula(
    credencial: Credencial,
    criar_cliente: Callable[[], ClienteCapal],
    tipos: list[TipoDado],
    inicio: date,
    fim: date,
    enviar: Callable[[dict[str, Any]], dict[str, Any]] | None,
    agora: Callable[[], datetime],
    guardar_documentos: bool = False,
    sonda: Sonda | None = None,
) -> ResultadoMatricula:
    resultado = ResultadoMatricula(matricula=credencial.matricula)
    iniciada = agora()
    documentos: list[DocumentoBruto] = []
    cliente = criar_cliente()
    try:
        try:
            cliente.autenticar(credencial)
        except Exception as erro:  # falha de login encerra só esta matrícula
            resultado.status = FALHA
            resultado.erro = descrever(erro, credencial)
            resultado.senha_recusada = isinstance(erro, SenhaRecusada)
            logger.error("CAPAL %s: login falhou — %s", credencial.matricula, resultado.erro)
        else:
            _baixar_tipos(cliente, credencial, tipos, inicio, fim, resultado, documentos)
            if sonda is not None:
                try:
                    resultado.sondas = sonda(cliente, inicio, fim)
                except Exception as erro:  # diagnóstico não muda o resultado da coleta
                    logger.warning("CAPAL %s: sonda falhou — %s", credencial.matricula, descrever(erro, credencial))
    finally:
        try:
            cliente.encerrar()
        except Exception:  # noqa: BLE001 — logout é opcional
            pass

    _fechar_lote(credencial, tipos, inicio, fim, iniciada, agora, documentos, resultado, enviar)
    if guardar_documentos:
        resultado.documentos = documentos
    return resultado


def _baixar_tipos(
    cliente: ClienteCapal,
    credencial: Credencial,
    tipos: list[TipoDado],
    inicio: date,
    fim: date,
    resultado: ResultadoMatricula,
    documentos: list[DocumentoBruto],
) -> None:
    for tipo in tipos:
        try:
            documentos.extend(cliente.baixar(tipo, inicio, fim))
        except Exception as erro:  # um tipo com erro não derruba os outros
            resultado.erros_por_tipo[str(tipo)] = descrever(erro, credencial)
            logger.error("CAPAL %s: %s falhou — %s", credencial.matricula, tipo, resultado.erros_por_tipo[str(tipo)])
    if resultado.erros_por_tipo:
        resultado.status = FALHA if len(resultado.erros_por_tipo) == len(tipos) else PARCIAL


def _fechar_lote(
    credencial: Credencial,
    tipos: list[TipoDado],
    inicio: date,
    fim: date,
    iniciada: datetime,
    agora: Callable[[], datetime],
    documentos: list[DocumentoBruto],
    resultado: ResultadoMatricula,
    enviar: Callable[[dict[str, Any]], dict[str, Any]] | None,
) -> None:
    """Monta o lote, confere sem valores e envia ao app (se ``enviar``)."""
    lote = montar_lote(
        matricula=credencial.matricula,
        inicio=inicio,
        fim=fim,
        iniciada_em=iniciada,
        concluida_em=agora(),
        status=resultado.status,
        tipos=tipos,
        documentos=documentos,
        erro=resultado.erro,
        erros_por_tipo=resultado.erros_por_tipo,
        senha_recusada=resultado.senha_recusada,
    )
    resultado.status = lote["coleta"]["status"]
    resultado.erros_por_tipo = lote["coleta"]["erros_por_tipo"]
    resultado.conferencia = resumo_sem_valores(lote)
    if enviar is not None:
        try:
            resultado.resposta_app = enviar(lote)
        except Exception as erro:  # o app fora do ar não apaga o que foi coletado do log
            resultado.erro_envio = descrever(erro, credencial)
            logger.error("CAPAL %s: envio ao app falhou — %s", credencial.matricula, resultado.erro_envio)


@dataclass(frozen=True)
class Fatia:
    """Um pedaço da carga: um período e os tipos consultados nele (vira um lote)."""

    inicio: date
    fim: date
    tipos: tuple[TipoDado, ...]

    @property
    def chave(self) -> str:
        return f"{self.inicio.isoformat()}..{self.fim.isoformat()}:{'+'.join(str(t) for t in self.tipos)}"


@dataclass
class ResultadoFatia:
    fatia: Fatia
    resultado: ResultadoMatricula


def coletar_em_fatias(
    credencial: Credencial,
    criar_cliente: Callable[[], ClienteCapal],
    fatias: list[Fatia],
    enviar: Callable[[dict[str, Any]], dict[str, Any]] | None,
    feitas: set[str],
    ao_concluir: Callable[[str], None],
    agora: Callable[[], datetime] = _agora,
) -> list[ResultadoFatia]:
    """Carga longa de uma matrícula: um login, um lote por fatia, em ordem.

    Pula as fatias já feitas (retomada). Uma fatia só conta como feita quando veio
    completa e o app gravou o lote sem erro (status ``concluida`` na resposta); aí
    ``ao_concluir(chave)`` registra o progresso. Sem ``enviar`` nada é registrado.
    Na primeira fatia que falha, a matrícula para: a próxima execução retoma dali.
    Senha recusada encerra sem repetir o login e avisa o app (que pausa a conta).
    """
    pendentes = [f for f in fatias if f.chave not in feitas]
    if not pendentes:
        return []
    resultados: list[ResultadoFatia] = []
    cliente = criar_cliente()
    try:
        try:
            cliente.autenticar(credencial)
        except Exception as erro:
            primeira = pendentes[0]
            r = ResultadoMatricula(matricula=credencial.matricula, status=FALHA, erro=descrever(erro, credencial))
            r.senha_recusada = isinstance(erro, SenhaRecusada)
            logger.error("CAPAL %s: login falhou — %s", credencial.matricula, r.erro)
            _fechar_lote(credencial, list(primeira.tipos), primeira.inicio, primeira.fim, agora(), agora, [], r, enviar)
            return [ResultadoFatia(primeira, r)]
        for fatia in pendentes:
            r = ResultadoMatricula(matricula=credencial.matricula)
            iniciada = agora()
            documentos: list[DocumentoBruto] = []
            _baixar_tipos(cliente, credencial, list(fatia.tipos), fatia.inicio, fatia.fim, r, documentos)
            _fechar_lote(credencial, list(fatia.tipos), fatia.inicio, fatia.fim, iniciada, agora, documentos, r, enviar)
            resultados.append(ResultadoFatia(fatia, r))
            if not r.ok:
                break
            if enviar is not None:
                # o app também precisa ter gravado tudo (sem erro do lado dele)
                if (r.resposta_app or {}).get("status") != CONCLUIDA:
                    break
                ao_concluir(fatia.chave)
    finally:
        try:
            cliente.encerrar()
        except Exception:  # noqa: BLE001 — logout é opcional
            pass
    return resultados


def verificar_acesso(credencial: Credencial, criar_cliente: Callable[[], ClienteCapal]) -> tuple[bool, str | None]:
    """Login e logout, sem baixar nada. Devolve (ok, erro sem senha)."""
    cliente = criar_cliente()
    try:
        cliente.autenticar(credencial)
        return True, None
    except Exception as erro:
        return False, descrever(erro, credencial)
    finally:
        try:
            cliente.encerrar()
        except Exception:  # noqa: BLE001
            pass
