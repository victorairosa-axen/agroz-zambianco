"""Carga inicial desde 01/01/2026 (decisão D3): fatias seguras e retomada. Sem rede."""

import json
from datetime import date

import httpx
import pytest

import coletar_capal
from capal import carga
from capal.cliente import ClienteKugel, ErroCapal, SenhaRecusada
from capal.coletor import CONCLUIDA, Fatia, coletar_em_fatias
from capal.tipos import Credencial, DocumentoBruto, TipoDado

SENHA = "s3nh4-exemplo"
CRED = Credencial(matricula="1234", usuario="1234", senha=SENHA)  # matrícula fictícia
# respostas mínimas no formato da CAPAL (sem valores reais)
CONTEUDO = {
    TipoDado.EXTRATO: json.dumps(
        [
            {"flDebCre": "", "dsHistoricoVariavel": "SALDO INICIAL", "vrSaldo": 0},
            {"flDebCre": "", "dsHistoricoVariavel": "SALDO FINAL", "vrSaldo": 0},
        ]
    ).encode(),
    TipoDado.TITULOS_PAGAR: json.dumps([{"numDoc": None, "descrTipo": "TOTAL", "valPendente": 0.0}]).encode(),
}


class ClienteDeCarga:
    """Cliente falso: um documento por tipo; falha nos meses pedidos ou no login."""

    logins = 0

    def __init__(self, *, falhar_em=(), senha_errada=False):
        self.falhar_em = set(falhar_em)
        self.senha_errada = senha_errada
        self.consultas: list[tuple[TipoDado, date, date]] = []

    def autenticar(self, credencial):
        ClienteDeCarga.logins += 1
        if self.senha_errada:
            raise SenhaRecusada(f"senha {credencial.senha} recusada")

    def baixar(self, tipo, inicio, fim):
        self.consultas.append((tipo, inicio, fim))
        if inicio in self.falhar_em:
            raise ErroCapal("servidor indisponível")
        return [DocumentoBruto(tipo=tipo, inicio=inicio, fim=fim, conteudo=CONTEUDO.get(tipo, b'{"x": 1}'))]

    def encerrar(self):
        pass


def _app(status=CONCLUIDA):
    enviados = []

    def enviar(lote):
        enviados.append(lote)
        return {"status": status, "novos": {}, "erros": [] if status == CONCLUIDA else ["algo"]}

    return enviados, enviar


# --- plano -------------------------------------------------------------------


def test_meses_do_calendario_com_pontas_parciais_e_virada_de_ano():
    assert carga.meses(date(2026, 1, 15), date(2026, 3, 10)) == [
        (date(2026, 1, 15), date(2026, 1, 31)),
        (date(2026, 2, 1), date(2026, 2, 28)),
        (date(2026, 3, 1), date(2026, 3, 10)),
    ]
    assert carga.meses(date(2025, 12, 20), date(2026, 1, 5)) == [
        (date(2025, 12, 20), date(2025, 12, 31)),
        (date(2026, 1, 1), date(2026, 1, 5)),
    ]
    with pytest.raises(ValueError):
        carga.meses(date(2026, 2, 1), date(2026, 1, 1))


def test_plano_desde_janeiro_tem_um_lote_por_mes_compras_e_a_posicao_no_fim():
    fatias = carga.plano(date(2026, 1, 1), date(2026, 12, 3))

    assert len(fatias) == 12 + 1 + 1
    mensais = fatias[:12]
    assert all(f.tipos == (TipoDado.EXTRATO, TipoDado.ROMANEIOS) for f in mensais)
    assert (mensais[0].inicio, mensais[0].fim) == (date(2026, 1, 1), date(2026, 1, 31))
    assert (mensais[-1].inicio, mensais[-1].fim) == (date(2026, 12, 1), date(2026, 12, 3))
    assert fatias[12] == Fatia(date(2026, 1, 1), date(2026, 12, 3), (TipoDado.COMPRAS,))
    assert set(fatias[13].tipos) == {
        TipoDado.TITULOS_PAGAR,
        TipoDado.SALDOS,
        TipoDado.SALDO_GRAOS,
        TipoDado.VENDAS_FUTURAS,
    }
    # todos os tipos entram uma vez, nenhum fica de fora
    assert {t for f in fatias for t in f.tipos} == set(TipoDado)


def test_plano_respeita_os_tipos_pedidos():
    fatias = carga.plano(date(2026, 1, 1), date(2026, 2, 10), [TipoDado.EXTRATO])
    assert [f.tipos for f in fatias] == [(TipoDado.EXTRATO,), (TipoDado.EXTRATO,)]


