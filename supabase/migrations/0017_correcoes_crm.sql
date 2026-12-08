-- ==============================================================================
-- 0017_correcoes_crm.sql
-- Corrige divergências entre o código (src/) e o banco que faziam inserts/consultas
-- falharem em silêncio. Idempotente: pode ser executada mais de uma vez.
-- ==============================================================================

-- 1. Tipos de interação usados pelo código e recusados pelo CHECK antigo
--    ('instagram' em /fila e 'email_resposta_automatica' no leitor de respostas)
ALTER TABLE public.interacoes
  DROP CONSTRAINT IF EXISTS interacoes_tipo_check;

ALTER TABLE public.interacoes
  ADD CONSTRAINT interacoes_tipo_check
  CHECK (tipo IN (
    'email_enviado', 'email_respondido', 'email_bounce', 'email_aberto',
    'email_resposta_automatica', 'descadastro', 'whatsapp', 'instagram',
    'ligacao', 'reuniao_agendada', 'reuniao_realizada', 'nota', 'mudanca_status'
  ));

-- 2. Modelos de e-mail gravados com "\n" literal (barra + n) em vez de quebra de linha.
--    O seed de 0010 usou strings '...' comuns, então os e-mails sairiam num bloco só.
UPDATE public.sequencia_passos
SET corpo_template = replace(corpo_template, '\n', E'\n')
WHERE position('\n' IN corpo_template) > 0;

UPDATE public.sequencia_passos
SET assunto_template = replace(assunto_template, '\n', ' ')
WHERE position('\n' IN assunto_template) > 0;

-- 3. Colunas que o monitoramento de entregabilidade grava/consulta em caixas_envio
ALTER TABLE public.caixas_envio
  ADD COLUMN IF NOT EXISTS motivo_desativacao TEXT,
  ADD COLUMN IF NOT EXISTS atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now();

-- 4. Views de métricas usadas por /saude, alertas e proteção de entregabilidade.
--    O código consultava tabelas 'mensagens_enviadas' e 'respostas_recebidas' que
--    nunca foram criadas; as views derivam os números das tabelas reais.
CREATE OR REPLACE VIEW public.mensagens_enviadas
WITH (security_invoker = true) AS
SELECT
  i.id,
  i.caixa_envio_id AS caixa_id,
  i.escola_id,
  i.contato_id,
  i.criado_em AS enviado_em,
  CASE
    WHEN i.metadata->>'status_entrega' IN ('bounce_permanente', 'email_invalido') THEN 'bounce'
    ELSE COALESCE(i.metadata->>'status_entrega', 'enviado')
  END AS status
FROM public.interacoes i
WHERE i.tipo = 'email_enviado'
  AND COALESCE((i.metadata->>'isTeste')::boolean, false) = false;

CREATE OR REPLACE VIEW public.respostas_recebidas
WITH (security_invoker = true) AS
SELECT
  r.id,
  r.escola_id,
  r.contato_id,
  r.classificacao,
  r.recebido_em,
  c.email AS caixa_email
FROM public.respostas r
LEFT JOIN public.caixas_envio c ON c.id = r.caixa_envio_id;

GRANT SELECT ON public.mensagens_enviadas TO authenticated, service_role;
GRANT SELECT ON public.respostas_recebidas TO authenticated, service_role;

-- 5. A fila do motor só deve despachar automaticamente e-mail e WhatsApp.
--    Instagram é sempre manual (o operador confirma a DM em /fila).
CREATE OR REPLACE FUNCTION public.obter_fila_envios_aprovados_para_envio(p_limite INT DEFAULT 10)
RETURNS SETOF public.fila_envios
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT *
    FROM public.fila_envios
    WHERE status = 'aprovado'
      AND canal IN ('email', 'whatsapp')
      AND agendado_para <= now()
    ORDER BY agendado_para ASC
    LIMIT p_limite
    FOR UPDATE SKIP LOCKED;
END;
$$;

-- 6. O cron de sequências roda 1x por dia útil pela Vercel (vercel.json, 09:00 BRT).
--    Remove o agendamento de 10 em 10 minutos criado pela 0011, se ele existir.
DO $$
BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    PERFORM cron.unschedule(jobname)
    FROM cron.job
    WHERE jobname = 'motor_sequencias_littera';
  END IF;
END $$;
