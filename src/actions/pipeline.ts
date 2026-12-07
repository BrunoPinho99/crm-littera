'use server';

import { revalidatePath } from 'next/cache';
import { getEscolasComContatos } from '@/lib/repositorio/escolas';
import { updateLeadStatus } from '@/actions/leads';
import { createClient as createServerSupabaseClient } from '@/lib/supabase/server';
import { EscolaComContatos, StatusFunil, TipoContato } from '@/types/database';
import {
  DecisionMaker,
  SchoolSegment,
  SchoolStatus,
  SchoolWithRelations,
} from '@/types/prospeccao';
import { MOCK_SCHOOLS } from '@/lib/mock-schools';

function mapStatusFunilToSchoolStatus(statusFunil: StatusFunil): SchoolStatus {
  switch (statusFunil) {
    case 'novo':
      return 'minerada';
    case 'em_sequencia':
      return 'na_cadencia';
    case 'contato_enviado':
      return 'contato_enviado';
    case 'respondido':
      return 'respondeu';
    case 'reuniao_agendada':
      return 'reuniao_agendada';
    case 'sem_interesse':
    case 'descadastrado':
      return 'descartada';
    default:
      return 'minerada';
  }
}

function mapSchoolStatusToStatusFunil(status: SchoolStatus): StatusFunil {
  switch (status) {
    case 'minerada':
      return 'novo';
    case 'na_cadencia':
      return 'em_sequencia';
    case 'contato_enviado':
      return 'contato_enviado';
    case 'respondeu':
      return 'respondido';
    case 'reuniao_agendada':
      return 'reuniao_agendada';
    case 'descartada':
      return 'sem_interesse';
  }
}

function formatRoleLabel(tipo: TipoContato | null, cargo: string | null): string {
  if (cargo && cargo.trim().length > 0) return cargo.trim();
  switch (tipo) {
    case 'mantenedor':
      return 'Mantenedor(a)';
    case 'diretor_geral':
      return 'Diretor(a) Geral';
    case 'diretor_pedagogico':
      return 'Diretor(a) Pedagógico(a)';
    case 'coordenador_em':
      return 'Coordenador(a) EM';
    case 'secretaria':
      return 'Secretaria';
    default:
      return 'Decisor';
  }
}

function inferSegment(escola: EscolaComContatos): SchoolSegment {
  const lower = escola.nome.toLowerCase();
  const isCursinho =
    lower.includes('cursinho') ||
    lower.includes('pré-vestibular') ||
    lower.includes('pre-vestibular') ||
    lower.includes('curso ');
  if (isCursinho && escola.oferece_ensino_medio) return 'ambos';
  if (isCursinho || escola.oferece_ensino_medio === false) return 'cursinho';
  return 'ensino_medio';
}

function formatStepLabel(escola: EscolaComContatos): string {
  if (escola.status_funil === 'novo') return 'Nunca contatada';
  if (escola.status_funil === 'em_sequencia') return 'Em cadência automática';
  if (escola.status_funil === 'contato_enviado') return 'Contato manual enviado';
  if (escola.status_funil === 'respondido') return 'Decisor respondeu';
  if (escola.status_funil === 'reuniao_agendada') return 'Reunião agendada';
  return escola.motivo_descarte || 'Sem interesse / Descartada';
}

function mapEscolaToSchool(escola: EscolaComContatos): SchoolWithRelations {
  const contatosOrdenados = [...(escola.contatos || [])].sort(
    (a, b) => Number(b.principal) - Number(a.principal)
  );

  const decisionMakers: DecisionMaker[] = contatosOrdenados
    .filter((c) => !c.descadastrado)
    .map((c, index) => ({
      id: c.id,
      school_id: escola.id,
      full_name: c.nome || c.email || 'Contato sem nome',
      role: formatRoleLabel(c.tipo, c.cargo),
      email: c.email,
      email_verified: c.email_status === 'valido',
      whatsapp: c.telefone || (index === 0 ? escola.telefone : null),
      whatsapp_verified: Boolean(c.telefone),
      linkedin_url: c.linkedin_url,
      is_primary: c.principal || index === 0,
    }));

  if (decisionMakers.length === 0 && (escola.email_geral || escola.telefone)) {
    decisionMakers.push({
      id: `inst-${escola.id}`,
      school_id: escola.id,
      full_name: 'Diretoria / Secretaria',
      role: 'Contato Institucional',
      email: escola.email_geral,
      email_verified: escola.email_geral_status === 'valido',
      whatsapp: escola.telefone,
      whatsapp_verified: false,
      linkedin_url: null,
      is_primary: true,
    });
  }

  return {
    id: escola.id,
    name: escola.nome,
    city: escola.cidade,
    state: escola.uf,
    segment: inferSegment(escola),
    estimated_students: escola.matriculas_em || escola.matriculas_total || 320,
    website: escola.site,
    instagram: null,
    fit_score: escola.score ?? 72,
    pain_point_summary:
      escola.resumo_pesquisa ||
      escola.gancho_personalizacao ||
      'Escola mapeada para correção de redações do ENEM com IA e devolutiva por competência.',
    status: mapStatusFunilToSchoolStatus(escola.status_funil),
    cadence_id: null,
    current_step_label: formatStepLabel(escola),
    last_activity_at: escola.ultima_interacao || escola.atualizado_em || escola.criado_em,
    created_at: escola.criado_em,
    decision_makers: decisionMakers,
    messages: [],
    data_source: 'supabase',
  };
}