# --- progresso ---------------------------------------------------------------


def test_progresso_fica_num_arquivo_por_inicio_sem_valores(tmp_path):
    p = carga.Progresso(date(2026, 1, 1), tmp_path)
    p.concluir("1234", "a")
    p.concluir("1234", "a")
    p.concluir("42", "b")

    de_novo = carga.Progresso(date(2026, 1, 1), tmp_path)
    assert de_novo.feitas("1234") == {"a"}
    assert de_novo.feitas("42") == {"b"}
    assert carga.Progresso(date(2026, 2, 1), tmp_path).feitas("1234") == set()
    assert json.loads((tmp_path / "carga-2026-01-01.json").read_text(encoding="utf-8")) == {
        "versao": 1,
        "feitas": {"1234": ["a"], "42": ["b"]},
    }
    assert not list(tmp_path.glob("*.tmp"))


# --- execução em fatias ------------------------------------------------------


def test_carga_faz_um_login_e_envia_um_lote_por_fatia():
    ClienteDeCarga.logins = 0
    enviados, enviar = _app()
    concluidas = []
    fatias = carga.plano(date(2026, 1, 1), date(2026, 3, 15))

    resultados = coletar_em_fatias(CRED, ClienteDeCarga, fatias, enviar, set(), concluidas.append)

    assert ClienteDeCarga.logins == 1
    assert len(enviados) == len(resultados) == len(fatias) == 5
    assert concluidas == [f.chave for f in fatias]
    assert [lote["periodo"] for lote in enviados[:3]] == [
        {"inicio": "2026-01-01", "fim": "2026-01-31"},
        {"inicio": "2026-02-01", "fim": "2026-02-28"},
        {"inicio": "2026-03-01", "fim": "2026-03-15"},
    ]
    assert enviados[3]["coleta"]["tipos"] == ["compras"]


def test_carga_para_na_fatia_que_falha_e_retoma_dali():
    fatias = carga.plano(date(2026, 1, 1), date(2026, 3, 15))
    enviados, enviar = _app()
    feitas: set[str] = set()

    def falha_em_fevereiro():
        return ClienteDeCarga(falhar_em={date(2026, 2, 1)})

    primeira = coletar_em_fatias(CRED, falha_em_fevereiro, fatias, enviar, feitas, feitas.add)
    assert [r.resultado.ok for r in primeira] == [True, False]
    assert feitas == {fatias[0].chave}

    segunda = coletar_em_fatias(CRED, ClienteDeCarga, fatias, enviar, feitas, feitas.add)
    assert [r.fatia for r in segunda] == fatias[1:]
    assert feitas == {f.chave for f in fatias}
    assert coletar_em_fatias(CRED, ClienteDeCarga, fatias, enviar, feitas, feitas.add) == []


def test_fatia_que_o_app_nao_gravou_inteira_nao_conta_como_feita():
    fatias = carga.plano(date(2026, 1, 1), date(2026, 2, 15))
    _, enviar = _app(status="parcial")
    feitas: set[str] = set()

    resultados = coletar_em_fatias(CRED, ClienteDeCarga, fatias, enviar, feitas, feitas.add)

    assert len(resultados) == 1
    assert feitas == set()


def test_envio_que_falha_para_a_carga():
    fatias = carga.plano(date(2026, 1, 1), date(2026, 2, 15))
    feitas: set[str] = set()

    def cair(lote):
        raise ConnectionError("app fora do ar")

    resultados = coletar_em_fatias(CRED, ClienteDeCarga, fatias, cair, feitas, feitas.add)

    assert len(resultados) == 1 and resultados[0].resultado.erro_envio
    assert feitas == set()


def test_senha_recusada_na_carga_avisa_o_app_uma_vez_e_nao_repete_o_login():
    ClienteDeCarga.logins = 0
    enviados, enviar = _app()
    feitas: set[str] = set()

    resultados = coletar_em_fatias(
        CRED,
        lambda: ClienteDeCarga(senha_errada=True),
        carga.plano(date(2026, 1, 1), date(2026, 3, 15)),
        enviar,
        feitas,
        feitas.add,
    )

    assert ClienteDeCarga.logins == 1
    assert len(resultados) == len(enviados) == 1
    assert enviados[0]["coleta"]["senha_recusada"] is True
    assert SENHA not in json.dumps(enviados[0])
    assert feitas == set()


def test_sem_enviar_nao_marca_progresso():
    feitas: set[str] = set()
    fatias = carga.plano(date(2026, 1, 1), date(2026, 2, 15))

    resultados = coletar_em_fatias(CRED, ClienteDeCarga, fatias, None, feitas, feitas.add)

    assert len(resultados) == len(fatias)
    assert feitas == set()


