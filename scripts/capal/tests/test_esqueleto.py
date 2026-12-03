"""Diagnóstico --esqueleto: estrutura sem valores, fatias de títulos e sonda."""

import json
from datetime import date
from decimal import Decimal

import coletar_capal
from capal import esqueleto
from capal.coletor import CONCLUIDA, coletar
from capal.lote import a_pagar_dos_saldos, montar_lote, resumo_sem_valores, titulos_conferem_com_saldos
from capal.tipos import Credencial, DocumentoBruto, TipoDado

# dados de exemplo, não são da CAPAL
SENHA = "s3nh4-secreta"
ROMANEIOS = {
    "dados": [
        {"nrRomaneio": 7701, "dtRomaneio": "15/11/2026", "produto": "SOJA EXEMPLO", "pesoLiquido": "1.234,5"},
        {"nrRomaneio": 7702, "dtRomaneio": "16/11/2026", "produto": "MILHO EXEMPLO", "pesoLiquido": None},
    ]
}
VALORES_QUE_NAO_PODEM_VAZAR = ["7701", "15/11/2026", "SOJA EXEMPLO", "1.234,5", "MILHO"]


def _doc(tipo, conteudo, inicio=date(2026, 12, 1), fim=date(2026, 12, 1)):
    return DocumentoBruto(tipo=tipo, inicio=inicio, fim=fim, conteudo=json.dumps(conteudo).encode(), origem="/x")


def test_forma_do_texto_nunca_devolve_o_conteudo():
    assert esqueleto.forma_do_texto("15/11/2026") == "data dd/mm/aaaa"
    assert esqueleto.forma_do_texto("2026-11-15T00:00:00") == "data-hora iso"
    assert esqueleto.forma_do_texto("1.234,50") == "número em texto (vírgula decimal)"
    assert esqueleto.forma_do_texto("1234.5") == "número em texto (ponto decimal)"
    assert esqueleto.forma_do_texto("0042") == "inteiro em texto"
    assert esqueleto.forma_do_texto("  ") == "texto vazio"
    assert esqueleto.forma_do_texto("SOJA EXEMPLO") == "texto"


def test_estrutura_tem_chaves_e_formas_sem_valores():
    resumo = esqueleto.resumo_documento(_doc(TipoDado.ROMANEIOS, ROMANEIOS))
    texto = json.dumps(resumo, ensure_ascii=False)
    assert all(v not in texto for v in VALORES_QUE_NAO_PODEM_VAZAR)
    item, contagem = resumo["estrutura"]["dados"]
    assert item == {
        "nrRomaneio": "numero",
        "dtRomaneio": "data dd/mm/aaaa",
        "produto": "texto",
        "pesoLiquido": "null|número em texto (vírgula decimal)",
    }
    assert contagem == "... 2 item(ns)"
    assert resumo["itens_na_primeira_lista"] == 2


def test_contas_a_pagar_contam_titulos_e_linha_total():
    corpo = [
        {"numDoc": "A1", "descrTipo": "X", "valPendente": 10.0},
        {"numDoc": None, "descrTipo": "TOTAL", "valPendente": 10.0},
    ]
    resumo = esqueleto.resumo_documento(_doc(TipoDado.TITULOS_PAGAR, corpo))
    assert resumo["contas_a_pagar"] == {"linhas": 2, "titulos": 1, "tem_linha_total": True}
    assert esqueleto.resumo_documento(_doc(TipoDado.TITULOS_PAGAR, []))["contas_a_pagar"]["titulos"] == 0


def test_gravar_faz_um_arquivo_por_tipo_e_um_para_a_sonda(tmp_path):
    docs = [_doc(TipoDado.ROMANEIOS, ROMANEIOS), _doc(TipoDado.SALDOS, {"limite": 1.0})]
    arquivos = esqueleto.gravar(tmp_path / "saida", "1234", docs, [_doc(TipoDado.TITULOS_PAGAR, [])])
    assert sorted(a.name for a in arquivos) == [
        "1234-romaneios.json",
        "1234-saldos.json",
        "1234-sonda-titulos-janela-unica.json",
    ]
    tudo = "".join(a.read_text(encoding="utf-8") for a in arquivos)
    assert all(v not in tudo for v in VALORES_QUE_NAO_PODEM_VAZAR)


