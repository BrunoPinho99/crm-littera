-- ==============================================================================
-- 0021_cadencia_omnichannel_segura.sql
-- Fase 4: Cadência Omnichannel Segura (Brevo + WhatsApp Evolution + Follow-up)
-- Padrão Littera com foco nas 5 competências oficiais do INEP:
--   Dia 1   (ordem 1, dia 0): E-mail inicial via Brevo + gancho real
--   Dia 2/3 (ordem 2, +2d)  : WhatsApp via Evolution (somente número validado)
--   Dia 5   (ordem 3, +3d)  : E-mail de follow-up (simulados / ganho pedagógico)
--   Dia 8   (ordem 4, +3d)  : E-mail de encerramento curto
-- ==============================================================================

-- Garante compatibilidade das constraints de canal/tipo para email, whatsapp e instagram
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

DO $$
DECLARE
    v_seq_id UUID;
BEGIN
    SELECT id INTO v_seq_id
    FROM public.sequencias
    WHERE ativa = true
    ORDER BY criado_em ASC
    LIMIT 1;

    IF v_seq_id IS NULL THEN
        INSERT INTO public.sequencias (nome, ativa, modo_aprovacao)
        VALUES ('Cadência Omnichannel Padrão (Dia 1 · E-mail → Dia 3 · WhatsApp → Dia 5 · Simulados → Dia 8 · Encerramento)', true, false)
        RETURNING id INTO v_seq_id;
    ELSE
        UPDATE public.sequencias
        SET nome = 'Cadência Omnichannel Padrão (Dia 1 · E-mail → Dia 3 · WhatsApp → Dia 5 · Simulados → Dia 8 · Encerramento)'
        WHERE id = v_seq_id;
    END IF;

    -- Toque 1: Dia 1 (dias_apos_anterior = 0) — E-mail inicial Brevo + gancho
    INSERT INTO public.sequencia_passos (sequencia_id, ordem, dias_apos_anterior, tipo, canal, assunto_template, corpo_template, usar_ia, ativo)
    VALUES (
        v_seq_id,
        1,
        0,
        'email_novo',
        'email',
        'redações no padrão ENEM · {{escola}}',
        'Olá, {{primeiro_nome}}.\n\n{{gancho}}\n\nCriamos a Littera para apoiar escolas e cursinhos de {{cidade}} no volume de correções de redação, entregando devolutivas completas nas 5 competências oficiais do INEP sem sobrecarregar seus professores.\n\nAssim os alunos treinam toda semana, os custos operacionais caem e o desempenho em redação evolui rápido.\n\nTeria 15 minutos esta semana para conversarmos sobre o Ensino Médio e vestibulares da {{escola}}?\n\n{{link_agenda}}\n\n{{remetente}}',
        true,
        true
    ) ON CONFLICT (sequencia_id, ordem) DO UPDATE SET
        dias_apos_anterior = EXCLUDED.dias_apos_anterior,
        tipo = EXCLUDED.tipo,
        canal = EXCLUDED.canal,
        assunto_template = EXCLUDED.assunto_template,
        corpo_template = EXCLUDED.corpo_template,
        usar_ia = EXCLUDED.usar_ia,
        ativo = EXCLUDED.ativo;

    -- Toque 2: Dia 2/3 (+2 dias) — WhatsApp ponte (apenas WhatsApp ativo confirmado)
    INSERT INTO public.sequencia_passos (sequencia_id, ordem, dias_apos_anterior, tipo, canal, assunto_template, corpo_template, usar_ia, ativo)
    VALUES (
        v_seq_id,
        2,
        2,
        'whatsapp',
        'whatsapp',
        'WhatsApp · {{escola}}',
        'Olá, {{primeiro_nome}}! Tudo bem?\n\nEnviei um e-mail rápido sobre como apoiamos a {{escola}} na correção de redações nas 5 competências oficiais do INEP, reduzindo sobrecarga docente e elevando o desempenho dos alunos.\n\nFaz sentido conversarmos 10 minutos esta semana?',
        false,
        true
    ) ON CONFLICT (sequencia_id, ordem) DO UPDATE SET
        dias_apos_anterior = EXCLUDED.dias_apos_anterior,
        tipo = EXCLUDED.tipo,
        canal = EXCLUDED.canal,
        assunto_template = EXCLUDED.assunto_template,
        corpo_template = EXCLUDED.corpo_template,
        usar_ia = EXCLUDED.usar_ia,
        ativo = EXCLUDED.ativo;

    -- Toque 3: Dia 5 (+3 dias após Dia 2/3) — Follow-up foco em simulados / ganho pedagógico
    INSERT INTO public.sequencia_passos (sequencia_id, ordem, dias_apos_anterior, tipo, canal, assunto_template, corpo_template, usar_ia, ativo)
    VALUES (
        v_seq_id,
        3,
        3,
        'email_resposta',
        'email',
        'Re: redações no padrão ENEM · {{escola}}',
        'Olá, {{primeiro_nome}}.\n\nNos simulados, escolas parceiras têm economizado mais de 15 horas semanais da equipe pedagógica com correções detalhadas nas 5 competências do INEP.\n\nSe fizer sentido para o planejamento da {{escola}}, podemos rodar um simulado piloto sem custo em uma turma para você avaliar o ganho de tempo.\n\nQual dia funciona melhor?\n\n{{link_agenda}}\n\n{{remetente}}',
        false,
        true
    ) ON CONFLICT (sequencia_id, ordem) DO UPDATE SET
        dias_apos_anterior = EXCLUDED.dias_apos_anterior,
        tipo = EXCLUDED.tipo,
        canal = EXCLUDED.canal,
        assunto_template = EXCLUDED.assunto_template,
        corpo_template = EXCLUDED.corpo_template,
        usar_ia = EXCLUDED.usar_ia,
        ativo = EXCLUDED.ativo;

    -- Toque 4: Dia 8 (+3 dias após Dia 5) — Encerramento curto
    INSERT INTO public.sequencia_passos (sequencia_id, ordem, dias_apos_anterior, tipo, canal, assunto_template, corpo_template, usar_ia, ativo)
    VALUES (
        v_seq_id,
        4,
        3,
        'email_resposta',
        'email',
        'Re: redações no padrão ENEM · {{escola}}',
        'Olá, {{primeiro_nome}}.\n\nSei que a rotina na {{escola}} está corrida, então encerro meus contatos por aqui para não tomar seu tempo.\n\nSe quiser revisar correções nas 5 competências do ENEM e resultados de redação neste semestre, minha agenda segue aberta:\n\n{{link_agenda}}\n\nUm abraço e ótimo trabalho.\n\n{{remetente}}',
        false,
        true
    ) ON CONFLICT (sequencia_id, ordem) DO UPDATE SET
        dias_apos_anterior = EXCLUDED.dias_apos_anterior,
        tipo = EXCLUDED.tipo,
        canal = EXCLUDED.canal,
        assunto_template = EXCLUDED.assunto_template,
        corpo_template = EXCLUDED.corpo_template,
        usar_ia = EXCLUDED.usar_ia,
        ativo = EXCLUDED.ativo;

    -- Desativa eventual passo 5 legado mantendo FKs históricos íntegros em fila_envios
    UPDATE public.sequencia_passos
    SET ativo = false
    WHERE sequencia_id = v_seq_id AND ordem > 4;
END $$;
