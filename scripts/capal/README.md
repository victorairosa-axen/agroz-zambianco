# Coletor CAPAL

Baixa os dados do cooperado na CAPAL (ERP Kugel, aplicativo "Área do cooperado")
e envia ao Agro ERP. Mesmo desenho do coletor de NF-e (`../README.md`): a
consulta roda numa máquina no **Brasil** (a CAPAL recusa conexões de fora) e
empurra o resultado para o app.

```
  máquina do coletor (Brasil)                          Agro ERP (Lovable)
  ┌──────────────────────────────┐                   ┌───────────────────────────────┐
  │ GET contas (senha cifrada)   │ ◀── x-capal-token │ /api/capal/coletor/contas     │
  │ decifra com a chave privada  │                   │                               │
  │ login + 7 consultas na CAPAL │                   │                               │
  │ POST lote por matrícula      │ ──▶ x-capal-token │ /api/capal/sincronizar        │
  └──────────────────────────────┘                   └───────────────────────────────┘
```

## Senhas: o app só cifra, só esta máquina decifra

- `gerar-chaves` cria um par RSA-3072. A chave privada fica em
  `%LOCALAPPDATA%\ZambiancoCapal\chave-privada.bin`, protegida pelo Windows
  (DPAPI) para o usuário que roda o coletor. A chave pública vira o secret
  `CAPAL_CHAVE_PUBLICA` do app.
- Em **Ajustes › Contas CAPAL** o navegador cifra a senha com a chave pública
  (RSA-OAEP/SHA-256, junto com a matrícula) antes de enviar. O servidor e o
  banco guardam só o texto cifrado; nenhuma rota devolve senha em claro.
- O coletor busca as contas com o token e abre as senhas aqui.
- Trocar o par de chaves (`gerar-chaves --substituir`) invalida as senhas
  gravadas: é preciso digitá-las de novo em Ajustes.

## Instalação (uma vez)

```powershell
cd scripts\capal
uv sync --frozen
uv run python coletar_capal.py gerar-chaves        # mostra a CAPAL_CHAVE_PUBLICA
uv run python coletar_capal.py configurar-token    # pede o CAPAL_SYNC_TOKEN sem mostrar
```

No app (Lovable › Settings › Secrets): `CAPAL_SYNC_TOKEN` (o mesmo valor),
`CAPAL_CHAVE_PUBLICA` e `SERVICE_ROLE_KEY`.

## Uso

| Comando | Para quê |
|---|---|
| `uv run python coletar_capal.py --erp-url <url> coletar` | Rotina diária: todas as contas ativas, últimos 35 dias |
| `… coletar --matriculas 8060 --inicio 2026-01-01` | Primeira carga ou recarga de um período |
| `… coletar --sem-enviar` | Teste de fumaça: login, consultas e conferência, **nada vai ao app** |
| `… coletar --esqueleto <pasta>` | Diagnóstico: grava por tipo só as chaves e o formato dos campos (nenhum valor), mais uma consulta de contas a pagar em janela única para comparar com as fatias. Implica `--sem-enviar` |
| `… testar-pendentes` | Atende o botão "Testar acesso" da tela Ajustes |

Contas a pagar: a janela de vencimentos vai de 1 ano antes a 1 ano depois do
fim do período, consultada em fatias de 30 dias (como o portal), cerca de 25
consultas por matrícula.

`ERP_URL` no ambiente substitui `--erp-url`. Para o teste de fumaça antes de
haver contas no app, `CAPAL_CREDENCIAIS='{"<matrícula>": {"senha": "…"}}'`
fornece a senha direto pelo ambiente (nunca salve isso em arquivo).

**Código de saída:** `0` tudo certo · `1` alguma matrícula falhou, ficou
parcial ou o envio ao app falhou · `2` configuração ausente ou inválida
(nada foi coletado). A rotina deve avisar quando o código for diferente de 0.

A saída mostra só quantidades e se as somas fecham; nunca valores nem senha.
"em aberto × saldos" compara a soma dos títulos lidos com o vencido + a vencer
da posição de saldos da CAPAL: "NÃO confere" com 0 títulos indica que a leitura
de contas a pagar perdeu títulos (ou que há vencido de mais de 1 ano).

## Testes (sem rede)

```powershell
uv run pytest -q
uv run ruff check .
```

`analisar_har.py` resume uma captura do portal sem senha, sessão nem valores
(para mapear consultas novas).