TOTAL_ZERO = [{"numDoc": None, "descrTipo": "TOTAL", "valPendente": 0.0}]


def _titulo(doc, venc, pendente):
    return {
        "numDoc": doc,
        "descrTipo": "EXEMPLO",
        "dtVenc": venc,
        "valorTitulo": pendente,
        "valorPago": 0,
        "valPendente": pendente,
    }


def test_lote_junta_as_fatias_de_contas_a_pagar():
    fatia1 = [_titulo("A1", "05/12/2026", 10.0), {"numDoc": None, "descrTipo": "TOTAL", "valPendente": 10.0}]
    fatia2 = [_titulo("B2", "10/01/2027", 5.5), {"numDoc": None, "descrTipo": "TOTAL", "valPendente": 5.5}]
    docs = [
        _doc(TipoDado.TITULOS_PAGAR, fatia1, date(2026, 12, 1), date(2026, 12, 30)),
        _doc(TipoDado.TITULOS_PAGAR, TOTAL_ZERO, date(2026, 12, 31), date(2027, 1, 29)),  # fatia vazia
        _doc(TipoDado.TITULOS_PAGAR, fatia2, date(2027, 1, 30), date(2027, 2, 28)),
    ]
    # o mesmo título repetido em duas respostas entra uma vez só
    docs.append(_doc(TipoDado.TITULOS_PAGAR, fatia1, date(2026, 12, 1), date(2026, 12, 30)))
    lote = montar_lote(
        matricula="1",
        inicio=date(2026, 11, 1),
        fim=date(2026, 12, 1),
        iniciada_em=date(2026, 12, 1),
        concluida_em=date(2026, 12, 1),
        status=CONCLUIDA,
        tipos=[TipoDado.TITULOS_PAGAR],
        documentos=docs,
        erro=None,
        erros_por_tipo={},
    )
    t = lote["titulos_pagar"]
    assert [x["documento"] for x in t["titulos"]] == ["A1", "B2"]
    assert (t["inicio"], t["fim"]) == ("2026-12-01", "2027-02-28")
    assert t["total_confere"] is True
    assert (t["fatias"], t["fatias_sem_total"]) == (4, 0)
    assert lote["coleta"]["status"] == CONCLUIDA


def test_fatia_sem_linha_total_vira_erro_e_nao_manda_titulos():
    # resposta 200 vazia ou fora do formato não pode quitar títulos no app
    docs = [_doc(TipoDado.TITULOS_PAGAR, TOTAL_ZERO), _doc(TipoDado.TITULOS_PAGAR, [])]
    lote = _lote(docs)
    assert lote["titulos_pagar"] is None
    assert "1 de 2 resposta(s) sem a linha TOTAL" in lote["coleta"]["erros_por_tipo"]["titulos_pagar"]
    assert lote["coleta"]["status"] == "parcial"


def test_resposta_em_formato_inesperado_vira_erro_do_tipo():
    lote = _lote([_doc(TipoDado.TITULOS_PAGAR, "texto solto")])
    assert "titulos_pagar" in lote["coleta"]["erros_por_tipo"]


def _lote(docs, erros=None):
    return montar_lote(
        matricula="1",
        inicio=date(2026, 11, 1),
        fim=date(2026, 12, 1),
        iniciada_em=date(2026, 12, 1),
        concluida_em=date(2026, 12, 1),
        status=CONCLUIDA,
        tipos=[TipoDado.TITULOS_PAGAR, TipoDado.SALDOS],
        documentos=docs,
        erro=None,
        erros_por_tipo=erros or {},
    )


# forma da posição de saldos vista no esqueleto de 02/12/2026; valores de exemplo
def _saldos(vencido, a_vencer):
    return {"data": "01/12/2026", "contaMovimento": 1.0, "valorVencidoTotal": vencido, "valorAVencerTotal": a_vencer}


def test_em_aberto_confere_com_o_a_pagar_da_posicao_de_saldos():
    fatia = [_titulo("A1", "05/12/2026", 10.0), {"numDoc": None, "descrTipo": "TOTAL", "valPendente": 10.0}]
    lote = _lote([_doc(TipoDado.TITULOS_PAGAR, fatia), _doc(TipoDado.SALDOS, _saldos(4.0, 6.0))])
    assert titulos_conferem_com_saldos(lote) is True
    assert "em aberto × saldos confere" in resumo_sem_valores(lote)


