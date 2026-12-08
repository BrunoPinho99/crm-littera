-- ==============================================================================
-- 0019_whatsapp_e_crawler_escolas.sql
-- Preserva WhatsApp dedicado nas escolas e status explícito do crawler.
-- ==============================================================================

ALTER TABLE public.escolas
  ADD COLUMN IF NOT EXISTS whatsapp TEXT,
  ADD COLUMN IF NOT EXISTS crawl_status TEXT;
