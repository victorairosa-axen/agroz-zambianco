"""Coletor CAPAL do Agro ERP. Roda numa máquina no Brasil (a CAPAL recusa conexões de fora).

Comandos
--------
    uv run python coletar_capal.py coletar                 # rotina diária: todas as contas ativas
    uv run python coletar_capal.py coletar --matriculas 1234 --inicio 2026-11-01
    uv run python coletar_capal.py carga --inicio 2026-01-01 --matriculas 1234   # primeira carga: em fatias, retoma
    uv run python coletar_capal.py coletar --sem-enviar    # teste de fumaça: baixa e confere, não envia
    uv run python coletar_capal.py coletar --esqueleto <pasta>  # diagnóstico: só chaves e formatos, sem valores
    uv run python coletar_capal.py testar-pendentes        # atende o "Testar acesso" da tela Ajustes
    uv run python coletar_capal.py gerar-chaves            # uma vez: cria o par de chaves do cofre
    uv run python coletar_capal.py configurar-token        # uma vez: guarda o CAPAL_SYNC_TOKEN

Configuração (nesta máquina)
----------------------------
* ``ERP_URL``: endereço do app (ex.: https://<projeto>.lovable.app). Variável de ambiente ou ``--erp-url``.
* Token do coletor e chave privada: guardados por ``configurar-token`` e ``gerar-chaves``
  em %LOCALAPPDATA%\\ZambiancoCapal, protegidos pelo Windows (DPAPI) para o usuário atual.
  ``CAPAL_SYNC_TOKEN`` no ambiente tem prioridade sobre o arquivo.
* ``CAPAL_CREDENCIAIS`` (opcional, só teste): senhas direto no ambiente, sem o app.

Código de saída: 0 tudo certo · 1 alguma matrícula falhou, ficou parcial ou o envio falhou ·
2 configuração ausente ou inválida (nada foi coletado).
"""

from __future__ import annotations

import argparse
import getpass
import logging
import os
import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from capal import carga, cofre, esqueleto  # noqa: E402
from capal.app import ClienteApp, ErroApp, credenciais_das_contas  # noqa: E402
from capal.cliente import ClienteKugel  # noqa: E402
from capal.coletor import coletar, coletar_em_fatias, verificar_acesso  # noqa: E402
from capal.credenciais import VARIAVEL, carregar_credenciais  # noqa: E402
from capal.tipos import TipoDado  # noqa: E402

JANELA_PADRAO_DIAS = 35
# PC desligado ou envio falho: a janela volta até a última coleta boa da matrícula
# (com 2 dias de folga), no máximo este tanto de dias.
RECUPERACAO_MAXIMA_DIAS = 400
SAIDA_OK, SAIDA_FALHA, SAIDA_CONFIG = 0, 1, 2


def _lista(valor: str) -> list[str]:
    return [item.strip() for item in valor.split(",") if item.strip()]


def _token() -> str:
    do_ambiente = os.environ.get("CAPAL_SYNC_TOKEN", "").strip()
    if do_ambiente:
        return do_ambiente
    return cofre.ler("token").decode()


def _app(args: argparse.Namespace) -> ClienteApp:
    return ClienteApp(args.erp_url or os.environ.get("ERP_URL", ""), _token())


def _sonda_titulos(cliente: object, inicio: date, fim: date) -> list:
    """Diagnóstico: contas a pagar numa consulta única, para comparar com as fatias."""
    sondar = getattr(cliente, "sondar_titulos_janela_unica", None)
    return [sondar(inicio, fim)] if sondar else []


def _inicios_desde_a_ultima_boa(contas: list, hoje: date) -> dict[str, date]:
    limite = hoje - timedelta(days=RECUPERACAO_MAXIMA_DIAS)
    return {c.matricula: max(limite, c.ultima_boa_em - timedelta(days=2)) for c in contas if c.ultima_boa_em}


