"""Orquestração da coleta: falhas isoladas, sigilo da senha, envio e credenciais."""

import json
from datetime import date

import pytest

from capal.cliente import FalhaAutenticacao
from capal.coletor import CONCLUIDA, FALHA, PARCIAL, coletar, verificar_acesso
from capal.credenciais import carregar_credenciais
from capal.tipos import Credencial, DocumentoBruto, TipoDado

INICIO, FIM = date(2026, 10, 1), date(2026, 10, 31)
SENHA = "s3nh4-secreta"


class ClienteFalso:
    """Cliente de teste: devolve um documento por tipo, com falhas configuráveis."""

    def __init__(self, *, login_invalido=(), tipos_com_erro=(), conteudo=b'{"saldo": 1}'):
        self.login_invalido = set(login_invalido)
        self.tipos_com_erro = set(tipos_com_erro)
        self.conteudo = conteudo
        self.encerrado = 0

    def autenticar(self, credencial):
        if credencial.matricula in self.login_invalido:
            raise FalhaAutenticacao(f"senha {credencial.senha} recusada")

    def baixar(self, tipo, inicio, fim):
        if tipo in self.tipos_com_erro:
            raise RuntimeError("servidor indisponível")
        return [DocumentoBruto(tipo=tipo, inicio=inicio, fim=fim, conteudo=self.conteudo)]

    def encerrar(self):
        self.encerrado += 1


def _cred(*matriculas):
    return [Credencial(matricula=m, usuario=m, senha=SENHA) for m in matriculas]


TIPOS_SEM_LEITOR = [TipoDado.SALDOS, TipoDado.SALDO_GRAOS]


def test_coleta_envia_um_lote_por_matricula_com_os_documentos():
    enviados = []
    resultados = coletar(
        _cred("8060", "42"),
        ClienteFalso,
        TIPOS_SEM_LEITOR,
        INICIO,
        FIM,
        enviar=lambda lote: enviados.append(lote) or {},
    )
    assert [r.status for r in resultados] == [CONCLUIDA, CONCLUIDA]
    assert [lote["matricula"] for lote in enviados] == ["8060", "42"]
    assert all(len(lote["documentos"]) == 2 for lote in enviados)
    assert enviados[0]["documentos"][0]["conteudo_json"] == {"saldo": 1}
    assert enviados[0]["coleta"]["tipos"] == ["saldos", "saldo_graos"]


def test_sem_enviar_so_monta_e_confere():
    (r,) = coletar(_cred("8060"), ClienteFalso, TIPOS_SEM_LEITOR, INICIO, FIM)
    assert r.ok and r.resposta_app is None
    assert r.conferencia.startswith("2 documentos")


def test_login_recusado_em_uma_matricula_nao_interrompe_as_outras():
    enviados = []
    resultados = coletar(
        _cred("8060", "42"),
        lambda: ClienteFalso(login_invalido={"8060"}),
        TIPOS_SEM_LEITOR,
        INICIO,
        FIM,
        enviar=lambda lote: enviados.append(lote) or {},
    )
    assert [r.status for r in resultados] == [FALHA, CONCLUIDA]
    # a falha também é enviada, para a tela mostrar "Falhou"
    assert enviados[0]["coleta"]["status"] == FALHA and enviados[0]["documentos"] == []


def test_senha_nunca_aparece_no_erro_nem_no_lote():
    enviados = []
    (r,) = coletar(
        _cred("8060"),
        lambda: ClienteFalso(login_invalido={"8060"}),
        TIPOS_SEM_LEITOR,
        INICIO,
        FIM,
        enviar=lambda lote: enviados.append(lote) or {},
    )
    assert SENHA not in r.erro and "***" in r.erro
    assert SENHA not in json.dumps(enviados)


