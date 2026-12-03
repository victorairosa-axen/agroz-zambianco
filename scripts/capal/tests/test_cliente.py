"""Testes do cliente Kugel e dos leitores, com respostas no formato real da API
da CAPAL (valores fictícios)."""

import json
from datetime import date, datetime, timedelta
from decimal import Decimal

import httpx
import pytest

from capal.cliente import ClienteKugel, ErroCapal, FalhaAutenticacao, fatias, janela_de_vencimentos
from capal.coletor import CONCLUIDA, FALHA, coletar
from capal.extrato import ler_extrato
from capal.tipos import Credencial, TipoDado
from capal.titulos import ler_contas_pagar

INICIO, FIM = date(2026, 10, 24), date(2026, 11, 23)
TOKEN, SENHA = "tok-abc123", "s3nh4-secreta"
CREDENCIAL = Credencial(matricula="1234", usuario="1234", senha=SENHA)
RAIZ = "/kugel-web/appassociados"

EXTRATO = [
    {
        "dataSeqCronol": "24/10/2026",
        "numSeq": 0,
        "flDebCre": " ",
        "dsHistoricoVariavel": "SALDO INICIAL - MOV.",
        "nrDocumento": "0",
        "vrCredito": None,
        "vrDebito": None,
        "vrSaldo": 1000.0,
    },
    {
        "dataSeqCronol": "30/10/2026",
        "numSeq": 4521,
        "flDebCre": "D",
        "dsHistoricoVariavel": "NF. FAT. LOJA AGROPECUARIA",
        "nrDocumento": "NFE123456",
        "vrCredito": None,
        "vrDebito": 250.5,
        "vrSaldo": 749.5,
    },
    {
        "dataSeqCronol": "10/11/2026",
        "numSeq": 12,
        "flDebCre": "C",
        "dsHistoricoVariavel": "LIQ. FIX. SOJA ",
        "nrDocumento": "CT9988",
        "vrCredito": 5000.0,
        "vrDebito": None,
        "vrSaldo": 5749.5,
    },
    {
        "dataSeqCronol": "23/11/2026",
        "numSeq": 0,
        "flDebCre": " ",
        "dsHistoricoVariavel": "SALDO FINAL - MOV.",
        "nrDocumento": "0",
        "vrCredito": None,
        "vrDebito": None,
        "vrSaldo": 5749.5,
    },
]
VAZIO = {
    "grupo": None,
    "tipo": None,
    "numDoc": None,
    "portador": None,
    "dtEmissao": None,
    "dtVenc": None,
    "valorPago": None,
    "dtUltPagto": None,
}
CONTAS_PAGAR = [
    {
        "grupo": 1,
        "tipo": 15,
        "descrTipo": "OLEO DIESEL - PROD.AGRO-PEC.",
        "numDoc": "12345-01",
        "portador": 99,
        "dtEmissao": "05/11/2026",
        "dtVenc": "05/12/2026",
        "valorTitulo": 800.0,
        "valorPago": 0.0,
        "dtUltPagto": None,
        "valPendente": 800.0,
    },
    {**VAZIO, "descrTipo": "TOTAL DO DIA 05/12/2026", "valorTitulo": 800.0, "valPendente": 800.0},
    {
        "grupo": 1,
        "tipo": 198,
        "descrTipo": "LOJA AGROPECUARIA  - ITEM 115",
        "numDoc": "678901-02",
        "portador": 1001,
        "dtEmissao": "10/11/2026",
        "dtVenc": "11/12/2026",
        "valorTitulo": 1500.5,
        "valorPago": 500.0,
        "dtUltPagto": None,
        "valPendente": 1000.5,
    },
    {**VAZIO, "descrTipo": "TOTAL DO DIA 11/12/2026", "valorTitulo": 1500.5, "valPendente": 1000.5},
    {**VAZIO, "descrTipo": "TOTAL", "valorTitulo": 2300.5, "valPendente": 1800.5},
]