def cmd_coletar(args: argparse.Namespace) -> int:
    if args.esqueleto and not args.sem_enviar:
        print("--esqueleto é diagnóstico: nada será enviado ao app (o mesmo que --sem-enviar).")
        args.sem_enviar = True
    hoje = date.today()
    inicio = args.inicio or hoje - timedelta(days=JANELA_PADRAO_DIAS)
    fim = args.fim or hoje
    app = None
    erros_conta: dict[str, str] = {}
    inicios: dict[str, date] = {}
    try:
        tipos = [TipoDado(t) for t in args.tipos] if args.tipos else list(TipoDado)
        if os.environ.get(VARIAVEL, "").strip():
            credenciais = carregar_credenciais(matriculas=args.matriculas)
        else:
            app = _app(args)
            contas = [c for c in app.contas() if c.ativa]
            credenciais, erros_conta = credenciais_das_contas(contas, cofre.chave_privada_local(), args.matriculas)
            if not args.inicio:
                inicios = _inicios_desde_a_ultima_boa(contas, hoje)
        if not args.sem_enviar and app is None:
            app = _app(args)
    except (ValueError, ErroApp, cofre.CofreIndisponivel) as erro:
        print(f"✗ configuração: {erro}")
        return SAIDA_CONFIG

    for matricula, erro in erros_conta.items():
        print(f"✗ matrícula {matricula:<8} não coletada: {erro}")
    if not credenciais and not erros_conta:
        print("✗ nenhuma conta CAPAL ativa: cadastre em Ajustes › Contas CAPAL")
        return SAIDA_CONFIG

    enviar = None if args.sem_enviar or args.esqueleto else app.enviar_lote  # type: ignore[union-attr]
    # só acrescenta parâmetros quando há o que passar: a rotina diária segue igual
    extras = (
        {
            "guardar_documentos": True,
            "sonda": _sonda_titulos if TipoDado.TITULOS_PAGAR in tipos else None,
        }
        if args.esqueleto
        else {}
    )
    if inicios:
        extras["inicios"] = inicios
    resultados = coletar(credenciais, ClienteKugel, tipos, inicio, fim, enviar=enviar, **extras)
    for r in resultados:
        marca = "✓" if r.ok else "✗"
        detalhe = r.erro or r.erro_envio or "; ".join(f"{t}: {e}" for t, e in r.erros_por_tipo.items())
        print(f"{marca} matrícula {r.matricula:<8} {r.status:<10} {r.conferencia}  {detalhe}".rstrip())
        if args.esqueleto:
            arquivos = esqueleto.gravar(args.esqueleto, r.matricula, r.documentos, r.sondas)
            print(f"    esqueleto (sem valores): {len(arquivos)} arquivo(s) em {args.esqueleto}")
        if r.resposta_app:
            novos = r.resposta_app.get("novos") or {}
            print("    gravado no app: " + ", ".join(f"{k} {v}" for k, v in novos.items()))
    if app:
        app.fechar()
    tudo_ok = all(r.ok for r in resultados) and not erros_conta
    return SAIDA_OK if tudo_ok else SAIDA_FALHA


