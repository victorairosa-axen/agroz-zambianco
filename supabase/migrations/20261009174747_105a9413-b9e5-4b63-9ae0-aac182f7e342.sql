ALTER TABLE public.insumos ADD COLUMN IF NOT EXISTS observacoes text;

CREATE TABLE public.manutencao_anexos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manutencao_id uuid NOT NULL REFERENCES public.manutencoes(id) ON DELETE CASCADE,
  nome_arquivo text NOT NULL,
  caminho text NOT NULL UNIQUE,
  tipo_mime text,
  tamanho_bytes integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX manutencao_anexos_manutencao_idx ON public.manutencao_anexos(manutencao_id);
GRANT SELECT, INSERT, DELETE ON public.manutencao_anexos TO authenticated;
GRANT ALL ON public.manutencao_anexos TO service_role;
ALTER TABLE public.manutencao_anexos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Usuarios autenticados gerenciam anexos" ON public.manutencao_anexos
  FOR ALL TO authenticated USING (true) WITH CHECK (true);