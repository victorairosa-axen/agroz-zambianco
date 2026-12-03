"""Correções da revisão do ZamRev (2026-12-03): senha recusada, nova tentativa,
pausa entre consultas, janela desde a última coleta boa e ERP_URL com https."""

from datetime import date

import httpx
import pytest

import coletar_capal
from capal.app import ClienteApp, ContaApp, ErroApp, credenciais_das_contas
from capal.cliente import ESPERA_NOVA_TENTATIVA, PAUSA_ENTRE_CONSULTAS, ClienteKugel, ErroCapal
from capal.coletor import FALHA, coletar
from capal.tipos import Credencial, TipoDado
from tests.test_cliente import CREDENCIAL, FIM, INICIO, SENHA, _servidor

# dados de exemplo, não são da CAPAL


def test_senha_recusada_vai_no_lote_para_o_app_pausar_a_conta():
    negado, _ = _servidor(login=httpx.Response(401, text="Usuário/senha inválido!"))
    enviados = []
    (r,) = coletar(
        [CREDENCIAL],
        lambda: ClienteKugel(transport=negado),
        [TipoDado.EXTRATO],
        INICIO,
        FIM,
        enviar=lambda lote: enviados.append(lote) or {},
    )
    assert (r.status, r.senha_recusada) == (FALHA, True)
    assert enviados[0]["coleta"]["senha_recusada"] is True
    assert SENHA not in str(enviados)


def test_login_que_cai_por_conexao_nao_conta_como_senha_recusada():
    def cair(pedido):
        raise httpx.ConnectError("sem rede")

    (r,) = coletar(
        [CREDENCIAL], lambda: ClienteKugel(transport=httpx.MockTransport(cair)), [TipoDado.EXTRATO], INICIO, FIM
    )
    assert (r.status, r.senha_recusada) == (FALHA, False)


def test_consulta_tenta_de_novo_uma_vez_em_falha_passageira(sem_esperas):
    respostas = iter([httpx.Response(503), httpx.Response(200, json=[])])
    transporte, pedidos = _servidor({"/PW0002/estoque/consulta": lambda pedido: next(respostas)})
    cliente = ClienteKugel(transport=transporte)
    cliente.autenticar(CREDENCIAL)
    (doc,) = cliente.baixar(TipoDado.SALDO_GRAOS, FIM, FIM)
    assert doc.conteudo == b"[]"
    assert [p.url.path.endswith("/estoque/consulta") for p in pedidos].count(True) == 2
    assert ESPERA_NOVA_TENTATIVA in sem_esperas and PAUSA_ENTRE_CONSULTAS in sem_esperas


def test_segunda_falha_seguida_vira_erro_do_tipo():
    transporte, _ = _servidor({"/PW0002/estoque/consulta": httpx.Response(502)})
    cliente = ClienteKugel(transport=transporte)
    cliente.autenticar(CREDENCIAL)
    with pytest.raises(ErroCapal, match="HTTP 502"):
        cliente.baixar(TipoDado.SALDO_GRAOS, FIM, FIM)


def test_login_recusado_nao_e_repetido():
    pedidos = []

    def tratar(pedido):
        pedidos.append(pedido)
        return httpx.Response(401)

    with pytest.raises(ErroCapal):
        ClienteKugel(transport=httpx.MockTransport(tratar)).autenticar(CREDENCIAL)
    assert len(pedidos) == 1


def _conta(matricula, **extra):
    return ContaApp(matricula=matricula, usuario=matricula, ativa=True, teste_solicitado=False, **extra)


def test_conta_pausada_fica_fora_da_coleta_mas_nao_do_testar(monkeypatch):
    monkeypatch.setattr("capal.app.decifrar", lambda privada, matricula, cifrada: "senha-exemplo")
    contas = [
        _conta("1", senha_cifrada="v1.x.y", pausada_por_login_em="2026-12-03T06:00:00Z"),
        _conta("2", senha_cifrada="v1.x.y"),
    ]
    credenciais, erros = credenciais_das_contas(contas, privada=None)
    assert [c.matricula for c in credenciais] == ["2"]
    assert "pausada" in erros["1"] and "2026-12-03" in erros["1"]
    credenciais, erros = credenciais_das_contas(contas, privada=None, pular_pausadas=False)
    assert [c.matricula for c in credenciais] == ["1", "2"] and not erros


def test_janela_comeca_na_ultima_coleta_boa_com_folga_e_limite():
    hoje = date(2026, 12, 3)
    contas = [
        _conta("1", ultima_boa_em=date(2026, 9, 1)),
        _conta("2", ultima_boa_em=date(2020, 1, 1)),
        _conta("3"),
    ]
    inicios = coletar_capal._inicios_desde_a_ultima_boa(contas, hoje)
    assert inicios == {"1": date(2026, 8, 30), "2": date(2025, 10, 29)}


def test_coletar_usa_o_inicio_mais_antigo_por_matricula():
    vistos = {}

    class Cliente:
        def autenticar(self, credencial):
            self.m = credencial.matricula

        def baixar(self, tipo, inicio, fim):
            vistos[self.m] = inicio
            return []

        def encerrar(self):
            pass

    creds = [Credencial("1", "1", "s"), Credencial("2", "2", "s")]
    coletar(creds, Cliente, [TipoDado.SALDOS], INICIO, FIM, inicios={"1": date(2026, 1, 1), "2": FIM})
    assert vistos == {"1": date(2026, 1, 1), "2": INICIO}


@pytest.mark.parametrize("url", ["http://erp.exemplo", "ftp://erp.exemplo", "erp.exemplo"])
def test_erp_url_precisa_de_https(url):
    with pytest.raises(ErroApp, match="https"):
        ClienteApp(url, "t" * 32)


def test_erp_url_local_aceita_http():
    ClienteApp("http://localhost:3000", "t" * 32).fechar()
