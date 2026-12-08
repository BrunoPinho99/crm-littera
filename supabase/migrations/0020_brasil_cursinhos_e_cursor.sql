-- ==============================================================================
-- 0020_brasil_cursinhos_e_cursor.sql
-- Suporte à captação nacional (escolas EM >= 80 + cursinhos ENEM),
-- cursor persistente de buscas no Google Places e score com WhatsApp / Cursinhos.
-- ==============================================================================

-- 1. Segmentação explícita do ICP em escolas (escola_em | cursinho)
ALTER TABLE public.escolas
  ADD COLUMN IF NOT EXISTS tipo_icp TEXT NOT NULL DEFAULT 'escola_em';

ALTER TABLE public.escolas
  DROP CONSTRAINT IF EXISTS escolas_tipo_icp_check;

ALTER TABLE public.escolas
  ADD CONSTRAINT escolas_tipo_icp_check
  CHECK (tipo_icp IN ('escola_em', 'cursinho'));

CREATE INDEX IF NOT EXISTS idx_escolas_tipo_icp_qualif
  ON public.escolas (tipo_icp, status_qualificacao, status_funil, score DESC NULLS LAST);

-- 2. Cursor persistente de rodízio para captação de cursinhos no Google Places
CREATE TABLE IF NOT EXISTS public.prospeccao_cursor (
    chave TEXT PRIMARY KEY,
    cidade TEXT,
    uf CHAR(2),
    termo TEXT,
    indice_cidade INT NOT NULL DEFAULT 0,
    indice_termo INT NOT NULL DEFAULT 0,
    paginas_consultadas INT NOT NULL DEFAULT 0,
    total_descobertos INT NOT NULL DEFAULT 0,
    detalhes JSONB NOT NULL DEFAULT '{}'::jsonb,
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.prospeccao_cursor ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "prospeccao_cursor_authorized_policy" ON public.prospeccao_cursor;
CREATE POLICY "prospeccao_cursor_authorized_policy"
    ON public.prospeccao_cursor FOR ALL
    TO authenticated
    USING (public.is_usuario_autorizado())
    WITH CHECK (public.is_usuario_autorizado());

-- 3. Atualiza calcular_score para contemplar WhatsApp e Cursinhos Pré-Vestibular/ENEM
CREATE OR REPLACE FUNCTION public.calcular_score(p_escola_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_escola RECORD;
    v_score int := 0;
    v_criterios jsonb := '[]'::jsonb;
    v_novo_status text;

    v_em_faixa1_min numeric;
    v_em_faixa1_pts numeric;
    v_em_faixa2_min numeric;
    v_em_faixa2_pts numeric;
    v_em_faixa3_min numeric;
    v_em_faixa3_pts numeric;
    v_pts_decisor_email numeric;
    v_pts_mantenedor_email numeric;
    v_pts_decisor_sem_email numeric;
    v_pts_email_inst numeric;
    v_pts_email_generico numeric;
    v_pts_rede numeric;
    v_pts_site numeric;
    v_pts_google numeric;
    v_google_nota_min numeric;
    v_google_avaliacoes_min numeric;
    v_pts_telefone numeric;
    v_pts_regiao numeric;
    v_regiao_uf text;
    v_score_minimo numeric;

    v_tem_decisor_em_email bool := false;
    v_tem_mantenedor_email bool := false;
    v_tem_qualquer_decisor bool := false;
    v_email_geral_liberado bool := false;
    v_dom_email_geral text := '';
    v_eh_generico_geral bool := false;
    v_qtd_emails_liberados int := 0;
    v_qtd_emails_genericos int := 0;
    v_tem_email_liberado bool := false;
    v_dom text;
    v_cursinho_pts int := 0;
    r_c RECORD;
BEGIN
    SELECT * INTO v_escola FROM public.escolas WHERE id = p_escola_id;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'em_faixa1_min'), 40) INTO v_em_faixa1_min;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'em_faixa1_pts'), 10) INTO v_em_faixa1_pts;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'em_faixa2_min'), 100) INTO v_em_faixa2_min;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'em_faixa2_pts'), 20) INTO v_em_faixa2_pts;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'em_faixa3_min'), 200) INTO v_em_faixa3_min;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'em_faixa3_pts'), 30) INTO v_em_faixa3_pts;

    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'decisor_em_ou_diretor_email_valido'), 30) INTO v_pts_decisor_email;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'mantenedor_email_valido'), 20) INTO v_pts_mantenedor_email;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'decisor_sem_email'), 8) INTO v_pts_decisor_sem_email;

    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'email_institucional_dominio_proprio'), 10) INTO v_pts_email_inst;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'email_so_generico'), -5) INTO v_pts_email_generico;

    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'rede'), 10) INTO v_pts_rede;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'site'), 5) INTO v_pts_site;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'google_bom'), 5) INTO v_pts_google;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'google_nota_min'), 4.3) INTO v_google_nota_min;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'google_avaliacoes_min'), 50) INTO v_google_avaliacoes_min;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'telefone'), 5) INTO v_pts_telefone;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'regiao_prioritaria'), 5) INTO v_pts_regiao;
    SELECT coalesce((SELECT valor_texto FROM public.config_score WHERE chave = 'regiao_prioritaria_uf'), 'DF') INTO v_regiao_uf;
    SELECT coalesce((SELECT valor FROM public.config_score WHERE chave = 'score_minimo_qualificado'), 60) INTO v_score_minimo;

    -- 1. Porte: Matrículas EM (Censo) OU Demanda Google Places para Cursinho ENEM
    IF coalesce(v_escola.matriculas_em, 0) >= v_em_faixa3_min THEN
        v_score := v_score + v_em_faixa3_pts::int;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'Matrículas EM (Faixa 3)',
            'pontos', v_em_faixa3_pts,
            'motivo', format('Possui %s matrículas no Ensino Médio (>= %s)', v_escola.matriculas_em, v_em_faixa3_min)
        );
    ELSIF coalesce(v_escola.matriculas_em, 0) >= v_em_faixa2_min THEN
        v_score := v_score + v_em_faixa2_pts::int;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'Matrículas EM (Faixa 2)',
            'pontos', v_em_faixa2_pts,
            'motivo', format('Possui %s matrículas no Ensino Médio (>= %s)', v_escola.matriculas_em, v_em_faixa2_min)
        );
    ELSIF coalesce(v_escola.matriculas_em, 0) >= v_em_faixa1_min THEN
        v_score := v_score + v_em_faixa1_pts::int;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'Matrículas EM (Faixa 1)',
            'pontos', v_em_faixa1_pts,
            'motivo', format('Possui %s matrículas no Ensino Médio (>= %s)', v_escola.matriculas_em, v_em_faixa1_min)
        );
    ELSIF v_escola.tipo_icp = 'cursinho' AND upper(coalesce(v_escola.situacao_cadastral, 'ATIVA')) = 'ATIVA' THEN
        IF coalesce(v_escola.google_avaliacoes, 0) >= 100 THEN
            v_cursinho_pts := 30;
        ELSIF coalesce(v_escola.google_avaliacoes, 0) >= 30 THEN
            v_cursinho_pts := 20;
        ELSE
            v_cursinho_pts := 15;
        END IF;
        v_score := v_score + v_cursinho_pts;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'Cursinho Pré-Vestibular / ENEM Ativo',
            'pontos', v_cursinho_pts,
            'motivo', format('Cursinho ativo confirmado (%s avaliações no Google)', coalesce(v_escola.google_avaliacoes, 0))
        );
    END IF;

    -- 2. Decisor
    SELECT EXISTS (
        SELECT 1 FROM public.contatos
        WHERE escola_id = p_escola_id
          AND descadastrado = false
          AND tipo IN ('coordenador_em', 'diretor_geral', 'diretor_pedagogico')
          AND email IS NOT NULL
          AND public.pode_enviar_sql(email_status)
    ) INTO v_tem_decisor_em_email;

    SELECT EXISTS (
        SELECT 1 FROM public.contatos
        WHERE escola_id = p_escola_id
          AND descadastrado = false
          AND tipo = 'mantenedor'
          AND email IS NOT NULL
          AND public.pode_enviar_sql(email_status)
    ) INTO v_tem_mantenedor_email;

    SELECT EXISTS (
        SELECT 1 FROM public.contatos
        WHERE escola_id = p_escola_id
          AND descadastrado = false
          AND (nome IS NOT NULL OR cargo IS NOT NULL)
    ) INTO v_tem_qualquer_decisor;

    IF v_tem_decisor_em_email THEN
        v_score := v_score + v_pts_decisor_email::int;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'Decisor Pedagógico/Geral com E-mail',
            'pontos', v_pts_decisor_email,
            'motivo', 'Coordenador do EM ou Diretor identificado com e-mail verificado'
        );
    ELSIF v_tem_mantenedor_email THEN
        v_score := v_score + v_pts_mantenedor_email::int;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'Mantenedor com E-mail',
            'pontos', v_pts_mantenedor_email,
            'motivo', 'Sócio / Mantenedor identificado com e-mail verificado'
        );
    ELSIF v_tem_qualquer_decisor THEN
        v_score := v_score + v_pts_decisor_sem_email::int;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'Decisor sem E-mail',
            'pontos', v_pts_decisor_sem_email,
            'motivo', 'Decisor mapeado (nome/cargo), porém sem e-mail direto verificado'
        );
    END IF;

    -- 3. E-mail Institucional Geral em Domínio Próprio
    v_email_geral_liberado := (v_escola.email_geral IS NOT NULL AND public.pode_enviar_sql(v_escola.email_geral_status));
    IF v_email_geral_liberado THEN
        v_dom_email_geral := lower(split_part(v_escola.email_geral, '@', 2));
        v_eh_generico_geral := v_dom_email_geral IN (
            'gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'yahoo.com.br',
            'bol.com.br', 'uol.com.br', 'icloud.com', 'live.com', 'proton.me', 'protonmail.com'
        );

        IF (v_escola.dominio IS NOT NULL AND v_dom_email_geral = lower(v_escola.dominio))
           OR NOT v_eh_generico_geral THEN
            v_score := v_score + v_pts_email_inst::int;
            v_criterios := v_criterios || jsonb_build_object(
                'criterio', 'E-mail Geral em Domínio Próprio',
                'pontos', v_pts_email_inst,
                'motivo', format('E-mail institucional (@%s) liberado em domínio próprio', v_dom_email_geral)
            );
        END IF;
    END IF;

    -- 4. Contabilização de E-mails e Penalidade de Só Genéricos
    FOR r_c IN (
        SELECT email FROM public.contatos
        WHERE escola_id = p_escola_id
          AND descadastrado = false
          AND email IS NOT NULL
          AND public.pode_enviar_sql(email_status)
    ) LOOP
        v_qtd_emails_liberados := v_qtd_emails_liberados + 1;
        v_dom := lower(split_part(r_c.email, '@', 2));
        IF v_dom IN ('gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'yahoo.com.br', 'bol.com.br', 'uol.com.br', 'icloud.com', 'live.com', 'proton.me', 'protonmail.com') THEN
            v_qtd_emails_genericos := v_qtd_emails_genericos + 1;
        END IF;
    END LOOP;

    IF v_email_geral_liberado THEN
        v_qtd_emails_liberados := v_qtd_emails_liberados + 1;
        IF v_eh_generico_geral THEN
            v_qtd_emails_genericos := v_qtd_emails_genericos + 1;
        END IF;
    END IF;

    v_tem_email_liberado := (v_qtd_emails_liberados > 0);

    IF v_qtd_emails_liberados > 0 AND v_qtd_emails_liberados = v_qtd_emails_genericos THEN
        v_score := v_score + v_pts_email_generico::int;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'E-mails Exclusivamente Genéricos',
            'pontos', v_pts_email_generico,
            'motivo', 'Todos os e-mails liberados da escola são de provedores genéricos'
        );
    END IF;

    -- 5. Pertence a Rede Educacional
    IF v_escola.score_detalhes IS NOT NULL
       AND v_escola.score_detalhes ? 'rede'
       AND v_escola.score_detalhes->'rede' IS NOT NULL
       AND v_escola.score_detalhes->'rede' <> 'null'::jsonb
       AND v_escola.score_detalhes->'rede' <> 'false'::jsonb THEN
        v_score := v_score + v_pts_rede::int;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'Rede Educacional',
            'pontos', v_pts_rede,
            'motivo', 'Escola pertencente a rede/grupo de ensino'
        );
    END IF;

    -- 6. Site Oficial Verificado
    IF v_escola.site IS NOT NULL AND length(trim(v_escola.site)) > 0 THEN
        v_score := v_score + v_pts_site::int;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'Website Institucional',
            'pontos', v_pts_site,
            'motivo', format('Website verificado: %s', v_escola.site)
        );
    END IF;

    -- 7. Reputação no Google
    IF coalesce(v_escola.google_rating, 0) >= v_google_nota_min
       AND coalesce(v_escola.google_avaliacoes, 0) >= v_google_avaliacoes_min THEN
        v_score := v_score + v_pts_google::int;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'Avaliação Google Elevada',
            'pontos', v_pts_google,
            'motivo', format('Google Rating %s com %s avaliações (>= %s e %s)',
                v_escola.google_rating, v_escola.google_avaliacoes, v_google_nota_min, v_google_avaliacoes_min)
        );
    END IF;

    -- 8. Telefone
    IF v_escola.telefone IS NOT NULL AND length(trim(v_escola.telefone)) > 0 THEN
        v_score := v_score + v_pts_telefone::int;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'Telefone de Contato',
            'pontos', v_pts_telefone,
            'motivo', 'Telefone institucional disponível'
        );
    END IF;

    -- 8b. WhatsApp Detectado
    IF (v_escola.whatsapp IS NOT NULL AND length(trim(v_escola.whatsapp)) > 0)
       OR (v_escola.score_detalhes IS NOT NULL AND jsonb_array_length(coalesce(v_escola.score_detalhes->'whatsapp_links', '[]'::jsonb)) > 0) THEN
        v_score := v_score + 5;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'WhatsApp Detectado',
            'pontos', 5,
            'motivo', 'Canal direto via WhatsApp identificado'
        );
    END IF;

    -- 9. Região Prioritária
    IF v_escola.uf = v_regiao_uf THEN
        v_score := v_score + v_pts_regiao::int;
        v_criterios := v_criterios || jsonb_build_object(
            'criterio', 'Região Prioritária',
            'pontos', v_pts_regiao,
            'motivo', format('Localizada na UF foco (%s)', v_regiao_uf)
        );
    END IF;

    -- Definição de status_qualificacao
    IF v_escola.status_qualificacao = 'descartado' THEN
        v_novo_status := 'descartado';
    ELSIF v_escola.status_funil != 'novo' THEN
        v_novo_status := 'qualificado';
    ELSE
        IF v_score >= v_score_minimo
           AND (coalesce(v_escola.oferece_ensino_medio, true) = true OR v_escola.tipo_icp = 'cursinho')
           AND (
               v_tem_email_liberado = true
               OR (v_escola.telefone IS NOT NULL AND trim(v_escola.telefone) <> '')
               OR (v_escola.whatsapp IS NOT NULL AND trim(v_escola.whatsapp) <> '')
           ) THEN
            v_novo_status := 'qualificado';
        ELSE
            v_novo_status := 'enriquecido';
        END IF;
    END IF;

    UPDATE public.escolas
    SET score = v_score,
        score_detalhes = jsonb_set(
            coalesce(score_detalhes, '{}'::jsonb),
            '{score}',
            jsonb_build_object(
                'total', v_score,
                'minimo_qualificacao', v_score_minimo,
                'tem_email_liberado', v_tem_email_liberado,
                'calculado_em', now(),
                'criterios', v_criterios
            )
        ),
        status_qualificacao = v_novo_status
    WHERE id = p_escola_id;
END;
$$;

DROP TRIGGER IF EXISTS trigger_escolas_score_change ON public.escolas;
CREATE TRIGGER trigger_escolas_score_change
    AFTER UPDATE OF matriculas_em, site, google_rating, google_avaliacoes, telefone,
                    whatsapp, tipo_icp, email_geral, email_geral_status, uf, oferece_ensino_medio
    ON public.escolas
    FOR EACH ROW
    EXECUTE FUNCTION public.trigger_escolas_score();
