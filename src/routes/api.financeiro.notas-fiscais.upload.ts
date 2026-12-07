import { createFileRoute } from "@tanstack/react-router";
import {
  getSupabase,
  getSupabaseAdmin,
  json,
  handle,
  ok,
  ApiError,
  anthropicApiKey,
} from "@/lib/db.server";

/** Extrai dados da nota fiscal em PDF via API da Anthropic (Claude). */
async function extrairNotaFiscal(pdfBase64: string): Promise<Record<string, unknown> | null> {
  const apiKey = anthropicApiKey();
  if (!apiKey) {
    console.warn("ANTHROPIC_API_KEY não configurada. Pulando extração AI.");
    return null;
  }

  const systemPrompt = `Você é um especialista em extração de dados de notas fiscais brasileiras.
Analise o PDF da nota fiscal e extraia as seguintes informações em formato JSON:

{
  "fornecedor": "nome do fornecedor",
  "cnpj_fornecedor": "CNPJ do fornecedor",
  "data_emissao": "YYYY-MM-DD",
  "numero_nota": "número da nota",
  "valor_total": 0.00,
  "itens": [
    {
      "descricao": "nome do item/insumo",
      "quantidade": 0.00,
      "unidade": "unidade de medida (kg, L, un, etc)",
      "valor_unitario": 0.00,
      "valor_total": 0.00
    }
  ]
}

Regras:
- Valores monetários como números decimais (float), não strings
- Datas no formato ISO YYYY-MM-DD
- Se algum campo não for encontrado, use null
- Retorne APENAS o JSON, sem texto adicional`;

  const resposta = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 4096,
      system: systemPrompt,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "document",
              source: { type: "base64", media_type: "application/pdf", data: pdfBase64 },
            },
            { type: "text", text: "Extraia os dados desta nota fiscal conforme as instruções." },
          ],
        },
      ],
    }),
  });
  if (!resposta.ok) throw new Error(`Anthropic API ${resposta.status}`);
  const corpo = (await resposta.json()) as { content: { text?: string }[] };
  const texto = corpo.content[0]?.text ?? "";

  try {
    return JSON.parse(texto) as Record<string, unknown>;
  } catch {
    const bloco = texto.includes("```json")
      ? texto.split("```json")[1]?.split("```")[0]
      : texto.includes("```")
        ? texto.split("```")[1]
        : null;
    if (bloco) return JSON.parse(bloco.trim()) as Record<string, unknown>;
    throw new Error("Não foi possível extrair JSON da resposta do Claude");
  }
}

function paraBase64(bytes: Uint8Array): string {
  let binario = "";
  const bloco = 0x8000;
  for (let i = 0; i < bytes.length; i += bloco) {
    binario += String.fromCharCode(...bytes.subarray(i, i + bloco));
  }
  return btoa(binario);
}

export const Route = createFileRoute("/api/financeiro/notas-fiscais/upload")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handle(async () => {
          const sb = getSupabase();
          const form = await request.formData();
          const file = form.get("file");
          if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".pdf")) {
            throw new ApiError(400, "Apenas arquivos PDF são aceitos");
          }

          const conteudo = new Uint8Array(await file.arrayBuffer());
          const nomeLimpo = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const filePath = `notas/${crypto.randomUUID()}_${nomeLimpo}`;

          const upload = await getSupabaseAdmin()
            .storage.from("notas-fiscais")
            .upload(filePath, conteudo, { contentType: "application/pdf" });
          if (upload.error) {
            throw new ApiError(500, `Erro ao salvar arquivo no storage: ${upload.error.message}`);
          }
          const arquivoUrl = `notas-fiscais/${filePath}`;

          let extraido: Record<string, unknown> | null = null;
          try {
            extraido = await extrairNotaFiscal(paraBase64(conteudo));
          } catch (e) {
            console.warn("Falha na extração AI:", e);
          }

          const rows = ok(
            await sb
              .from("notas_fiscais")
              .insert({ arquivo_url: arquivoUrl, extraido_json: extraido, validado: false })
              .select(),
          );
          return json(rows[0], 201);
        }),
    },
  },
});
