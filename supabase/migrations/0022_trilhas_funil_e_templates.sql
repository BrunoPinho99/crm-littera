-- Migration 0022 (exclusivamente aditiva): Funil Outbound Segmentado por Trilhas (Meta: 80 Reuniões/Mês)
-- Preserva 100% das tabelas, colunas e dados existentes em escolas, contatos, sequencias e webhooks.

-- 1. Novas colunas aditivas em public.escolas
ALTER TABLE public.escolas
  ADD COLUMN IF NOT EXISTS persona_track TEXT NOT NULL DEFAULT 'TRILHA_A_DECISOR',
  ADD COLUMN IF NOT EXISTS funnel_stage TEXT NOT NULL DEFAULT 'NOVO',
  ADD COLUMN IF NOT EXISTS cadence_step INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_touch_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cadence_paused BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sample_count INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS validation_format TEXT,
  ADD COLUMN IF NOT EXISTS estimated_students INT,
  ADD COLUMN IF NOT EXISTS lost_reason TEXT;

-- Constraints nomeadas e idempotentes em public.escolas
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'escolas_persona_track_check'
  ) THEN
    ALTER TABLE public.escolas
      ADD CONSTRAINT escolas_persona_track_check
      CHECK (persona_track IN ('TRILHA_A_DECISOR', 'TRILHA_B_VALIDADOR', 'TRILHA_C_CICLO_CURTO'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'escolas_funnel_stage_check'
  ) THEN
    ALTER TABLE public.escolas
      ADD CONSTRAINT escolas_funnel_stage_check
      CHECK (funnel_stage IN (
        'NOVO',
        'CADENCIA_ATIVA',
        'AMOSTRA_ENVIADA',
        'REUNIAO_AGENDADA',
        'VALIDACAO',
        'FECHADO',
        'PERDIDO'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'escolas_cadence_step_check'
  ) THEN
    ALTER TABLE public.escolas
      ADD CONSTRAINT escolas_cadence_step_check
      CHECK (cadence_step >= 0 AND cadence_step <= 4);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'escolas_sample_count_check'
  ) THEN
    ALTER TABLE public.escolas
      ADD CONSTRAINT escolas_sample_count_check
      CHECK (sample_count >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'escolas_validation_format_check'
  ) THEN
    ALTER TABLE public.escolas
      ADD CONSTRAINT escolas_validation_format_check
      CHECK (validation_format IS NULL OR validation_format IN ('ESPELHO', 'PRIMEIRA_RODADA'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'escolas_estimated_students_check'
  ) THEN
    ALTER TABLE public.escolas
      ADD CONSTRAINT escolas_estimated_students_check
      CHECK (estimated_students IS NULL OR estimated_students >= 0);
  END IF;
END $$;

-- 2. Índices para operação diária, filtros por trilha e agenda de follow-ups
CREATE INDEX IF NOT EXISTS idx_escolas_trilha_funnel_next_touch
  ON public.escolas (persona_track, funnel_stage, cadence_paused, next_touch_at);

CREATE INDEX IF NOT EXISTS idx_escolas_execucao_diaria
  ON public.escolas (funnel_stage, cadence_paused, next_touch_at)
  WHERE status_qualificacao IS DISTINCT FROM 'descartada';

-- 3. Backfill não-destrutivo para registros preexistentes
UPDATE public.escolas
SET
  funnel_stage = CASE status_funil
    WHEN 'reuniao_agendada' THEN 'REUNIAO_AGENDADA'
    WHEN 'em_sequencia' THEN 'CADENCIA_ATIVA'
    WHEN 'contato_enviado' THEN 'CADENCIA_ATIVA'
    WHEN 'respondido' THEN 'CADENCIA_ATIVA'
    WHEN 'sem_interesse' THEN 'PERDIDO'
    WHEN 'descadastrado' THEN 'PERDIDO'
    ELSE 'NOVO'
  END,
  cadence_paused = CASE
    WHEN status_funil IN ('respondido', 'reuniao_agendada', 'sem_interesse', 'descadastrado') THEN true
    ELSE cadence_paused
  END,
  lost_reason = CASE
    WHEN status_funil IN ('sem_interesse', 'descadastrado') AND lost_reason IS NULL
      THEN COALESCE(NULLIF(motivo_descarte, ''), status_funil)
    ELSE lost_reason
  END
WHERE funnel_stage = 'NOVO'
  AND status_funil <> 'novo';

UPDATE public.escolas
SET estimated_students = COALESCE(matriculas_em, matriculas_total)
WHERE estimated_students IS NULL
  AND COALESCE(matriculas_em, matriculas_total) IS NOT NULL;

UPDATE public.escolas
SET persona_track = CASE
  WHEN COALESCE(nome_fantasia, nome, '') ~* '(prof\.?|professor|professora|mentoria|aulas particulares|isolada)'
    THEN 'TRILHA_C_CICLO_CURTO'
  WHEN tipo_icp = 'cursinho' AND COALESCE(matriculas_em, matriculas_total, 0) < 80
    THEN 'TRILHA_C_CICLO_CURTO'
  ELSE persona_track
END
WHERE persona_track = 'TRILHA_A_DECISOR';

-- 4. Tabela de templates de cadência por trilha (4 toques x 3 trilhas)
CREATE TABLE IF NOT EXISTS public.cadence_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  persona_track TEXT NOT NULL CHECK (persona_track IN ('TRILHA_A_DECISOR', 'TRILHA_B_VALIDADOR', 'TRILHA_C_CICLO_CURTO')),
  step_number INT NOT NULL CHECK (step_number >= 1 AND step_number <= 4),
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'ambos')),
  subject TEXT,
  body TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT cadence_templates_track_step_unique UNIQUE (persona_track, step_number)
);

