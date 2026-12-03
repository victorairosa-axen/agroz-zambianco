"""Cliente do sistema da CAPAL (aplicativo "Área do cooperado", ERP Kugel).

``ClienteCapal`` é o contrato que o coletor usa. ``ClienteKugel`` fala com a API
que o aplicativo Flutter consome em ``/kugel-web/appassociados``. A API não é
documentada: tudo aqui foi mapeado a partir de uma captura do portal e do código
do próprio aplicativo (``main.dart.js``).

Sessão: ``POST /login/`` devolve um ``token``, enviado puro (sem "Bearer") no
cabeçalho ``Authorization`` de todas as chamadas seguintes. A matrícula não vai
em nenhuma consulta — o servidor a deduz do token.
"""

import json
import os
import time
from datetime import date, datetime, timedelta
from typing import Any, Protocol

import httpx

from capal.tipos import Credencial, DocumentoBruto, TipoDado

URL_PADRAO = "https://webservice.capal.coop.br/kugel-web"
RAIZ_API = "/appassociados"
FORMATO_DATA = "%d/%m/%Y"

# Códigos que o portal envia. Outras contas (P produção, S safra, O oferta
# estruturada) e outras atividades de romaneio existem mas não foram capturadas.
EXTRATO_CONTA_MOVIMENTO = "M"
ATIVIDADE_ROMANEIOS = "A"

# Contas a pagar são consultadas por vencimento. A janela volta um ano antes do
# fim (títulos vencidos e ainda abertos) e avança um ano depois (o que vence nos
# próximos meses, base da previsão do Financeiro). O portal consulta 30 dias por
# vez; uma consulta única de 13 meses devolveu zero títulos no teste de fumaça de
# 2026-12-02 (causa a confirmar com `--esqueleto`), então a janela vai em fatias
# de 30 dias sem sobreposição.
VENCIDOS_ATRAS = timedelta(days=365)
HORIZONTE_VENCIMENTOS = timedelta(days=365)
FATIA_VENCIMENTOS = timedelta(days=30)

# Compras vêm paginadas, das mais recentes para as mais antigas, sem filtro de data.
# Se acabam as páginas permitidas antes de chegar ao início do período, o tipo vira
# erro (em vez de gravar um período incompleto sem avisar). A carga inicial usa um
# limite maior, num lote só de compras.
MAXIMO_PAGINAS_COMPRAS = 60

# São cerca de 36 consultas por matrícula: uma pausa curta entre elas, e uma nova
# tentativa em falha passageira (conexão, HTTP 429 ou 5xx). Login nunca é repetido.
PAUSA_ENTRE_CONSULTAS = 0.3
ESPERA_NOVA_TENTATIVA = 3.0
STATUS_PASSAGEIRO = {429, 500, 502, 503, 504}

_dormir = time.sleep  # trocado nos testes


class ErroCapal(Exception):  # noqa: N818
    """Falha ao falar com o sistema da CAPAL."""


class FalhaAutenticacao(ErroCapal):  # noqa: N818
    """Matrícula ou senha recusadas, ou sessão expirada."""


class SenhaRecusada(FalhaAutenticacao):  # noqa: N818
    """O login respondeu 401/403: usuário ou senha recusados. Repetir todo dia pode
    bloquear o acesso do cooperado, então a conta é pausada até a senha ser trocada."""


class ClienteCapal(Protocol):
    def autenticar(self, credencial: Credencial) -> None:
        """Abre a sessão da matrícula. Levanta ``FalhaAutenticacao`` se recusada."""

    def baixar(self, tipo: TipoDado, inicio: date, fim: date) -> list[DocumentoBruto]:
        """Baixa os documentos brutos de ``tipo`` no período, para a sessão aberta."""

    def encerrar(self) -> None:
        """Fecha a sessão e libera a conexão."""


def _data(dia: date) -> str:
    return dia.strftime(FORMATO_DATA)


def janela_de_vencimentos(inicio: date, fim: date) -> tuple[date, date]:
    """Do vencido mais antigo que interessa ao último vencimento futuro consultado."""
    return min(inicio, fim - VENCIDOS_ATRAS), fim + HORIZONTE_VENCIMENTOS


