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
| `… carga --inicio 2026-01-01 --matriculas 1234` | Primeira carga (ou recarga) de um período longo, em fatias; retoma se parar (ver abaixo). Exige `--matriculas` ou `--todas` |
| `… coletar --matriculas 1234 --inicio 2026-11-01` | Recarga curta de uma matrícula (o número é de exemplo) |
| `… coletar --sem-enviar` | Teste de fumaça: login, consultas e conferência, **nada vai ao app** |
| `… coletar --esqueleto <pasta>` | Diagnóstico: grava por tipo só as chaves e o formato dos campos (nenhum valor), mais uma consulta de contas a pagar em janela única para comparar com as fatias. Implica `--sem-enviar` |
| `… testar-pendentes` | Atende o botão "Testar acesso" da tela Ajustes |

Contas a pagar: a janela de vencimentos vai de 1 ano antes a 1 ano depois do
fim do período, consultada em fatias de 30 dias (como o portal), cerca de 25
consultas por matrícula.

## Primeira carga (desde 01/01/2026)

Decisão do Victor de 2026-12-03. Antes, com aprovação: remover os lançamentos
CAPAL que foram importados para a conta `bb` (SQL na entrega
`2026-12-03-decisoes-d1-d8`), senão eles aparecem em dobro.

```powershell
uv run python coletar_capal.py --erp-url <url> carga --inicio 2026-01-01 --matriculas <matrícula>
```

- **Fatias:** extrato e romaneios, um lote por mês; compras, um lote só (a
  consulta não filtra por data; até 110 páginas); contas a pagar e posições do
  dia, um lote no fim. Um login por matrícula.
- **Retomada:** cada fatia que o app gravou sem erro fica anotada em
  `%LOCALAPPDATA%\ZambiancoCapal\carga-<início>.json` (só matrícula e período,
  nenhum valor). Se parar (erro, queda, PC desligado), rode o mesmo comando:
  ele pula o que já foi. Repetir uma fatia não duplica nada no app.
- **Para na primeira fatia com problema** e sai com código 1; senha recusada
  pausa a conta, como na rotina.
- `--sem-enviar` faz o teste sem gravar nem anotar progresso.
- **Sempre com `--matriculas`** (ou `--todas`, de propósito): sem nenhum dos
  dois, o comando recusa.
- **Depois da carga de cada matrícula, antes da próxima:** rodar a coleta
  diária da mesma matrícula (`coletar --matriculas <m>`, janela de 35 dias) e
  exigir **zero lançamentos novos e zero divergências** no extrato. A chave do
  extrato é matrícula, data e `numSeq` da CAPAL; se a CAPAL numerar diferente
  conforme a janela consultada, a coleta diária mostra novos ou divergências.
  Nesse caso, parar e não carregar as outras matrículas.

Cuidados da coleta (revisão de 2026-12-03):

- **Janela da rotina:** sem `--inicio`, cada matrícula começa na última coleta
  boa que o app registrou (menos 2 dias de folga, no máximo 400 dias), ou em
  hoje − 35 dias se for mais antigo. PC desligado ou envio falho se recuperam
  na execução seguinte.
- **Senha recusada:** se a CAPAL recusa a senha (HTTP 401/403 no login), o app
  pausa a conta e o coletor deixa de tentar ("✗ … pausada", código de saída 1).
  A pausa sai quando a senha é digitada de novo em Ajustes ou o "Testar
  acesso" passa. Login nunca é repetido na mesma execução.
- **Falha passageira:** cada consulta tem uma pausa curta antes e uma nova
  tentativa em erro de conexão, HTTP 429 ou 5xx.
- **Contas a pagar:** toda resposta precisa trazer a linha `TOTAL` (a vazia
  também traz). Sem ela, o tipo vira erro e o app não grava nem baixa títulos.
- **`ERP_URL`** precisa ser `https://` (o token vai no cabeçalho).
- **Sem `uv` no PATH** (caso da rotina): rode `uv sync --frozen` uma vez e chame
  `.venv\Scripts\python.exe coletar_capal.py …` com caminhos completos, com o
  mesmo usuário do Windows que rodou `gerar-chaves`.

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