def _contas_da_fatia(pedido: httpx.Request) -> httpx.Response:
    """Como o servidor: só os títulos com vencimento na fatia pedida, mais a linha TOTAL
    (que vem também na fatia sem título, como no esqueleto de 02/12/2026)."""
    ler = lambda chave: datetime.strptime(pedido.url.params[chave], "%d/%m/%Y").date()  # noqa: E731
    de, ate = ler("dtVencInicio"), ler("dtVencFim")
    titulos = [
        t for t in CONTAS_PAGAR if t["numDoc"] and de <= datetime.strptime(t["dtVenc"], "%d/%m/%Y").date() <= ate
    ]
    total = {**VAZIO, "descrTipo": "TOTAL", "valPendente": sum(t["valPendente"] for t in titulos)}
    return httpx.Response(200, json=[*titulos, total])


def _servidor(rotas: dict | None = None, *, login=None):
    """Servidor falso: valida o token em toda consulta e responde pelas rotas dadas."""
    pedidos: list[httpx.Request] = []
    rotas = rotas or {}

    def tratar(pedido: httpx.Request) -> httpx.Response:
        pedidos.append(pedido)
        caminho = pedido.url.path.removeprefix(RAIZ)
        if caminho == "/login/":
            return login or httpx.Response(200, json={"token": TOKEN, "usuario": {"codUsuario": 1234}})
        if pedido.headers.get("Authorization") != TOKEN:
            return httpx.Response(401, text="token inválido")
        if caminho == "/logout/":
            return httpx.Response(200, json={})
        resposta = rotas.get(caminho, httpx.Response(200, json=[]))
        return resposta(pedido) if callable(resposta) else resposta

    return httpx.MockTransport(tratar), pedidos


def _cliente(rotas=None):
    transporte, pedidos = _servidor(rotas)
    cliente = ClienteKugel(transport=transporte)
    cliente.autenticar(CREDENCIAL)
    return cliente, pedidos


def _consultas(pedidos):
    return [p for p in pedidos if not p.url.path.endswith(("/login/", "/logout/"))]


# --- sessão -----------------------------------------------------------------


def test_login_envia_matricula_e_senha_e_usa_o_token_puro_nas_consultas():
    cliente, pedidos = _cliente()
    cliente.baixar(TipoDado.SALDO_GRAOS, INICIO, FIM)

    login, consulta = pedidos
    assert (login.method, login.url.path) == ("POST", f"{RAIZ}/login/")
    assert json.loads(login.content) == {"codUsuario": "1234", "senha": SENHA}
    assert "Authorization" not in login.headers
    assert consulta.headers["Authorization"] == TOKEN
    assert consulta.headers["Content-Type"] == "application/json"


@pytest.mark.parametrize(
    ("resposta", "erro"),
    [
        (httpx.Response(401, text="Usuário/senha inválido!"), FalhaAutenticacao),
        (httpx.Response(200, json={"usuario": {}}), FalhaAutenticacao),
        (httpx.Response(200, text="<html>manutenção</html>"), FalhaAutenticacao),
        (httpx.Response(503), ErroCapal),
    ],
)
def test_login_recusado_ou_sem_token_nao_abre_sessao(resposta, erro):
    transporte, _ = _servidor(login=resposta)
    cliente = ClienteKugel(transport=transporte)

    with pytest.raises(erro) as falha:
        cliente.autenticar(CREDENCIAL)

    assert SENHA not in str(falha.value)
    with pytest.raises(ErroCapal, match="sessão não aberta"):
        cliente.baixar(TipoDado.EXTRATO, INICIO, FIM)


def test_encerrar_faz_logout_com_o_token_e_tolera_falha():
    cliente, pedidos = _cliente()
    cliente.encerrar()

    assert (pedidos[-1].method, pedidos[-1].url.path) == ("POST", f"{RAIZ}/logout/")
    assert pedidos[-1].headers["Authorization"] == TOKEN

    def cair(pedido):
        if pedido.url.path.endswith("/logout/"):
            raise httpx.ConnectError("reset")
        return httpx.Response(200, json={"token": TOKEN})

    outro = ClienteKugel(transport=httpx.MockTransport(cair))
    outro.autenticar(CREDENCIAL)
    outro.encerrar()  # não levanta


