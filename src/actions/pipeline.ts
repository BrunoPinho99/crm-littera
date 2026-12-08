'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { getEscolasComContatos } from '@/lib/repositorio/escolas';
import { updateLeadStatus } from '@/actions/leads';
import { iniciarSequencia } from '@/actions/sequencias';
import { createClient as createServerSupabaseClient } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { EscolaComContatos, Interacao, StatusFunil, TipoContato } from '@/types/database';
import {
  DecisionMaker,
  Message,
  SchoolSegment,
  SchoolStatus,
  SchoolWithRelations,
} from '@/types/prospeccao';

export interface PipelineCadenceOption {
  id: string;
  name: string;
}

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
  if (escola.tipo_icp === 'cursinho') {
    return escola.oferece_ensino_medio ? 'ambos' : 'cursinho';
  }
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

function mapInteracaoToMessage(item: Interacao, fallbackDmId: string): Message | null {
  if (!item.escola_id) return null;
  const isEmail = item.tipo === 'email_enviado' || item.tipo === 'email_respondido';
  const isWhatsApp = item.tipo === 'whatsapp';
  if (!isEmail && !isWhatsApp) return null;

  const meta = (item.metadata && typeof item.metadata === 'object' ? item.metadata : {}) as Record<
    string,
    unknown
  >;
  const isInbound =
    item.tipo === 'email_respondido' ||
    meta.direcao === 'recebida' ||
    meta.direction === 'inbound';
  const statusEntrega = String(meta.status_entrega || '').toLowerCase();

  let deliveryStatus: Message['delivery_status'] = isInbound ? 'replied' : 'sent';
  if (statusEntrega === 'entregue') deliveryStatus = 'delivered';
  else if (statusEntrega === 'aberto' || statusEntrega === 'clicado') deliveryStatus = 'opened';
  else if (
    statusEntrega.includes('bounce') ||
    statusEntrega === 'erro' ||
    statusEntrega === 'bloqueado' ||
    statusEntrega === 'email_invalido' ||
    statusEntrega === 'spam'
  ) {
    deliveryStatus = 'failed';
  }

  return {
    id: item.id,
    school_id: item.escola_id,
    decision_maker_id: item.contato_id || fallbackDmId,
    channel: isWhatsApp ? 'whatsapp' : 'email',
    direction: isInbound ? 'inbound' : 'outbound',
    sender_type: isInbound ? 'lead' : 'human',
    subject: item.assunto || null,
    body: item.conteudo || '',
    delivery_status: deliveryStatus,
    opened_count: typeof meta.aberturas === 'number' ? meta.aberturas : 0,
    created_at: item.criado_em,
  };
}

function mapEscolaToSchool(
  escola: EscolaComContatos,
  interacoesDaEscola: Interacao[]
): SchoolWithRelations {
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
      whatsapp: c.telefone || (index === 0 ? (escola.whatsapp || escola.telefone) : null),
      whatsapp_verified: Boolean(c.telefone || escola.whatsapp || escola.telefone),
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
      whatsapp: escola.whatsapp || escola.telefone,
      whatsapp_verified: Boolean(escola.whatsapp || escola.telefone),
      linkedin_url: null,
      is_primary: true,
    });
  }

  const fallbackDmId = decisionMakers[0]?.id || `inst-${escola.id}`;
  const messages: Message[] = interacoesDaEscola
    .map((item) => mapInteracaoToMessage(item, fallbackDmId))
    .filter((m): m is Message => m !== null);

  const instagram = escola.instagram_handle
    ? `@${escola.instagram_handle.replace(/^@/, '')}`
    : escola.instagram_url || null;

  const summaryFallback = escola.matriculas_em
    ? `${escola.matriculas_em} matrículas no Ensino Médio (${escola.cidade}/${escola.uf}).`
    : `${escola.cidade}/${escola.uf} · Aguardando pesquisa de personalização no site.`;

  return {
    id: escola.id,
    name: escola.nome,
    city: escola.cidade,
    state: escola.uf,
    segment: inferSegment(escola),
    estimated_students: escola.matriculas_em || escola.matriculas_total || 0,
    website: escola.site,
    instagram,
    fit_score: escola.score ?? 0,
    pain_point_summary:
      escola.resumo_pesquisa || escola.gancho_personalizacao || summaryFallback,
    status: mapStatusFunilToSchoolStatus(escola.status_funil),
    cadence_id: null,
    current_step_label: formatStepLabel(escola),
    last_activity_at: escola.ultima_interacao || escola.atualizado_em || escola.criado_em,
    created_at: escola.criado_em,
    decision_makers: decisionMakers,
    messages,
    data_source: 'supabase',
  };
}

