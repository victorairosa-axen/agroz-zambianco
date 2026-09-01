# Captura automática das NF-e da SEFAZ

As notas destinadas aos CPFs/CNPJs da família são baixadas da SEFAZ pela
distribuição DFe, que exige **mTLS com o certificado A1 (.pfx)** do
destinatário. A chave privada do certificado não sai da máquina onde ele está
instalado — por isso a consulta continua no **coletor**, e o que passa a ser
automático é o caminho coletor → sistema.

```
  coletor (máquina com os .pfx)                   Agro ERP
  ┌───────────────────────────┐                ┌──────────────────────────┐
  │ consulta a SEFAZ (mTLS)   │                │ POST /api/nfe/sincronizar│
  │ grava em dados.db         │ ── HTTPS ────▶ │ grava e registra a       │
  │ sincronizar_nfe.py        │   x-nfe-token  │ varredura                │
  └───────────────────────────┘                └──────────────────────────┘
          agendador do SO                        tela NF-e › Certificados
```

## 1. Token no servidor

Crie o secret **`NFE_SYNC_TOKEN`** no ambiente do sistema (no Lovable:
Settings → Secrets) com um valor aleatório e longo. Sem ele a rota fica
fechada e responde 503 — um endpoint de ingestão aberto aceitaria nota de
qualquer origem.

Para gerar um token:

```bash
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

## 2. Teste manual no coletor

Na máquina do coletor, na pasta onde fica o `dados.db`:

```bash
set ERP_URL=https://seu-sistema.lovable.app
set NFE_SYNC_TOKEN=o-token-que-voce-gerou
python sincronizar_nfe.py
```

(no Linux/macOS use `export` no lugar de `set`)

A primeira execução envia a base inteira; as seguintes mandam só o que mudou,
usando a marca d'água gravada em `.sincronizacao.json` ao lado do banco.
Reenviar é sempre seguro: a chave de acesso é a chave primária no servidor,
então nada duplica — `--tudo` força o reenvio completo quando quiser conferir.

## 3. Agendamento

### Windows (Agendador de Tarefas)

Crie `sincronizar_nfe.bat` na pasta do coletor:

```bat
@echo off
cd /d "%~dp0"
set ERP_URL=https://seu-sistema.lovable.app
set NFE_SYNC_TOKEN=o-token-que-voce-gerou
python sincronizar_nfe.py >> sincronizacao.log 2>&1
```

Registre a tarefa (PowerShell como administrador, uma vez só) — a cada hora:

```powershell
schtasks /create /tn "Zambianco - Sincronizar NF-e" ^
  /tr "C:\caminho\do\coletor\sincronizar_nfe.bat" ^
  /sc hourly /ru "%USERNAME%" /rl HIGHEST
```

Para conferir depois: `schtasks /query /tn "Zambianco - Sincronizar NF-e"`.

### Linux (cron)

```cron
0 * * * * cd /opt/coletor && ERP_URL=https://seu-sistema.lovable.app NFE_SYNC_TOKEN=o-token python3 sincronizar_nfe.py >> sincronizacao.log 2>&1
```

### Linux (systemd timer)

`/etc/systemd/system/nfe-sync.service`:

```ini
[Unit]
Description=Sincroniza NF-e do coletor com o Agro ERP

[Service]
Type=oneshot
WorkingDirectory=/opt/coletor
Environment=ERP_URL=https://seu-sistema.lovable.app
Environment=NFE_SYNC_TOKEN=o-token-que-voce-gerou
ExecStart=/usr/bin/python3 /opt/coletor/sincronizar_nfe.py
```

`/etc/systemd/system/nfe-sync.timer`:

```ini
[Unit]
Description=Sincroniza NF-e de hora em hora

[Timer]
OnCalendar=hourly
Persistent=true

[Install]
WantedBy=timers.target
```

```bash
sudo systemctl enable --now nfe-sync.timer
```

`Persistent=true` faz a varredura perdida rodar assim que a máquina voltar —
importante para o computador do escritório, que passa a noite desligado.

## 4. Acompanhamento

Em **NF-e Recebidas › Certificados** o sistema mostra, por certificado, a
última varredura, quantas notas vieram nela e se a captura está em dia
(até 24 h), atrasada ou com erro. O painel se atualiza sozinho a cada minuto.

## Diagnóstico

| Mensagem | O que fazer |
|---|---|
| `Sincronização da SEFAZ desativada` (503) | Falta o secret `NFE_SYNC_TOKEN` no servidor |
| `Token de sincronização inválido` (401) | O token do coletor não bate com o do servidor |
| `Certificado "X" não cadastrado` (422) | O nome no `dados.db` difere do cadastrado — confira em Certificados |
| `sem conexão com …` | A máquina do coletor não alcança o sistema (rede/proxy/firewall) |

O script devolve código de saída 1 quando algum certificado falha, então o
agendador consegue sinalizar o erro. O log fica em `sincronizacao.log`.