# --- consultas --------------------------------------------------------------


def test_extrato_consulta_a_conta_movimento_com_datas_no_formato_brasileiro():
    cliente, pedidos = _cliente({"/PW0006/consulta": httpx.Response(200, json=EXTRATO)})

    (doc,) = cliente.baixar(TipoDado.EXTRATO, INICIO, FIM)

    (pedido,) = _consultas(pedidos)
    assert (pedido.method, pedido.url.path) == ("GET", f"{RAIZ}/PW0006/consulta")
    assert dict(pedido.url.params) == {"tipo": "M", "inicio": "24/10/2026", "fim": "23/11/2026"}
    assert pedido.url.query == b"tipo=M&inicio=24/10/2026&fim=23/11/2026"  # barras literais, como o portal
    assert (doc.tipo, doc.inicio, doc.fim) == (TipoDado.EXTRATO, INICIO, FIM)
    assert json.loads(doc.conteudo) == EXTRATO
    assert doc.origem == "/appassociados/PW0006/consulta"


def test_contas_a_pagar_vao_em_fatias_de_30_dias_de_um_ano_atras_a_um_ano_a_frente():
    cliente, pedidos = _cliente({"/PW0007/contaspag_nova": httpx.Response(200, json=[])})

    docs = cliente.baixar(TipoDado.TITULOS_PAGAR, INICIO, FIM)

    consultas = _consultas(pedidos)
    assert len(consultas) == len(docs) == 25  # 731 dias em fatias de 30
    assert dict(consultas[0].url.params) == {"dtVencInicio": "23/11/2025", "dtVencFim": "22/12/2025"}
    assert dict(consultas[-1].url.params) == {"dtVencInicio": "13/11/2027", "dtVencFim": "23/11/2027"}
    assert consultas[0].url.query == b"dtVencInicio=23/11/2025&dtVencFim=22/12/2025"
    for anterior, seguinte in zip(docs, docs[1:], strict=False):
        assert seguinte.inicio == anterior.fim + timedelta(days=1)  # sem buraco nem sobreposição
    assert all((d.fim - d.inicio).days < 30 for d in docs)


def test_janela_de_vencimentos_respeita_inicio_mais_antigo():
    assert janela_de_vencimentos(date(2025, 1, 1), FIM) == (date(2025, 1, 1), date(2027, 11, 23))
    assert fatias(date(2026, 1, 1), date(2026, 1, 1)) == [(date(2026, 1, 1), date(2026, 1, 1))]
    with pytest.raises(ValueError):
        fatias(FIM, INICIO)


def test_sonda_consulta_a_janela_inteira_numa_vez_so():
    cliente, pedidos = _cliente({"/PW0007/contaspag_nova": httpx.Response(200, json=[])})

    doc = cliente.sondar_titulos_janela_unica(INICIO, FIM)

    (pedido,) = _consultas(pedidos)
    assert dict(pedido.url.params) == {"dtVencInicio": "23/11/2025", "dtVencFim": "23/11/2027"}
    assert (doc.inicio, doc.fim) == (date(2025, 11, 23), date(2027, 11, 23))


def test_romaneios_consultam_o_periodo_com_os_parametros_do_portal():
    cliente, pedidos = _cliente()

    cliente.baixar(TipoDado.ROMANEIOS, INICIO, FIM)

    (pedido,) = _consultas(pedidos)
    assert pedido.url.path == f"{RAIZ}/PW0005/consulta"
    assert dict(pedido.url.params) == {
        "atividade": "A",
        "inicio": "24/10/2026",
        "fim": "23/11/2026",
        "codStatusDoc": "",
    }


@pytest.mark.parametrize(
    ("tipo", "caminho"),
    [
        (TipoDado.SALDOS, "/PW0007/saldos_nova"),
        (TipoDado.SALDO_GRAOS, "/PW0002/estoque/consulta"),
        (TipoDado.VENDAS_FUTURAS, "/PW0008/saldos"),
    ],
)
def test_posicoes_do_dia_nao_levam_periodo_e_sao_datadas_pelo_fim(tipo, caminho):
    cliente, pedidos = _cliente()

    (doc,) = cliente.baixar(tipo, INICIO, FIM)

    (pedido,) = _consultas(pedidos)
    assert pedido.url.path == RAIZ + caminho
    assert not pedido.url.query
    assert (doc.inicio, doc.fim) == (FIM, FIM)


