ALTER TABLE public.capal_matriculas ALTER COLUMN matricula DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS capal_matriculas_ano_mat_mes_uk ON public.capal_matriculas (ano, matricula, mes) NULLS NOT DISTINCT;

CREATE TABLE public.titulos_financeiros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo text NOT NULL CHECK (tipo IN ('pagar','receber')),
  contraparte text,
  documento text,
  descricao text,
  data_emissao date,
  data_vencimento date,
  valor_titulo numeric NOT NULL,
  valor_pago numeric NOT NULL DEFAULT 0,
  valor_pendente numeric NOT NULL DEFAULT 0,
  status_original text,
  situacao text NOT NULL CHECK (situacao IN ('pendente','parcial','quitado')),
  matricula_origem text,
  chave text NOT NULL,
  importacao_id uuid REFERENCES public.importacoes(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tipo, chave)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.titulos_financeiros TO anon, authenticated;
GRANT ALL ON public.titulos_financeiros TO service_role;
ALTER TABLE public.titulos_financeiros ENABLE ROW LEVEL SECURITY;
CREATE POLICY full_access_titulos_financeiros ON public.titulos_financeiros FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE INDEX titulos_financeiros_tipo_venc_idx ON public.titulos_financeiros (tipo, data_vencimento);
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.titulos_financeiros FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();