# --- compras: limite de páginas ----------------------------------------------


def test_compras_que_nao_alcancam_o_inicio_viram_erro_em_vez_de_periodo_incompleto():
    def responder(pedido):
        if pedido.url.path.endswith("/login/"):
            return httpx.Response(200, json={"token": "t"})
        n = int(pedido.url.params["pagina"])
        itens = [{"data": "20/11/2026", "numNf": n, "valor": 1.0}]
        return httpx.Response(200, json={"pagina": n, "resultados": itens, "paginasTotais": 500})

    cliente = ClienteKugel(transport=httpx.MockTransport(responder), maximo_paginas_compras=3)
    cliente.autenticar(CRED)
    with pytest.raises(ErroCapal, match="3 páginas"):
        cliente.baixar(TipoDado.COMPRAS, date(2026, 1, 1), date(2026, 11, 30))


# --- comando -----------------------------------------------------------------


def test_comando_carga_retoma_pelo_arquivo_de_progresso(tmp_path, monkeypatch, capsys):
    monkeypatch.setenv("CAPAL_CREDENCIAIS", json.dumps({"1234": {"senha": SENHA}}))
    falhar = {date(2026, 2, 1)}
    monkeypatch.setattr(coletar_capal, "ClienteKugel", lambda **_: ClienteDeCarga(falhar_em=falhar))
    enviados = []

    class AppFalso:
        def enviar_lote(self, lote):
            enviados.append(lote["periodo"]["inicio"])
            return {"status": CONCLUIDA}

        def fechar(self):
            pass

    monkeypatch.setattr(coletar_capal, "_app", lambda args: AppFalso())
    argv = ["carga", "--inicio", "2026-01-01", "--fim", "2026-03-15", "--matriculas", "1234"]
    argv += ["--pasta-progresso", str(tmp_path)]

    assert coletar_capal.main(argv) == coletar_capal.SAIDA_FALHA
    assert "pendente" in capsys.readouterr().out
    falhar.clear()
    assert coletar_capal.main(argv) == coletar_capal.SAIDA_OK
    assert "carga completa" in capsys.readouterr().out
    # janeiro foi uma vez só; fevereiro tentou duas
    assert enviados.count("2026-01-01") == 3  # janeiro, compras e posição (início do período)
    assert enviados.count("2026-02-01") == 2
    assert SENHA not in (tmp_path / "carga-2026-01-01.json").read_text(encoding="utf-8")


def test_carga_sem_matriculas_recusa_e_todas_precisa_ser_explicito(tmp_path, monkeypatch, capsys):
    """R18: a carga não pega todas as contas por omissão."""
    monkeypatch.setenv("CAPAL_CREDENCIAIS", json.dumps({"1234": {"senha": SENHA}}))
    chamadas = []
    monkeypatch.setattr(coletar_capal, "ClienteKugel", lambda **_: chamadas.append(1) or ClienteDeCarga())
    base = [
        "carga",
        "--inicio",
        "2026-01-01",
        "--fim",
        "2026-01-10",
        "--sem-enviar",
        "--pasta-progresso",
        str(tmp_path),
    ]

    with pytest.raises(SystemExit) as saida:
        coletar_capal.main(base)
    assert saida.value.code == 2
    assert "--matriculas" in capsys.readouterr().err
    with pytest.raises(SystemExit):
        coletar_capal.main([*base, "--todas", "--matriculas", "1234"])
    assert chamadas == []

    assert coletar_capal.main([*base, "--todas"]) == coletar_capal.SAIDA_OK
    assert chamadas


# --- R17: carga mensal e coleta diária na mesma janela -------------------------

# Movimentos fixos de uma conta de exemplo (sem valores reais): data, numSeq, sentido, valor.
MOVIMENTOS = [
    (date(2026, 1, 5), 1, "C", "100.00"),
    (date(2026, 1, 5), 2, "D", "30.00"),
    (date(2026, 1, 31), 1, "D", "5.00"),
    (date(2026, 2, 10), 1, "D", "20.00"),
    (date(2026, 2, 28), 1, "C", "7.50"),
    (date(2026, 3, 1), 1, "C", "50.00"),
    (date(2026, 3, 14), 1, "D", "10.00"),
]


