-- 0016_instagram_canal.sql
-- Suporte ao canal Instagram (prospecção semi-automática segura) em escolas, contatos, passos e fila

-- 1. Campos de Instagram em escolas e contatos
ALTER TABLE public.escolas
  ADD COLUMN IF NOT EXISTS instagram_url TEXT,
  ADD COLUMN IF NOT EXISTS instagram_handle TEXT;

ALTER TABLE public.contatos
  ADD COLUMN IF NOT EXISTS instagram_url TEXT;

CREATE INDEX IF NOT EXISTS idx_escolas_instagram_handle
  ON public.escolas (instagram_handle)
  WHERE instagram_handle IS NOT NULL;

-- 2. Permite canal/tipo 'instagram' em sequencia_passos e fila_envios
ALTER TABLE public.sequencia_passos
  DROP CONSTRAINT IF EXISTS sequencia_passos_canal_check;

ALTER TABLE public.sequencia_passos
  ADD CONSTRAINT sequencia_passos_canal_check
  CHECK (canal IN ('email', 'whatsapp', 'instagram'));

ALTER TABLE public.sequencia_passos
  DROP CONSTRAINT IF EXISTS sequencia_passos_tipo_check;

ALTER TABLE public.sequencia_passos
  ADD CONSTRAINT sequencia_passos_tipo_check
  CHECK (tipo IN ('email_novo', 'email_resposta', 'email_outro_contato', 'whatsapp', 'instagram'));

ALTER TABLE public.fila_envios
  DROP CONSTRAINT IF EXISTS fila_envios_canal_check;

ALTER TABLE public.fila_envios
  ADD CONSTRAINT fila_envios_canal_check
  CHECK (canal IN ('email', 'whatsapp', 'instagram'));
