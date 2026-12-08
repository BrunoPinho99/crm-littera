-- ==============================================================================
-- 0018_rastreamento_brevo_fila.sql
-- Rastreamento ponta a ponta dos envios Brevo em fila_envios e interacoes.
-- ==============================================================================

-- 1. Colunas de rastreamento de entrega/abertura/bounce em fila_envios
ALTER TABLE public.fila_envios
  ADD COLUMN IF NOT EXISTS delivery_status TEXT,
  ADD COLUMN IF NOT EXISTS delivery_evento_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivery_detalhes JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_fila_envios_provider_message_id
  ON public.fila_envios(provider_message_id)
  WHERE provider_message_id IS NOT NULL;

-- 2. Permite registrar erros HTTP/API do Brevo em interacoes sem violar o CHECK
ALTER TABLE public.interacoes
  DROP CONSTRAINT IF EXISTS interacoes_tipo_check;

ALTER TABLE public.interacoes
  ADD CONSTRAINT interacoes_tipo_check
  CHECK (tipo IN (
    'email_enviado', 'email_erro', 'email_respondido', 'email_bounce', 'email_aberto',
    'email_resposta_automatica', 'descadastro', 'whatsapp', 'instagram',
    'ligacao', 'reuniao_agendada', 'reuniao_realizada', 'nota', 'mudanca_status'
  ));

-- 3. Atualiza a view mensagens_enviadas para considerar 'bloqueado' como bounce na proteção de caixas
CREATE OR REPLACE VIEW public.mensagens_enviadas
WITH (security_invoker = true) AS
SELECT
  i.id,
  i.caixa_envio_id AS caixa_id,
  i.escola_id,
  i.contato_id,
  i.criado_em AS enviado_em,
  CASE
    WHEN i.metadata->>'status_entrega' IN ('bounce_permanente', 'email_invalido', 'bloqueado') THEN 'bounce'
    ELSE COALESCE(i.metadata->>'status_entrega', 'enviado')
  END AS status
FROM public.interacoes i
WHERE i.tipo = 'email_enviado'
  AND COALESCE((i.metadata->>'isTeste')::boolean, false) = false;

GRANT SELECT ON public.mensagens_enviadas TO authenticated, service_role;
