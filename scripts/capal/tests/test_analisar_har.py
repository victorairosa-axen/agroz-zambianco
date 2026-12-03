"""Testes do resumo de captura HAR: mapeia os endpoints sem carregar nenhum valor."""

import base64
import json

from analisar_har import analisar, esqueleto

SENHA, TOKEN, SALDO = "minha-senha-123", "eyJ0b2tlbi1zZWNyZXRv", 987654.32


def _entrada(
    metodo,
    url,
    *,
    envio=None,
    mime_envio="application/json",
    resposta=None,
    mime_resposta="application/json",
    cabecalhos=(),
    base64_resposta=False,
):
    texto = json.dumps(resposta) if not isinstance(resposta, str) else resposta
    conteudo = {"mimeType": mime_resposta, "text": texto}
    if base64_resposta:
        conteudo = {"mimeType": mime_resposta, "text": base64.b64encode(texto.encode()).decode(), "encoding": "base64"}
    req = {"method": metodo, "url": url, "headers": [{"name": n, "value": v} for n, v in cabecalhos]}
    if envio is not None:
        req["postData"] = {"mimeType": mime_envio, "text": envio if isinstance(envio, str) else json.dumps(envio)}
    return {"request": req, "response": {"status": 200, "headers": [], "content": conteudo}}


def _har(*entradas):
    return {"log": {"entries": list(entradas)}}


BASE = "https://webservice.capal.coop.br/kugel-web"
LOGIN = _entrada(
    "POST",
    f"{BASE}/rest/login",
    envio={"matricula": "1234", "senha": SENHA},
    resposta={"token": TOKEN, "nome": "Fulano"},
)
EXTRATO = _entrada(
    "GET",
    f"{BASE}/rest/extrato?matricula=1234&inicio=2026-10-01",
    cabecalhos=[("Authorization", f"Bearer {TOKEN}"), ("Accept", "application/json")],
    resposta={"saldo": SALDO, "lancamentos": [{"data": "2026-10-02", "valor": 10.5, "pago": True}] * 3},
)


def test_resumo_nao_contem_senha_token_nem_valores():
    saida = json.dumps(analisar(_har(LOGIN, EXTRATO)), ensure_ascii=False)

    for segredo in (SENHA, TOKEN, str(SALDO), "Fulano", "2026-10-02"):
        assert segredo not in saida


def test_resumo_preserva_a_estrutura_das_chamadas():
    login, extrato = analisar(_har(LOGIN, EXTRATO))

    assert (login["metodo"], login["caminho"]) == ("POST", "/kugel-web/rest/login")
    assert login["formato_envio"] == {"matricula": "texto", "senha": "texto"}
    assert login["formato_resposta"] == {"token": "texto", "nome": "texto"}
    assert extrato["parametros_url"] == ["inicio", "matricula"]
    assert extrato["cabecalhos_envio"] == {"nomes": ["accept", "authorization"], "de_sessao": ["authorization"]}
    assert extrato["formato_resposta"] == {
        "saldo": "numero",
        "lancamentos": [{"data": "texto", "valor": "numero", "pago": "bool"}, "... 3 item(ns)"],
    }


def test_arquivos_estaticos_sao_ignorados_e_chamadas_iguais_nao_repetem():
    js = _entrada("GET", f"{BASE}/main.abc.js", resposta="var a=1", mime_resposta="application/javascript")
    pagina = _entrada("GET", f"{BASE}/", resposta="<html></html>", mime_resposta="text/html")

    chamadas = analisar(_har(js, pagina, EXTRATO, EXTRATO))

    assert [c["caminho"] for c in chamadas] == ["/kugel-web/rest/extrato"]


def test_formulario_e_resposta_em_base64_sao_lidos():
    form = _entrada(
        "POST",
        f"{BASE}/j_security_check",
        envio=f"j_username=1234&j_password={SENHA}",
        mime_envio="application/x-www-form-urlencoded",
        resposta={"ok": True},
        base64_resposta=True,
    )

    (chamada,) = analisar(_har(form))

    assert chamada["formato_envio"] == {"j_username": "texto", "j_password": "texto"}
    assert chamada["formato_resposta"] == {"ok": "bool"}


def test_resposta_que_nao_e_json_informa_so_tipo_e_tamanho():
    pdf = _entrada("GET", f"{BASE}/rest/extrato/pdf", resposta="%PDF-1.4 conteudo", mime_resposta="application/pdf")

    (chamada,) = analisar(_har(pdf))

    assert chamada["formato_resposta"] == "(application/pdf, 17 caracteres)"


def test_esqueleto_limita_a_profundidade():
    profundo = {"a": {"b": {"c": {"d": {"e": {"f": {"g": {"h": {"i": 1}}}}}}}}}

    assert "..." in json.dumps(esqueleto(profundo))


def test_campo_que_varia_entre_os_itens_mostra_todos_os_tipos():
    itens = [{"vrCredito": None, "vrSaldo": 1.0}, {"vrCredito": 5.5, "vrSaldo": 2.0}, {"vrCredito": None, "extra": "x"}]

    assert esqueleto(itens) == [
        {"vrCredito": "null|numero", "vrSaldo": "numero", "extra": "texto"},
        "... 3 item(ns)",
    ]