/**
 * Carrega escolas e seus decisores vinculados do Supabase (incluindo já contatadas e descartadas para histórico),
 * com fallback para a base realista `MOCK_SCHOOLS` quando não houver registros.
 */
export async function getPipelineSchoolsAction(): Promise<{
  schools: SchoolWithRelations[];
  source: 'supabase' | 'mock';
}> {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { data: newSchools, error: newErr } = await supabase
      .from('schools')
      .select('*, decision_makers(*), messages(*), meetings(*)')
      .order('fit_score', { ascending: false })
      .order('created_at', { ascending: false });

    if (!newErr && newSchools && newSchools.length > 0) {
      return {
        schools: (newSchools as SchoolWithRelations[]).map((s) => ({
          ...s,
          decision_makers: [...(s.decision_makers || [])].sort(
            (a, b) => Number(b.is_primary) - Number(a.is_primary)
          ),
          messages: s.messages || [],
          data_source: 'supabase',
        })),
        source: 'supabase',
      };
    }

    if (user || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
      const escolasReais = await getEscolasComContatos();
      if (escolasReais.length > 0) {
        return {
          schools: escolasReais.map(mapEscolaToSchool),
          source: 'supabase',
        };
      }
    }
  } catch (err) {
    console.warn('Fallback para base demo em getPipelineSchoolsAction:', err);
  }

  return {
    schools: MOCK_SCHOOLS,
    source: 'mock',
  };
}

/**
 * Atualiza estágio da escola no funil (incluindo "contato_enviado" para marcar já contatados e "descartada" para recusas).
 */
export async function updatePipelineSchoolStageAction(params: {
  schoolIds: string[];
  newStatus: SchoolStatus;
  oldStatus?: SchoolStatus;
  cadenceId?: string | null;
  stepLabel?: string;
  motivo?: string;
}): Promise<{ success: boolean; updatedCount: number; error?: string }> {
  const { schoolIds, newStatus, oldStatus, cadenceId, stepLabel, motivo } = params;
  if (!schoolIds || schoolIds.length === 0) {
    return { success: true, updatedCount: 0 };
  }

  const realIds = schoolIds.filter((id) => !id.startsWith('mock-'));
  if (realIds.length === 0) {
    return { success: true, updatedCount: schoolIds.length };
  }

  try {
    const supabase = await createServerSupabaseClient();

    const { data: updatedNew, error: errNew } = await supabase
      .from('schools')
      .update({
        status: newStatus,
        ...(cadenceId !== undefined ? { cadence_id: cadenceId } : {}),
        ...(stepLabel ? { current_step_label: stepLabel } : {}),
        last_activity_at: new Date().toISOString(),
      })
      .in('id', realIds)
      .select('id');

    if (!errNew && updatedNew && updatedNew.length > 0) {
      revalidatePath('/pipeline');
      revalidatePath('/');
      return { success: true, updatedCount: updatedNew.length };
    }

    const statusFunil = mapSchoolStatusToStatusFunil(newStatus);
    const oldStatusFunil = oldStatus ? mapSchoolStatusToStatusFunil(oldStatus) : undefined;
    let updated = 0;
    for (const id of realIds) {
      const res = await updateLeadStatus(id, statusFunil, oldStatusFunil, motivo);
      if (res.success) updated += 1;
    }

    revalidatePath('/pipeline');
    revalidatePath('/');
    return { success: true, updatedCount: updated };
  } catch (err) {
    return {
      success: false,
      updatedCount: 0,
      error: err instanceof Error ? err.message : 'Erro ao atualizar pipeline',
    };
  }
}