def _pagina_de_compras(datas_por_pagina, total):
    def responder(pedido):
        n = int(pedido.url.params["pagina"])
        itens = [{"data": d, "numNf": 1, "valor": 10.0} for d in datas_por_pagina.get(n, [])]
        return httpx.Response(200, json={"pagina": n, "resultados": itens, "paginasTotais": total})

    return responder


def test_compras_param_na_pagina_que_passa_do_inicio_do_periodo():
    paginas = {1: ["23/11/2026", "20/11/2026"], 2: ["30/10/2026", "20/10/2026"], 3: ["01/10/2026"]}
    cliente, pedidos = _cliente({"/PW0010/consulta-paginado": _pagina_de_compras(paginas, total=36)})

    docs = cliente.baixar(TipoDado.COMPRAS, INICIO, FIM)

    assert [p.url.params["pagina"] for p in _consultas(pedidos)] == ["1", "2"]
    assert [d.origem for d in docs] == [
        "/appassociados/PW0010/consulta-paginado?pagina=1",
        "/appassociados/PW0010/consulta-paginado?pagina=2",
    ]


def test_compras_param_na_ultima_pagina_e_em_pagina_vazia():
    recentes = {1: ["23/11/2026"], 2: ["22/11/2026"]}
    cliente, pedidos = _cliente({"/PW0010/consulta-paginado": _pagina_de_compras(recentes, total=2)})
    assert len(cliente.baixar(TipoDado.COMPRAS, INICIO, FIM)) == 2

    vazio, pedidos = _cliente({"/PW0010/consulta-paginado": _pagina_de_compras({}, total=0)})
    assert len(vazio.baixar(TipoDado.COMPRAS, INICIO, FIM)) == 1
    assert len(_consultas(pedidos)) == 1


@pytest.mark.parametrize(
    ("resposta", "erro"),
    [
        (httpx.Response(401), FalhaAutenticacao),
        (httpx.Response(403), FalhaAutenticacao),
        (httpx.Response(200, html="<html>erro</html>"), ErroCapal),
        (httpx.Response(503), ErroCapal),
    ],
)
def test_respostas_que_nao_sao_dados_viram_erro(resposta, erro):
    cliente, _ = _cliente({"/PW0006/consulta": resposta})

    with pytest.raises(erro):
        cliente.baixar(TipoDado.EXTRATO, INICIO, FIM)


def test_falha_de_rede_vira_erro_capal_sem_expor_a_url():
    def cair(pedido):
        raise httpx.ConnectError("connection reset em https://x/login?senha=abc")

    cliente = ClienteKugel(transport=httpx.MockTransport(cair))

    with pytest.raises(ErroCapal, match="falha de conexão") as falha:
        cliente.autenticar(CREDENCIAL)
    assert "senha=abc" not in str(falha.value)


def test_coleta_completa_de_todos_os_tipos_contra_o_servidor_falso():
    rotas = {
        "/PW0006/consulta": httpx.Response(200, json=EXTRATO),
        "/PW0007/contaspag_nova": _contas_da_fatia,
        "/PW0010/consulta-paginado": _pagina_de_compras({1: ["23/11/2026"]}, total=1),
    }
    transporte, pedidos = _servidor(rotas)
    enviados = []

    (r,) = coletar(
        [CREDENCIAL],
        lambda: ClienteKugel(transport=transporte),
        list(TipoDado),
        INICIO,
        FIM,
        enviar=lambda lote: enviados.append(lote) or {"novos": {}},
    )

    assert (r.status, r.erros_por_tipo, r.ok) == (CONCLUIDA, {}, True)
    assert pedidos[-1].url.path.endswith("/logout/")
    (lote,) = enviados
    assert len(lote["documentos"]) == len(TipoDado) - 1 + 25  # contas a pagar em 25 fatias
    assert len(lote["extrato"]["lancamentos"]) == 2 and lote["extrato"]["saldo_confere"]
    titulos = lote["titulos_pagar"]
    assert len(titulos["titulos"]) == 2 and titulos["total_confere"]
    assert (titulos["inicio"], titulos["fim"], titulos["total_informado"]) == ("2025-11-23", "2027-11-23", "1800.50")
    assert SENHA not in json.dumps(lote)

    negado, _ = _servidor(login=httpx.Response(401, text="Usuário/senha inválido!"))
    (falha,) = coletar([CREDENCIAL], lambda: ClienteKugel(transport=negado), list(TipoDado), INICIO, FIM)
    assert falha.status == FALHA
    assert SENHA not in falha.erro