def cmd_carga(args: argparse.Namespace) -> int:
    """Primeira carga (ou recarga) de um período longo, em fatias, com retomada."""
    fim = args.fim or date.today()
    if args.inicio > fim:
        print("✗ configuração: início depois do fim")
        return SAIDA_CONFIG
    app = None
    erros_conta: dict[str, str] = {}
    try:
        tipos = [TipoDado(t) for t in args.tipos] if args.tipos else list(TipoDado)
        if os.environ.get(VARIAVEL, "").strip():
            credenciais = carregar_credenciais(matriculas=args.matriculas)
        else:
            app = _app(args)
            contas = [c for c in app.contas() if c.ativa]
            credenciais, erros_conta = credenciais_das_contas(contas, cofre.chave_privada_local(), args.matriculas)
        if not args.sem_enviar and app is None:
            app = _app(args)
    except (ValueError, ErroApp, cofre.CofreIndisponivel) as erro:
        print(f"✗ configuração: {erro}")
        return SAIDA_CONFIG
    for matricula, erro in erros_conta.items():
        print(f"✗ matrícula {matricula:<8} não coletada: {erro}")
    if not credenciais and not erros_conta:
        print("✗ nenhuma conta CAPAL ativa: cadastre em Ajustes › Contas CAPAL")
        return SAIDA_CONFIG

    fatias = carga.plano(args.inicio, fim, tipos)
    progresso = carga.Progresso(args.inicio, args.pasta_progresso)
    enviar = None if args.sem_enviar else app.enviar_lote  # type: ignore[union-attr]
    print(f"carga {args.inicio} a {fim}: {len(fatias)} fatia(s) por matrícula; progresso em {progresso.caminho}")
    tudo_ok = not erros_conta
    for c in credenciais:
        feitas = progresso.feitas(c.matricula)
        resultados = coletar_em_fatias(
            c,
            lambda: ClienteKugel(maximo_paginas_compras=carga.PAGINAS_COMPRAS_CARGA),
            fatias,
            enviar,
            feitas,
            lambda chave, m=c.matricula: progresso.concluir(m, chave),
        )
        for rf in resultados:
            r = rf.resultado
            gravou = (r.resposta_app or {}).get("status")
            ok = r.ok and (enviar is None or gravou == "concluida")
            detalhe = (
                r.erro
                or r.erro_envio
                or "; ".join(f"{t}: {e}" for t, e in r.erros_por_tipo.items())
                or "; ".join((r.resposta_app or {}).get("erros") or [])
            )
            tipos_txt = "+".join(str(t) for t in rf.fatia.tipos)
            print(
                f"{'✓' if ok else '✗'} matrícula {c.matricula:<8} {rf.fatia.inicio} a {rf.fatia.fim} "
                f"{tipos_txt:<24} {r.conferencia}  {detalhe}".rstrip()
            )
        restantes = [f for f in fatias if f.chave not in progresso.feitas(c.matricula)]
        if enviar is not None and restantes:
            tudo_ok = False
            print(f"    {len(restantes)} fatia(s) pendente(s): rode o mesmo comando de novo para retomar")
        elif enviar is None:
            tudo_ok = tudo_ok and all(rf.resultado.ok for rf in resultados)
        else:
            print("    carga completa")
    if app:
        app.fechar()
    return SAIDA_OK if tudo_ok else SAIDA_FALHA


def cmd_testar_pendentes(args: argparse.Namespace) -> int:
    try:
        app = _app(args)
        contas = [c for c in app.contas() if c.teste_solicitado or (args.matriculas and c.matricula in args.matriculas)]
        privada = cofre.chave_privada_local()
    except (ErroApp, cofre.CofreIndisponivel) as erro:
        print(f"✗ configuração: {erro}")
        return SAIDA_CONFIG
    if not contas:
        print("nenhum teste pendente")
        return SAIDA_OK
    credenciais, erros = credenciais_das_contas(contas, privada, pular_pausadas=False)
    falhou = False
    for matricula, erro in erros.items():
        app.registrar_teste(matricula, False, erro)
        print(f"✗ matrícula {matricula:<8} {erro}")
        falhou = True
    for c in credenciais:
        ok, erro = verificar_acesso(c, ClienteKugel)
        app.registrar_teste(c.matricula, ok, erro)
        print(f"{'✓' if ok else '✗'} matrícula {c.matricula:<8} {'acesso ok' if ok else erro}")
        falhou = falhou or not ok
    app.fechar()
    return SAIDA_FALHA if falhou else SAIDA_OK


def cmd_gerar_chaves(args: argparse.Namespace) -> int:
    if cofre.existe("chave-privada") and not args.substituir:
        publica = cofre.publica_spki_base64(cofre.chave_privada_local())
        print("Já existe um par de chaves nesta máquina (use --substituir para trocar; as senhas")
        print("gravadas no app deixarão de abrir e precisarão ser digitadas de novo).")
        print(f"\nCAPAL_CHAVE_PUBLICA (id {cofre.id_da_chave(publica)}):\n{publica}")
        return SAIDA_OK
    privada = cofre.gerar_par()
    caminho = cofre.guardar("chave-privada", cofre.privada_para_der(privada))
    publica = cofre.publica_spki_base64(privada)
    print(f"Chave privada guardada em {caminho} (protegida pelo Windows para o usuário {getpass.getuser()}).")
    print("Configure no app (Lovable › Settings › Secrets) o secret abaixo. Ele é público: pode ir no chat.")
    print(f"\nCAPAL_CHAVE_PUBLICA (id {cofre.id_da_chave(publica)}):\n{publica}")
    return SAIDA_OK