def fatias(inicio: date, fim: date, tamanho: timedelta = FATIA_VENCIMENTOS) -> list[tuple[date, date]]:
    """Divide [inicio, fim] em períodos consecutivos de até ``tamanho`` dias, sem sobreposição."""
    if inicio > fim:
        raise ValueError("período inválido: início depois do fim")
    partes = []
    atual = inicio
    while atual <= fim:
        ultimo = min(atual + tamanho - timedelta(days=1), fim)
        partes.append((atual, ultimo))
        atual = ultimo + timedelta(days=1)
    return partes


class ClienteKugel:
    """Implementação HTTP contra o servidor Kugel da CAPAL. Um cliente por matrícula."""

    def __init__(
        self,
        url_base: str | None = None,
        timeout: float = 30.0,
        transport: httpx.BaseTransport | None = None,
        maximo_paginas_compras: int = MAXIMO_PAGINAS_COMPRAS,
    ) -> None:
        self.maximo_paginas_compras = maximo_paginas_compras
        self.url_base = (url_base or os.environ.get("CAPAL_BASE_URL") or URL_PADRAO).rstrip("/")
        self._http = httpx.Client(
            base_url=self.url_base + RAIZ_API,
            timeout=timeout,
            transport=transport,
            headers={"Accept": "*/*", "Content-Type": "application/json", "Referer": self.url_base + "/"},
        )
        self._autenticado = False

    # --- sessão ---------------------------------------------------------

    def autenticar(self, credencial: Credencial) -> None:
        corpo = {"codUsuario": credencial.usuario, "senha": credencial.senha}
        resposta = self._enviar("POST", "/login/", json=corpo)
        if resposta.status_code in (401, 403):
            raise SenhaRecusada(f"matrícula {credencial.matricula}: usuário ou senha recusados pela CAPAL")
        if resposta.status_code != 200:
            raise ErroCapal(f"/login/: HTTP {resposta.status_code}")
        try:
            token = resposta.json().get("token")
        except (ValueError, AttributeError):
            token = None
        if not token:
            raise FalhaAutenticacao(f"matrícula {credencial.matricula}: login não devolveu token")
        self._http.headers["Authorization"] = str(token)
        self._autenticado = True

    def encerrar(self) -> None:
        try:
            if self._autenticado:
                self._http.post("/logout/", json=None)
        except httpx.HTTPError:
            pass  # o token expira sozinho; falha no logout não invalida a coleta
        finally:
            self._autenticado = False
            self._http.close()

    # --- consultas ------------------------------------------------------

    def baixar(self, tipo: TipoDado, inicio: date, fim: date) -> list[DocumentoBruto]:
        if not self._autenticado:
            raise ErroCapal("sessão não aberta: chame autenticar() antes de baixar()")
        match tipo:
            case TipoDado.EXTRATO:
                parametros = {"tipo": EXTRATO_CONTA_MOVIMENTO, "inicio": _data(inicio), "fim": _data(fim)}
                return [self._consultar(tipo, "/PW0006/consulta", inicio, fim, parametros)]
            case TipoDado.TITULOS_PAGAR:
                return [self._consultar_titulos(a, b) for a, b in fatias(*janela_de_vencimentos(inicio, fim))]
            case TipoDado.ROMANEIOS:
                parametros = {
                    "atividade": ATIVIDADE_ROMANEIOS,
                    "inicio": _data(inicio),
                    "fim": _data(fim),
                    "codStatusDoc": "",
                }
                return [self._consultar(tipo, "/PW0005/consulta", inicio, fim, parametros)]
            case TipoDado.COMPRAS:
                return self._baixar_compras(inicio, fim)
            # As três abaixo são a posição do dia, sem período: datadas pelo fim da janela.
            case TipoDado.SALDOS:
                return [self._consultar(tipo, "/PW0007/saldos_nova", fim, fim, None)]
            case TipoDado.SALDO_GRAOS:
                return [self._consultar(tipo, "/PW0002/estoque/consulta", fim, fim, None)]
            case TipoDado.VENDAS_FUTURAS:
                return [self._consultar(tipo, "/PW0008/saldos", fim, fim, None)]
        raise ErroCapal(f"consulta '{tipo}' não existe no cliente CAPAL")

    def _consultar_titulos(self, inicio: date, fim: date) -> DocumentoBruto:
        parametros = {"dtVencInicio": _data(inicio), "dtVencFim": _data(fim)}
        return self._consultar(TipoDado.TITULOS_PAGAR, "/PW0007/contaspag_nova", inicio, fim, parametros)

    def sondar_titulos_janela_unica(self, inicio: date, fim: date) -> DocumentoBruto:
        """Diagnóstico: a janela inteira das fatias numa consulta só (o formato antigo).

        Comparar o número de títulos das duas formas mostra se o servidor corta
        janelas longas. Não entra no lote enviado ao app."""
        if not self._autenticado:
            raise ErroCapal("sessão não aberta: chame autenticar() antes de consultar")
        return self._consultar_titulos(*janela_de_vencimentos(inicio, fim))

    def _baixar_compras(self, inicio: date, fim: date) -> list[DocumentoBruto]:
        """Percorre as páginas de compras até passar do início do período."""
        documentos = []
        for pagina in range(1, self.maximo_paginas_compras + 1):
            doc = self._consultar(TipoDado.COMPRAS, "/PW0010/consulta-paginado", inicio, fim, {"pagina": str(pagina)})
            documentos.append(doc)
            corpo = _json(doc)
            resultados = corpo.get("resultados") or []
            datas = [_ler_data(item.get("data")) for item in resultados]
            mais_antiga = min((d for d in datas if d), default=None)
            if not resultados or pagina >= int(corpo.get("paginasTotais") or 0):
                break
            if mais_antiga and mais_antiga < inicio:
                break
        else:
            raise ErroCapal(f"compras: {self.maximo_paginas_compras} páginas lidas sem chegar ao início do período")
        return documentos

    # --- transporte -----------------------------------------------------

    def _enviar(self, metodo: str, caminho: str, **kwargs: Any) -> httpx.Response:
        try:
            return self._http.request(metodo, caminho, **kwargs)
        except httpx.HTTPError as erro:
            # A mensagem não inclui a exceção original: ela pode trazer a URL com parâmetros.
            raise ErroCapal(f"{caminho}: falha de conexão ({type(erro).__name__})") from None

    def _pedir_com_nova_tentativa(self, caminho: str) -> httpx.Response:
        """GET com pausa antes e uma nova tentativa em falha passageira."""
        _dormir(PAUSA_ENTRE_CONSULTAS)
        try:
            resposta = self._enviar("GET", caminho)
        except ErroCapal:
            resposta = None
        if resposta is not None and resposta.status_code not in STATUS_PASSAGEIRO:
            return resposta
        _dormir(ESPERA_NOVA_TENTATIVA)
        return self._enviar("GET", caminho)

    def _consultar(
        self, tipo: TipoDado, caminho: str, inicio: date, fim: date, parametros: dict[str, str] | None
    ) -> DocumentoBruto:
        resposta = self._pedir_com_nova_tentativa(caminho + _consulta(parametros))
        if resposta.status_code in (401, 403):
            raise FalhaAutenticacao(f"{caminho}: sessão recusada (HTTP {resposta.status_code})")
        if resposta.status_code != 200:
            raise ErroCapal(f"{caminho}: HTTP {resposta.status_code}")
        content_type = resposta.headers.get("content-type", "")
        if "json" not in content_type.lower():
            raise ErroCapal(f"{caminho}: resposta não é JSON ({content_type or 'sem tipo'})")
        origem = RAIZ_API + caminho
        if parametros and "pagina" in parametros:
            origem += f"?pagina={parametros['pagina']}"
        return DocumentoBruto(
            tipo=tipo, inicio=inicio, fim=fim, conteudo=resposta.content, content_type=content_type, origem=origem
        )


def _consulta(parametros: dict[str, str] | None) -> str:
    """Query string como o portal envia: datas com barras literais, sem codificar.

    Os valores são sempre datas, códigos de uma letra ou números de página.
    """
    if not parametros:
        return ""
    return "?" + "&".join(f"{chave}={valor}" for chave, valor in parametros.items())


def _json(doc: DocumentoBruto) -> dict:
    try:
        corpo = json.loads(doc.conteudo)
    except ValueError:
        return {}
    return corpo if isinstance(corpo, dict) else {}


def _ler_data(texto: Any) -> date | None:
    try:
        return datetime.strptime(str(texto), FORMATO_DATA).date()
    except ValueError:
        return None