def test_erro_em_um_tipo_resulta_em_coleta_parcial():
    (r,) = coletar(_cred("8060"), lambda: ClienteFalso(tipos_com_erro={TipoDado.SALDOS}), TIPOS_SEM_LEITOR, INICIO, FIM)
    assert r.status == PARCIAL and set(r.erros_por_tipo) == {"saldos"}


def test_todos_os_tipos_com_erro_resulta_em_falha():
    (r,) = coletar(
        _cred("8060"), lambda: ClienteFalso(tipos_com_erro=set(TIPOS_SEM_LEITOR)), TIPOS_SEM_LEITOR, INICIO, FIM
    )
    assert r.status == FALHA


def test_extrato_em_formato_inesperado_vira_parcial_sem_derrubar_o_lote():
    enviados = []
    (r,) = coletar(
        _cred("8060"),
        lambda: ClienteFalso(conteudo=b'{"nao": "lista"}'),
        [TipoDado.EXTRATO, TipoDado.SALDOS],
        INICIO,
        FIM,
        enviar=lambda lote: enviados.append(lote) or {},
    )
    assert r.status == PARCIAL and "extrato" in r.erros_por_tipo
    assert len(enviados[0]["documentos"]) == 2 and enviados[0]["extrato"] is None


def test_app_fora_do_ar_marca_erro_de_envio():
    def enviar(_lote):
        raise RuntimeError("sem conexão")

    (r,) = coletar(_cred("8060"), ClienteFalso, TIPOS_SEM_LEITOR, INICIO, FIM, enviar=enviar)
    assert r.status == CONCLUIDA and not r.ok and "sem conexão" in r.erro_envio


def test_cliente_e_sempre_encerrado():
    clientes = []

    def criar():
        c = ClienteFalso(tipos_com_erro=set(TIPOS_SEM_LEITOR))
        clientes.append(c)
        return c

    coletar(_cred("8060", "42"), criar, TIPOS_SEM_LEITOR, INICIO, FIM)
    assert [c.encerrado for c in clientes] == [1, 1]


def test_periodo_invertido_e_rejeitado():
    with pytest.raises(ValueError, match="período inválido"):
        coletar(_cred("8060"), ClienteFalso, TIPOS_SEM_LEITOR, FIM, INICIO)


def test_verificar_acesso_faz_so_login_e_nao_expoe_a_senha():
    assert verificar_acesso(_cred("8060")[0], ClienteFalso) == (True, None)
    ok, erro = verificar_acesso(_cred("8060")[0], lambda: ClienteFalso(login_invalido={"8060"}))
    assert not ok and SENHA not in erro


# --- credenciais pelo ambiente (só teste de fumaça) ---------------------------


def test_credenciais_usam_a_matricula_como_usuario_padrao():
    env = {"CAPAL_CREDENCIAIS": json.dumps({"8060": {"senha": "zz-um"}, "42": {"usuario": "x42", "senha": "zz-dois"}})}
    creds = carregar_credenciais(env)
    assert [(c.matricula, c.usuario) for c in creds] == [("8060", "8060"), ("42", "x42")]
    assert "zz-" not in repr(creds)


@pytest.mark.parametrize(
    ("valor", "trecho"),
    [
        ("", "não configurada"),
        ('{"8060": {"senha": "segredo"', "não é um JSON válido"),
        ("[]", "objeto JSON"),
        ('{"8060": {"usuario": "x"}}', "sem senha"),
    ],
)
def test_credenciais_invalidas_sao_rejeitadas_sem_expor_o_conteudo(valor, trecho):
    with pytest.raises(ValueError, match=trecho) as erro:
        carregar_credenciais({"CAPAL_CREDENCIAIS": valor})
    assert "segredo" not in str(erro.value)


def test_matricula_pedida_sem_credencial_e_rejeitada():
    with pytest.raises(ValueError, match="42"):
        carregar_credenciais({"CAPAL_CREDENCIAIS": json.dumps({"8060": {"senha": "a"}})}, matriculas=["42"])