def cmd_configurar_token(_args: argparse.Namespace) -> int:
    token = getpass.getpass("CAPAL_SYNC_TOKEN (não aparece na tela): ").strip()
    if len(token) < 24:
        print("✗ token curto demais: use o mesmo valor longo configurado no app")
        return SAIDA_CONFIG
    caminho = cofre.guardar("token", token.encode())
    print(f"Token guardado em {caminho} (protegido pelo Windows).")
    return SAIDA_OK


def _saida_em_utf8() -> None:
    """Com a saída redirecionada (rotina), o Windows usa cp1252 e quebra em "✓" ou "−"."""
    for fluxo in (sys.stdout, sys.stderr):
        reconfigurar = getattr(fluxo, "reconfigure", None)
        if reconfigurar:
            reconfigurar(encoding="utf-8", errors="replace")


def main(argv: list[str] | None = None) -> int:
    _saida_em_utf8()
    p = argparse.ArgumentParser(description="Coletor CAPAL do Agro ERP")
    p.add_argument("--erp-url", default=None, help="endereço do app (padrão: variável ERP_URL)")
    sub = p.add_subparsers(dest="comando", required=True)

    c = sub.add_parser("coletar", help="baixa os dados das contas ativas e envia ao app")
    c.add_argument("--matriculas", type=_lista, default=None, help="separadas por vírgula (padrão: todas)")
    c.add_argument("--tipos", type=_lista, default=None, help=f"padrão: {','.join(TipoDado)}")
    c.add_argument("--inicio", type=date.fromisoformat, default=None, help=f"padrão: hoje − {JANELA_PADRAO_DIAS} dias")
    c.add_argument("--fim", type=date.fromisoformat, default=None, help="padrão: hoje")
    c.add_argument("--sem-enviar", action="store_true", help="teste de fumaça: baixa e confere, não envia ao app")
    c.add_argument(
        "--esqueleto",
        type=Path,
        default=None,
        metavar="PASTA",
        help="diagnóstico: grava por tipo só chaves e formatos dos campos (nenhum valor); implica --sem-enviar",
    )
    c.set_defaults(func=cmd_coletar)

    cg = sub.add_parser("carga", help="primeira carga de um período longo, em fatias, com retomada")
    cg.add_argument("--inicio", type=date.fromisoformat, required=True, help="ex.: 2026-01-01")
    cg.add_argument("--fim", type=date.fromisoformat, default=None, help="padrão: hoje")
    # R18: a carga grava muito; quem roda diz quais matrículas (ou --todas, de propósito)
    quais = cg.add_mutually_exclusive_group(required=True)
    quais.add_argument(
        "--matriculas", type=_lista, default=None, help="separadas por vírgula (obrigatório, ou --todas)"
    )
    quais.add_argument("--todas", action="store_true", help="todas as contas ativas (só depois da primeira conferida)")
    cg.add_argument("--tipos", type=_lista, default=None, help=f"padrão: {','.join(TipoDado)}")
    cg.add_argument("--sem-enviar", action="store_true", help="só baixa e confere; não envia nem marca progresso")
    cg.add_argument("--pasta-progresso", type=Path, default=None, help=argparse.SUPPRESS)
    cg.set_defaults(func=cmd_carga)

    t = sub.add_parser("testar-pendentes", help='atende os pedidos de "Testar acesso" da tela Ajustes')
    t.add_argument("--matriculas", type=_lista, default=None, help="testa estas também, mesmo sem pedido")
    t.set_defaults(func=cmd_testar_pendentes)

    g = sub.add_parser("gerar-chaves", help="cria o par de chaves do cofre (uma vez)")
    g.add_argument("--substituir", action="store_true", help="troca o par existente (invalida as senhas gravadas)")
    g.set_defaults(func=cmd_gerar_chaves)

    k = sub.add_parser("configurar-token", help="guarda o CAPAL_SYNC_TOKEN nesta máquina")
    k.set_defaults(func=cmd_configurar_token)

    args = p.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    return int(args.func(args))


if __name__ == "__main__":
    sys.exit(main())