def test_sem_titulos_e_saldos_com_a_pagar_nao_confere_e_nao_mostra_valor():
    vazia = [{"numDoc": None, "descrTipo": "TOTAL", "valPendente": 0.0}]
    lote = _lote([_doc(TipoDado.TITULOS_PAGAR, vazia), _doc(TipoDado.SALDOS, _saldos(0, 123.45))])
    assert a_pagar_dos_saldos(lote) == Decimal("123.45")
    resumo = resumo_sem_valores(lote)
    assert "em aberto × saldos NÃO confere" in resumo and "123" not in resumo


def test_sem_saldos_ou_com_erro_nao_cruza():
    fatia = [{"numDoc": None, "descrTipo": "TOTAL", "valPendente": 0.0}]
    assert titulos_conferem_com_saldos(_lote([_doc(TipoDado.TITULOS_PAGAR, fatia)])) is None
    com_erro = _lote(
        [_doc(TipoDado.TITULOS_PAGAR, fatia), _doc(TipoDado.SALDOS, _saldos(0, 0))],
        {str(TipoDado.SALDOS): "falhou"},
    )
    assert titulos_conferem_com_saldos(com_erro) is None
    assert "saldos" not in resumo_sem_valores(com_erro)


class ClienteComSonda:
    def autenticar(self, credencial):
        pass

    def baixar(self, tipo, inicio, fim):
        return [_doc(tipo, {"x": 1})]

    def sondar_titulos_janela_unica(self, inicio, fim):
        return _doc(TipoDado.TITULOS_PAGAR, [])

    def encerrar(self):
        pass


def test_coletor_guarda_documentos_e_sonda_so_quando_pedido():
    cred = [Credencial(matricula="1234", usuario="1234", senha=SENHA)]
    (normal,) = coletar(cred, ClienteComSonda, [TipoDado.SALDOS], date(2026, 11, 1), date(2026, 12, 1))
    assert (normal.documentos, normal.sondas) == ([], [])

    (diag,) = coletar(
        cred,
        ClienteComSonda,
        [TipoDado.SALDOS],
        date(2026, 11, 1),
        date(2026, 12, 1),
        guardar_documentos=True,
        sonda=coletar_capal._sonda_titulos,
    )
    assert (len(diag.documentos), len(diag.sondas), diag.status) == (1, 1, CONCLUIDA)


def test_sonda_com_erro_nao_muda_a_coleta():
    def quebra(cliente, inicio, fim):
        raise RuntimeError(f"senha {SENHA}")

    cred = [Credencial(matricula="1234", usuario="1234", senha=SENHA)]
    (r,) = coletar(cred, ClienteComSonda, [TipoDado.SALDOS], date(2026, 11, 1), date(2026, 12, 1), sonda=quebra)
    assert (r.status, r.sondas) == (CONCLUIDA, [])


def test_comando_esqueleto_nao_envia_e_grava_a_pasta(tmp_path, monkeypatch, capsys):
    monkeypatch.setenv("CAPAL_CREDENCIAIS", json.dumps({"1234": {"senha": SENHA}}))
    chamadas = {}

    def coletar_falso(credenciais, criar, tipos, inicio, fim, enviar=None, guardar_documentos=False, sonda=None):
        chamadas.update(enviar=enviar, guardar=guardar_documentos, sonda=sonda)
        from capal.coletor import ResultadoMatricula

        return [
            ResultadoMatricula(
                matricula="1234", conferencia="1 documentos", documentos=[_doc(TipoDado.ROMANEIOS, ROMANEIOS)]
            )
        ]

    monkeypatch.setattr(coletar_capal, "coletar", coletar_falso)
    pasta = tmp_path / "esqueleto"
    assert coletar_capal.main(["coletar", "--esqueleto", str(pasta), "--matriculas", "1234"]) == 0
    assert chamadas["enviar"] is None and chamadas["guardar"] is True
    assert chamadas["sonda"] is coletar_capal._sonda_titulos
    assert (pasta / "1234-romaneios.json").exists()
    saida = capsys.readouterr().out
    assert SENHA not in saida and "nada será enviado" in saida
