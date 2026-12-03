"""Conversa com o app: token em todo pedido, erros legíveis e o comando de linha."""

import json

import httpx
import pytest

import coletar_capal
from capal import cofre
from capal.app import ClienteApp, ErroApp

TOKEN = "t" * 32


def _app(rotas, pedidos):
    def tratar(pedido: httpx.Request) -> httpx.Response:
        pedidos.append(pedido)
        if pedido.headers.get("x-capal-token") != TOKEN:
            return httpx.Response(401, json={"detail": "Token de sincronização inválido"})
        resposta = rotas.get((pedido.method, pedido.url.path))
        if resposta is None:
            return httpx.Response(404, json={"detail": "rota"})
        return resposta(pedido) if callable(resposta) else resposta

    return httpx.MockTransport(tratar)


def test_contas_e_envio_levam_o_token():
    pedidos = []
    rotas = {
        ("GET", "/api/capal/coletor/contas"): httpx.Response(
            200,
            json={
                "contas": [
                    {
                        "matricula": "1234",
                        "usuario": None,
                        "ativa": True,
                        "senha_cifrada": "v1.x.y",
                        "teste_solicitado_em": "2026-12-02T10:00:00Z",
                    }
                ]
            },
        ),
        ("POST", "/api/capal/sincronizar"): lambda p: httpx.Response(200, json={"recebido": json.loads(p.content)}),
    }
    app = ClienteApp("https://erp.exemplo/", TOKEN, transport=_app(rotas, pedidos))
    (conta,) = app.contas()
    assert (conta.matricula, conta.usuario, conta.teste_solicitado) == ("1234", "1234", True)
    assert app.enviar_lote({"matricula": "1234"})["recebido"] == {"matricula": "1234"}
    assert all(p.headers["x-capal-token"] == TOKEN for p in pedidos)


def test_erro_do_app_traz_o_detalhe():
    app = ClienteApp("https://erp.exemplo", "errado" * 5, transport=_app({}, []))
    with pytest.raises(ErroApp, match="401 — Token de sincronização inválido"):
        app.contas()


def test_configuracao_ausente_e_recusada():
    with pytest.raises(ErroApp, match="ERP_URL"):
        ClienteApp("", TOKEN)
    with pytest.raises(ErroApp, match="CAPAL_SYNC_TOKEN"):
        ClienteApp("https://erp.exemplo", "")


def test_comando_sem_configuracao_sai_com_codigo_2(tmp_path, monkeypatch, capsys):
    monkeypatch.setenv("CAPAL_PASTA_LOCAL", str(tmp_path))
    monkeypatch.delenv("CAPAL_SYNC_TOKEN", raising=False)
    monkeypatch.delenv("CAPAL_CREDENCIAIS", raising=False)
    monkeypatch.delenv("ERP_URL", raising=False)
    assert coletar_capal.main(["coletar"]) == 2
    assert "configuração" in capsys.readouterr().out


def test_comando_de_fumaca_com_credenciais_no_ambiente_nao_chama_o_app(monkeypatch, capsys):
    from capal import coletor

    monkeypatch.setenv("CAPAL_CREDENCIAIS", json.dumps({"1234": {"senha": "segredo"}}))
    chamadas = []

    def coletar_falso(credenciais, criar, tipos, inicio, fim, enviar=None):
        chamadas.append((credenciais[0].matricula, enviar))
        return [coletor.ResultadoMatricula(matricula="1234", conferencia="1 documentos")]

    monkeypatch.setattr(coletar_capal, "coletar", coletar_falso)
    assert coletar_capal.main(["coletar", "--sem-enviar", "--tipos", "saldos"]) == 0
    assert chamadas == [("1234", None)]
    assert "segredo" not in capsys.readouterr().out


def test_gerar_chaves_nao_sobrescreve_sem_pedir(tmp_path, monkeypatch, capsys):
    monkeypatch.setenv("CAPAL_PASTA_LOCAL", str(tmp_path))
    monkeypatch.setattr(cofre, "guardar", lambda nome, dados: tmp_path / f"{nome}.bin")
    monkeypatch.setattr(cofre, "existe", lambda nome: True)
    privada = cofre.gerar_par()
    monkeypatch.setattr(cofre, "chave_privada_local", lambda: privada)
    assert coletar_capal.main(["gerar-chaves"]) == 0
    saida = capsys.readouterr().out
    assert "Já existe" in saida and cofre.publica_spki_base64(privada) in saida