CREATE OR REPLACE FUNCTION public.set_cadence_templates_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_cadence_templates_updated_at ON public.cadence_templates;
CREATE TRIGGER trg_cadence_templates_updated_at
  BEFORE UPDATE ON public.cadence_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.set_cadence_templates_updated_at();

ALTER TABLE public.cadence_templates ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'cadence_templates'
      AND policyname = 'cadence_templates_usuario_autorizado'
  ) THEN
    CREATE POLICY cadence_templates_usuario_autorizado
      ON public.cadence_templates
      FOR ALL
      TO authenticated
      USING (public.is_usuario_autorizado())
      WITH CHECK (public.is_usuario_autorizado());
  END IF;
END $$;

-- 5. Seed inicial dos 12 templates (4 toques x 3 trilhas)
-- Regra de posicionamento: proibido mencionar IA, Inteligência Artificial, algoritmo ou robô.
-- Produto: envio de fotos de redações manuscritas no papel com correção nas 5 competências do INEP (C1 a C5).
INSERT INTO public.cadence_templates (persona_track, step_number, channel, subject, body)
VALUES
  -- TRILHA A — DECISOR ECONÔMICO (Dono, Diretor, Mantenedor, Gestor)
  (
    'TRILHA_A_DECISOR',
    1,
    'ambos',
    '{{escola}}: reduza custo de correção e eleve a nota no ENEM',
    E'Olá, {{primeiro_nome}}!\n\nNo Littera, o aluno continua escrevendo a redação à mão no papel e vocês enviam apenas a foto da folha manuscrita. No mesmo dia, {{escola}} recebe a correção nas 5 competências oficiais do INEP (C1 a C5) e o relatório pedagógico da turma — reduzindo gastos com corretores externos e horas extras.\n\nPara validar sem compromisso: envie 2 fotos reais de redações manuscritas e devolvemos tudo hoje, junto de um diagnóstico de economia mensal em 15 minutos.\n\nPosso receber as 2 fotos?'
  ),
  (
    'TRILHA_A_DECISOR',
    2,
    'whatsapp',
    'Prova visual: foto manuscrita para parecer completo C1 a C5',
    E'Oi, {{primeiro_nome}}, tudo bem?\n\nSeparei um exemplo real anonimizado para você ver na prática como funciona em {{escola}}: a foto da folha manuscrita no papel ao lado do parecer detalhado em C1, C2, C3, C4 e C5 do INEP.\n\nEscolas parceiras aumentam a frequência de escrita e elevam a média no ENEM para fortalecer a captação de matrículas.\n\nQuer me mandar 2 fotos manuscritas daí para testarmos hoje?'
  ),
  (
    'TRILHA_A_DECISOR',
    3,
    'email',
    'Comparativo de custo em {{escola}}: turma de 100 alunos',
    E'Olá, {{primeiro_nome}}!\n\nComparando uma turma de 100 alunos escrevendo 4 redações por mês (400 correções/mês) em {{escola}}:\n\n- Modelo tradicional (corretores externos ou hora extra): cerca de 65 a 80 horas/mês de trabalho docente e custo elevado por folha, com retorno em 7 a 14 dias.\n- Fluxo por foto manuscrita no Littera: o aluno escreve no papel, vocês enviam as fotos e recebem nota + parecer em C1 a C5 e mapa da turma no mesmo dia, ampliando a margem operacional.\n\nFazemos 15 min esta semana para calcular a economia de {{escola}} ou começamos pelas 2 fotos?'
  ),
  (
    'TRILHA_A_DECISOR',
    4,
    'whatsapp',
    'Fechamento rápido: testar 2 redações em {{escola}}?',
    E'Olá, {{primeiro_nome}}, passando apenas para fechar este ciclo.\n\nFaz sentido testarmos 2 fotos de redações manuscritas de {{escola}} nesta semana para você avaliar a correção nas 5 competências do INEP (C1 a C5) e o ganho de margem, ou prefere encerrar o contato por agora?\n\nObrigado!'
  ),

  -- TRILHA B — VALIDADOR TÉCNICO (Coordenador Pedagógico, Coordenador EM, Professor Titular)
  (
    'TRILHA_B_VALIDADOR',
    1,
    'ambos',
    '{{escola}}: menos pilhas de redações e diagnóstico de C1 a C5',
    E'Olá, {{primeiro_nome}}!\n\nSei o quanto a rotina pedagógica em {{escola}} pesa quando as pilhas de redações se acumulam fora do expediente.\n\nNo Littera, o aluno segue escrevendo à mão no papel: vocês enviam apenas a foto da folha manuscrita e recebem no mesmo dia a correção rigorosa nas 5 competências do INEP (C1 a C5) + relatório de lacunas da turma.\n\nEnvie 2 fotos de redações já aplicadas em uma turma para comparar o detalhamento ainda hoje.\n\nTopa fazer esse teste?'
  ),
  (
    'TRILHA_B_VALIDADOR',
    2,
    'whatsapp',
    'Exemplo de parecer nas 5 competências do INEP (C1 a C5)',
    E'Oi, {{primeiro_nome}}, tudo bem?\n\nEstou enviando um exemplo real anonimizado de como chega a devolutiva para a coordenação em {{escola}}: foto da folha manuscrita do aluno + parecer completo por competência (C1 a C5).\n\nCom retorno no mesmo dia, o aluno reescreve enquanto o tema ainda está vivo e os professores ganham horas livres.\n\nQuer mandar 2 fotos agora para comparar com o critério da sua equipe?'
  ),
  (
    'TRILHA_B_VALIDADOR',
    3,
    'email',
    'Economia de horas pedagógicas em {{escola}} (base 100 alunos)',
    E'Olá, {{primeiro_nome}}!\n\nEm uma turma de 100 alunos entregando 4 redações por mês (400 textos) em {{escola}}:\n\n- No formato tradicional, a equipe gasta 65 a 80 horas mensais — quase sempre fora do expediente — e ainda precisa consolidar manualmente os erros da turma.\n- No fluxo por foto manuscrita do Littera, o aluno continua escrevendo no papel e a equipe envia as fotos: cada texto volta corrigido em C1, C2, C3, C4 e C5 no mesmo dia, com diagnóstico pronto para o próximo plano de aula.\n\nPosso corrigir 2 fotos da sua última proposta hoje sem custo?'
  ),
  (
    'TRILHA_B_VALIDADOR',
    4,
    'whatsapp',
    'Último toque: comparativo com 2 fotos manuscritas?',
    E'Oi, {{primeiro_nome}}, passando para encerrar nosso ciclo de contato.\n\nFaz sentido enviar 2 fotos de redações já aplicadas em {{escola}} esta semana para comparar o rigor nas 5 competências do INEP (C1 a C5), ou prefere que eu encerre o contato por enquanto?\n\nFico à disposição!'
  ),

  -- TRILHA C — CICLO CURTO (Professor Independente, Mentor ENEM, Cursinho de Bairro)
  (
    'TRILHA_C_CICLO_CURTO',
    1,
    'ambos',
    'Atenda mais alunos de redação sem virar noites corrigindo',
    E'Olá, {{primeiro_nome}}!\n\nSei como corrigir pilhas de redações manuscritas consome madrugadas e limita quantos alunos você consegue atender no {{escola}}.\n\nNo Littera, o aluno escreve à mão no papel normalmente. Você envia a foto da folha manuscrita e recebe no mesmo dia a correção completa nas 5 competências do INEP (C1 a C5) + visão dos pontos de melhoria.\n\nMe mande 2 fotos reais de alunos seus para validar hoje e já ativar no plano mensal se fizer sentido.\n\nVamos testar?'
  ),
  (
    'TRILHA_C_CICLO_CURTO',
    2,
    'whatsapp',
    'Veja na prática: foto no papel para correção C1 a C5',
    E'Oi, {{primeiro_nome}}, te mandei este exemplo real anonimizado: a foto da folha escrita à mão ao lado do parecer detalhado nas 5 competências do INEP (C1 a C5).\n\nPara quem toca mentoria ou cursinho ágil como {{escola}}, isso libera várias horas por semana para captar e acompanhar mais alunos sem perder qualidade.\n\nQuer enviar 2 fotos aqui agora para ver o resultado nos seus alunos?'
  ),
  (
    'TRILHA_C_CICLO_CURTO',
    3,
    'email',
    'Conta rápida para escalar {{escola}} com 100 alunos',
    E'Olá, {{primeiro_nome}}!\n\nNa ponta do lápis, considerando 100 alunos fazendo 4 redações/mês (400 folhas) no {{escola}}:\n\n- Corrigindo manualmente no papel, são mais de 66 horas mensais só de leitura e parecer.\n- Enviando a foto da redação manuscrita pelo Littera, você entrega devolutiva completa em C1, C2, C3, C4 e C5 no mesmo dia, economiza duas semanas de trabalho por mês e escala suas turmas sem custo alto de estrutura.\n\nMande 2 fotos hoje para testar e liberamos sua ativação rápida no plano mensal!'
  ),
  (
    'TRILHA_C_CICLO_CURTO',
    4,
    'whatsapp',
    'Testar 2 fotos esta semana ou pausar por aqui?',
    E'Oi, {{primeiro_nome}}, tudo certo?\n\nSó passando para confirmar se faz sentido fazermos o teste com 2 fotos de redações manuscritas do {{escola}} ainda nesta semana, ou se prefere encerrar este contato por enquanto.\n\nUm abraço!'
  )
ON CONFLICT (persona_track, step_number) DO UPDATE
SET
  channel = EXCLUDED.channel,
  subject = EXCLUDED.subject,
  body = EXCLUDED.body,
  updated_at = now();