# --- leitores ---------------------------------------------------------------


def test_extrato_separa_saldos_e_lancamentos():
    extrato = ler_extrato(json.dumps(EXTRATO).encode())

    assert (extrato.saldo_inicial, extrato.saldo_final) == (Decimal("1000.00"), Decimal("5749.50"))
    saida, entrada = extrato.lancamentos
    assert (saida.data, saida.sequencia, saida.tipo, saida.valor) == (
        date(2026, 10, 30),
        4521,
        "saida",
        Decimal("250.50"),
    )
    assert (saida.documento, saida.saldo) == ("NFE123456", Decimal("749.50"))
    assert (entrada.tipo, entrada.valor, entrada.historico) == ("entrada", Decimal("5000.00"), "LIQ. FIX. SOJA")
    assert entrada.chave == (date(2026, 11, 10), 12)
    assert extrato.saldo_confere


def test_extrato_com_saldo_que_nao_fecha_e_sinalizado():
    adulterado = [dict(linha) for linha in EXTRATO]
    adulterado[2]["vrCredito"] = 4000.0

    assert not ler_extrato(adulterado).saldo_confere


def test_extrato_vazio_e_formato_inesperado():
    vazio = ler_extrato(b"[]")
    assert (vazio.lancamentos, vazio.saldo_inicial, vazio.saldo_confere) == ([], None, False)

    with pytest.raises(ValueError, match="lista"):
        ler_extrato(b'{"erro": "sessao expirada"}')
    with pytest.raises(ValueError, match="sentido desconhecido"):
        ler_extrato([{**EXTRATO[1], "flDebCre": "X"}])


def test_contas_a_pagar_descartam_subtotais_e_conferem_o_total():
    contas = ler_contas_pagar(json.dumps(CONTAS_PAGAR).encode())

    diesel, loja = contas.titulos
    assert (diesel.documento, diesel.codigo_tipo, diesel.vencimento) == ("12345-01", 15, date(2026, 12, 5))
    assert (diesel.emissao, diesel.valor, diesel.pendente) == (date(2026, 11, 5), Decimal("800.00"), Decimal("800.00"))
    assert (loja.descricao, loja.portador) == ("LOJA AGROPECUARIA  - ITEM 115", 1001)
    assert (loja.valor, loja.valor_pago, loja.pendente) == (Decimal("1500.50"), Decimal("500.00"), Decimal("1000.50"))
    assert (contas.total_informado, contas.total_pendente, contas.total_confere) == (
        Decimal("1800.50"),
        Decimal("1800.50"),
        True,
    )


def test_contas_a_pagar_com_total_divergente_vazias_ou_invalidas():
    divergente = [dict(linha) for linha in CONTAS_PAGAR]
    divergente[0]["valPendente"] = 1.0
    assert not ler_contas_pagar(divergente).total_confere

    vazias = ler_contas_pagar(b"[]")
    assert (vazias.titulos, vazias.total_informado, vazias.total_confere) == ([], None, False)

    with pytest.raises(ValueError, match="lista"):
        ler_contas_pagar(b'{"erro": "x"}')
    with pytest.raises(ValueError, match="sem vencimento"):
        ler_contas_pagar([{**CONTAS_PAGAR[0], "dtVenc": None}])