class CapalComExtrato(ClienteDeCarga):
    """Extrato no formato da PW0006 para qualquer janela. ``renumera`` imita uma CAPAL
    cujo numSeq dependesse da janela consultada (o risco do R17)."""

    def __init__(self, renumera=False):
        super().__init__()
        self.renumera = renumera

    def baixar(self, tipo, inicio, fim):
        if tipo != TipoDado.EXTRATO:
            return super().baixar(tipo, inicio, fim)
        from decimal import Decimal

        saldo = sum((Decimal(v) if s == "C" else -Decimal(v) for d, _, s, v in MOVIMENTOS if d < inicio), Decimal(0))
        linhas = [{"flDebCre": "", "dsHistoricoVariavel": "SALDO INICIAL", "vrSaldo": float(saldo)}]
        na_janela = [m for m in MOVIMENTOS if inicio <= m[0] <= fim]
        for i, (d, seq, s, v) in enumerate(na_janela, start=1):
            saldo += Decimal(v) if s == "C" else -Decimal(v)
            linhas.append(
                {
                    "flDebCre": s,
                    "dsHistoricoVariavel": "MOVIMENTO",
                    "dataSeqCronol": d.strftime("%d/%m/%Y"),
                    "numSeq": i if self.renumera else seq,
                    "nrDocumento": "",
                    "vrCredito": float(v) if s == "C" else 0,
                    "vrDebito": float(v) if s == "D" else 0,
                    "vrSaldo": float(saldo),
                }
            )
        linhas.append({"flDebCre": "", "dsHistoricoVariavel": "SALDO FINAL", "vrSaldo": float(saldo)})
        return [DocumentoBruto(tipo=tipo, inicio=inicio, fim=fim, conteudo=json.dumps(linhas).encode())]


class AppQueDeduplica:
    """Grava o extrato pela mesma regra do app (src/lib/capal/lote.ts: refExtrato e
    divergenciasExtrato): chave capal|matrícula|data|sequência; mesma chave com outra
    data, sentido ou valor é divergência."""

    def __init__(self):
        self.gravados: dict[str, tuple[str, str, str]] = {}
        self.envios: list[dict] = []

    def enviar_lote(self, lote):
        novos = divergencias = 0
        for x in (lote.get("extrato") or {}).get("lancamentos", []):
            ref = f"capal|{lote['matricula']}|{x['data']}|{x['sequencia']}"
            dado = (x["data"], x["tipo"], x["valor"])
            if ref not in self.gravados:
                self.gravados[ref] = dado
                novos += 1
            elif self.gravados[ref] != dado:
                divergencias += 1
        lidos = len((lote.get("extrato") or {}).get("lancamentos", []))
        self.envios.append({"novos": novos, "divergencias": divergencias, "lidos": lidos})
        return {"status": CONCLUIDA, "novos": {"extrato": novos}}

    def fechar(self):
        pass


def _carga_e_depois_a_diaria(tmp_path, monkeypatch, renumera):
    monkeypatch.setenv("CAPAL_CREDENCIAIS", json.dumps({"1234": {"senha": SENHA}}))
    monkeypatch.setattr(coletar_capal, "ClienteKugel", lambda **_: CapalComExtrato(renumera=renumera))
    app = AppQueDeduplica()
    monkeypatch.setattr(coletar_capal, "_app", lambda args: app)
    carga_argv = ["carga", "--inicio", "2026-01-01", "--fim", "2026-03-15", "--matriculas", "1234"]
    assert coletar_capal.main([*carga_argv, "--pasta-progresso", str(tmp_path)]) == coletar_capal.SAIDA_OK
    na_carga = len(app.envios)
    # a rotina diária: 35 dias até o mesmo fim, atravessando a virada de fevereiro para março
    diaria = ["coletar", "--matriculas", "1234", "--inicio", "2026-02-08", "--fim", "2026-03-15"]
    assert coletar_capal.main(diaria) == coletar_capal.SAIDA_OK
    return app, app.envios[na_carga:]


def test_coleta_diaria_depois_da_carga_nao_grava_nada_novo_nem_diverge(tmp_path, monkeypatch):
    app, diarios = _carga_e_depois_a_diaria(tmp_path, monkeypatch, renumera=False)

    assert len(app.gravados) == len(MOVIMENTOS)
    assert len(diarios) == 1
    assert diarios[0]["lidos"] == 4  # a janela diária releu lançamentos que a carga já gravou
    assert diarios[0]["novos"] == 0
    assert diarios[0]["divergencias"] == 0


def test_se_a_capal_numerasse_pela_janela_a_conferencia_acusaria(tmp_path, monkeypatch):
    """Controle: a conferência do passo 14 pega o problema, se ele existir no portal."""
    _, diarios = _carga_e_depois_a_diaria(tmp_path, monkeypatch, renumera=True)

    assert diarios[0]["novos"] + diarios[0]["divergencias"] > 0
