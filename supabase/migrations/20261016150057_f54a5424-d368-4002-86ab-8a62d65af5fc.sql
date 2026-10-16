ALTER TABLE public.importacoes DROP CONSTRAINT importacoes_tipo_check;
ALTER TABLE public.importacoes ADD CONSTRAINT importacoes_tipo_check CHECK (tipo = ANY (ARRAY['extrato_ofx','extrato_csv','nota_xml','webhook','planilha_csv','planilha_xlsx']));
ALTER TABLE public.importacoes
  ADD COLUMN IF NOT EXISTS modulo text,
  ADD COLUMN IF NOT EXISTS tipo_dado text,
  ADD COLUMN IF NOT EXISTS destino text,
  ADD COLUMN IF NOT EXISTS matricula text,
  ADD COLUMN IF NOT EXISTS usuario text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'concluida',
  ADD COLUMN IF NOT EXISTS chave_envio text;
CREATE UNIQUE INDEX IF NOT EXISTS importacoes_chave_envio_key ON public.importacoes (chave_envio) WHERE chave_envio IS NOT NULL;