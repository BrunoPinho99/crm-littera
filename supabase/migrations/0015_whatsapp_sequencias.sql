-- 0015_whatsapp_sequencias.sql
-- Suporte ao canal WhatsApp (Evolution API) nos passos de sequência e na fila de envios

-- 1. Adiciona coluna `canal` em sequencia_passos
ALTER TABLE public.sequencia_passos
  ADD COLUMN IF NOT EXISTS canal TEXT NOT NULL DEFAULT 'email';

ALTER TABLE public.sequencia_passos
  DROP CONSTRAINT IF EXISTS sequencia_passos_canal_check;

ALTER TABLE public.sequencia_passos
  ADD CONSTRAINT sequencia_passos_canal_check
  CHECK (canal IN ('email', 'whatsapp'));

-- 2. Permite tipo = 'whatsapp' em sequencia_passos
ALTER TABLE public.sequencia_passos
  DROP CONSTRAINT IF EXISTS sequencia_passos_tipo_check;

ALTER TABLE public.sequencia_passos
  ADD CONSTRAINT sequencia_passos_tipo_check
  CHECK (tipo IN ('email_novo', 'email_resposta', 'email_outro_contato', 'whatsapp'));

-- 3. Adiciona coluna `canal` e `provider_message_id` em fila_envios
ALTER TABLE public.fila_envios
  ADD COLUMN IF NOT EXISTS canal TEXT NOT NULL DEFAULT 'email';

ALTER TABLE public.fila_envios
  DROP CONSTRAINT IF EXISTS fila_envios_canal_check;

ALTER TABLE public.fila_envios
  ADD CONSTRAINT fila_envios_canal_check
  CHECK (canal IN ('email', 'whatsapp'));

ALTER TABLE public.fila_envios
  ADD COLUMN IF NOT EXISTS provider_message_id TEXT;

CREATE INDEX IF NOT EXISTS idx_fila_envios_canal_status
  ON public.fila_envios (canal, status, agendado_para);