/**
 * Carrega exclusivamente escolas, decisores, mensagens e cadências REAIS do Supabase.
 */
export async function getPipelineSchoolsAction(): Promise<{
  schools: SchoolWithRelations[];
  cadences: PipelineCadenceOption[];
  pendingStockCount: number;
  source: 'supabase';
}> {
  await requireUser();
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { schools: [], cadences: [], pendingStockCount: 0, source: 'supabase' };
    }

    const [escolasReais, { data: sequencias }, { data: interacoes }] = await Promise.all([
      getEscolasComContatos(),
      supabaseAdmin
        .from('sequencias')
        .select('id, nome')
        .eq('ativa', true)
        .order('criado_em', { ascending: true }),
      supabaseAdmin
        .from('interacoes')
        .select('*')
        .not('escola_id', 'is', null)
        .in('tipo', ['email_enviado', 'email_respondido', 'whatsapp'])
        .order('criado_em', { ascending: true })
        .limit(1000),
    ]);

    const interacoesPorEscola = new Map<string, Interacao[]>();
    for (const item of (interacoes as Interacao[]) || []) {
      if (!item.escola_id) continue;
      const list = interacoesPorEscola.get(item.escola_id) || [];
      list.push(item);
      interacoesPorEscola.set(item.escola_id, list);
    }

    const cadences: PipelineCadenceOption[] = (sequencias || []).map((s) => ({
      id: s.id as string,
      name: s.nome as string,
    }));

    const entreguesOuManuais = escolasReais.filter(
      (e) => Boolean(e.entregue_em) || e.status_funil !== 'novo' || e.fonte === 'manual'
    );
    const pendingStockCount = escolasReais.filter(
      (e) => !e.entregue_em && e.status_funil === 'novo' && e.status_qualificacao !== 'descartado'
    ).length;

    return {
      schools: entreguesOuManuais.map((e) =>
        mapEscolaToSchool(e, interacoesPorEscola.get(e.id) || [])
      ),
      cadences,
      pendingStockCount,
      source: 'supabase',
    };
  } catch (err) {
    console.error('Erro ao carregar escolas reais do Supabase:', err);
    return {
      schools: [],
      cadences: [],
      pendingStockCount: 0,
      source: 'supabase',
    };
  }
}

/**
 * Atualiza estágio da escola no funil real e, quando movida para cadência, tenta inscrever na sequência real.
 */
export async function updatePipelineSchoolStageAction(params: {
  schoolIds: string[];
  newStatus: SchoolStatus;
  oldStatus?: SchoolStatus;
  cadenceId?: string | null;
  stepLabel?: string;
  motivo?: string;
}): Promise<{
  success: boolean;
  updatedCount: number;
  failedIds: string[];
  errors: string[];
  error?: string;
}> {
  await requireUser();
  const { schoolIds, newStatus, oldStatus, motivo } = params;
  if (!schoolIds || schoolIds.length === 0) {
    return { success: true, updatedCount: 0, failedIds: [], errors: [] };
  }

  try {
    const statusFunil = mapSchoolStatusToStatusFunil(newStatus);
    const oldStatusFunil = oldStatus ? mapSchoolStatusToStatusFunil(oldStatus) : undefined;
    let updated = 0;
    const failedIds: string[] = [];
    const errors: string[] = [];

    for (const id of schoolIds) {
      if (newStatus === 'na_cadencia') {
        // Só move para "Em sequência" se a inscrição realmente foi criada
        const enrolled = await iniciarSequencia(id);
        if (enrolled.success) {
          updated += 1;
        } else {
          failedIds.push(id);
          errors.push(enrolled.error || 'Falha ao iniciar a sequência.');
        }
        continue;
      }
      const res = await updateLeadStatus(id, statusFunil, oldStatusFunil, motivo);
      if (res.success) updated += 1;
      else failedIds.push(id);
    }

    revalidatePath('/pipeline');
    revalidatePath('/');
    revalidatePath('/fila');
    return { success: failedIds.length === 0, updatedCount: updated, failedIds, errors };
  } catch (err) {
    return {
      success: false,
      updatedCount: 0,
      failedIds: schoolIds,
      errors: [],
      error: err instanceof Error ? err.message : 'Erro ao atualizar pipeline',
    };
  }
}
