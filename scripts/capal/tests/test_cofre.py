"""Cofre: só a chave privada desta máquina abre a senha que o app cifrou."""

import base64
import sys

import pytest

from capal import cofre
from capal.app import ContaApp, credenciais_das_contas


@pytest.fixture(scope="module")
def par():
    privada = cofre.gerar_par()
    return privada, cofre.publica_spki_base64(privada)


def test_ida_e_volta(par):
    privada, publica = par
    cifrada = cofre.cifrar(publica, "1234", "s3nh4 com acentuação")
    assert cifrada.startswith(f"v1.{cofre.id_da_chave(publica)}.")
    assert "s3nh4" not in cifrada
    assert cofre.decifrar(privada, "1234", cifrada) == "s3nh4 com acentuação"


def test_cifra_e_aleatoria(par):
    _, publica = par
    assert cofre.cifrar(publica, "1234", "x") != cofre.cifrar(publica, "1234", "x")


def test_senha_de_uma_matricula_nao_serve_para_outra(par):
    privada, publica = par
    cifrada = cofre.cifrar(publica, "1234", "segredo")
    with pytest.raises(cofre.SenhaIlegivel, match="outra matrícula") as erro:
        cofre.decifrar(privada, "42", cifrada)
    assert "segredo" not in str(erro.value)


def test_chave_errada_e_formato_invalido_sao_acusados_sem_conteudo(par):
    privada, _ = par
    outra = cofre.publica_spki_base64(cofre.gerar_par())
    with pytest.raises(cofre.SenhaIlegivel, match="outra chave"):
        cofre.decifrar(privada, "1234", cofre.cifrar(outra, "1234", "segredo"))
    with pytest.raises(cofre.SenhaIlegivel, match="formato desconhecido"):
        cofre.decifrar(privada, "1234", "texto-qualquer")
    # mesmo id de chave, conteúdo adulterado
    _, publica = par
    v, kid, _b64 = cofre.cifrar(publica, "1234", "segredo").split(".")
    with pytest.raises(cofre.SenhaIlegivel, match="não abre"):
        cofre.decifrar(privada, "1234", f"{v}.{kid}.{base64.b64encode(b'x' * 384).decode()}")


def test_privada_sobrevive_a_serializacao(par):
    privada, publica = par
    copia = cofre.privada_de_der(cofre.privada_para_der(privada))
    assert cofre.decifrar(copia, "1", cofre.cifrar(publica, "1", "a")) == "a"


def test_credenciais_das_contas_isolam_a_conta_com_problema(par):
    privada, publica = par
    contas = [
        ContaApp("1234", "1234", True, False, cofre.cifrar(publica, "1234", "a")),
        ContaApp("42", "u42", True, False, None),
        ContaApp("7", "7", True, False, cofre.cifrar(publica, "1234", "b")),  # cifrada para outra matrícula
    ]
    creds, erros = credenciais_das_contas(contas, privada)
    assert [(c.matricula, c.usuario, c.senha) for c in creds] == [("1234", "1234", "a")]
    assert set(erros) == {"42", "7"} and "sem senha" in erros["42"]


@pytest.mark.skipif(sys.platform != "win32", reason="DPAPI só existe no Windows")
def test_guarda_local_protegida_pelo_windows(tmp_path, monkeypatch, par):
    monkeypatch.setenv("CAPAL_PASTA_LOCAL", str(tmp_path))
    privada, publica = par
    caminho = cofre.guardar("chave-privada", cofre.privada_para_der(privada))
    assert cofre.privada_para_der(privada) not in caminho.read_bytes()
    lida = cofre.chave_privada_local()
    assert cofre.publica_spki_base64(lida) == publica


def test_guarda_ausente_avisa_como_configurar(tmp_path, monkeypatch):
    monkeypatch.setenv("CAPAL_PASTA_LOCAL", str(tmp_path))
    with pytest.raises(cofre.CofreIndisponivel, match="configuração"):
        cofre.ler("token")
