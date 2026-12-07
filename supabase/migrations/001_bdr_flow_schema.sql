-- ==============================================================================
-- Migration: 001_bdr_flow_schema.sql
-- Modelo centrado em Escolas, Decisores, Mensagens Unificadas e Reuniões (Littera)
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tipos Enumerados (idempotentes)
DO $$ BEGIN
  CREATE TYPE public.school_segment AS ENUM ('ensino_medio', 'cursinho', 'ambos');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.school_status AS ENUM (
    'minerada',
    'na_cadencia',
    'contato_enviado',
    'respondeu',
    'reuniao_agendada',
    'descartada'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.message_channel AS ENUM ('email', 'whatsapp');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.message_direction AS ENUM ('outbound', 'inbound');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.sender_type AS ENUM ('agent', 'human', 'lead');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.delivery_status AS ENUM (
    'queued',
    'sent',
    'delivered',
    'opened',
    'replied',
    'failed'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.meeting_status AS ENUM ('scheduled', 'completed', 'no_show');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. Tabela schools (Escolas mineradas)
CREATE TABLE IF NOT EXISTS public.schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  segment public.school_segment NOT NULL DEFAULT 'ensino_medio',
  estimated_students INTEGER NOT NULL DEFAULT 0,
  website TEXT,
  instagram TEXT,
  fit_score INTEGER NOT NULL DEFAULT 0 CHECK (fit_score >= 0 AND fit_score <= 100),
  pain_point_summary TEXT NOT NULL DEFAULT '',
  status public.school_status NOT NULL DEFAULT 'minerada',
  cadence_id UUID,
  current_step_label TEXT NOT NULL DEFAULT 'Aguardando início',
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_schools_status ON public.schools (status);
CREATE INDEX IF NOT EXISTS idx_schools_fit_score ON public.schools (fit_score DESC);
CREATE INDEX IF NOT EXISTS idx_schools_last_activity ON public.schools (last_activity_at DESC);

-- 3. Tabela decision_makers (Decisores vinculados à escola)
CREATE TABLE IF NOT EXISTS public.decision_makers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL,
  email TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT false,
  whatsapp TEXT,
  whatsapp_verified BOOLEAN NOT NULL DEFAULT false,
  linkedin_url TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_decision_makers_school ON public.decision_makers (school_id);
CREATE INDEX IF NOT EXISTS idx_decision_makers_primary ON public.decision_makers (school_id, is_primary);

-- 4. Tabela messages (Timeline unificada WhatsApp + E-mail)
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  decision_maker_id UUID NOT NULL REFERENCES public.decision_makers(id) ON DELETE CASCADE,
  channel public.message_channel NOT NULL,
  direction public.message_direction NOT NULL,
  sender_type public.sender_type NOT NULL,
  subject TEXT,
  body TEXT NOT NULL,
  delivery_status public.delivery_status NOT NULL DEFAULT 'sent',
  opened_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_school_created ON public.messages (school_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_messages_decision_maker ON public.messages (decision_maker_id);

-- 5. Tabela meetings (Reuniões agendadas)
CREATE TABLE IF NOT EXISTS public.meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  decision_maker_id UUID NOT NULL REFERENCES public.decision_makers(id) ON DELETE CASCADE,
  scheduled_for TIMESTAMPTZ NOT NULL,
  meeting_link TEXT,
  notes TEXT,
  status public.meeting_status NOT NULL DEFAULT 'scheduled',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_meetings_school ON public.meetings (school_id);
CREATE INDEX IF NOT EXISTS idx_meetings_scheduled_for ON public.meetings (scheduled_for ASC);

-- 6. Segurança (RLS) para usuários autenticados do workspace
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decision_makers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "schools_authenticated_all" ON public.schools;
CREATE POLICY "schools_authenticated_all"
  ON public.schools FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "decision_makers_authenticated_all" ON public.decision_makers;
CREATE POLICY "decision_makers_authenticated_all"
  ON public.decision_makers FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "messages_authenticated_all" ON public.messages;
CREATE POLICY "messages_authenticated_all"
  ON public.messages FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "meetings_authenticated_all" ON public.meetings;
CREATE POLICY "meetings_authenticated_all"
  ON public.meetings FOR ALL TO authenticated
  USING (true) WITH CHECK (true);
