'use server';

import { revalidatePath } from 'next/cache';
import { createClient as createServerSupabaseClient } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { requireUser } from '@/lib/auth';
import { enviarEmail } from '@/lib/envio/enviarEmail';
import { enviarMensagemWhatsApp } from '@/lib/whatsapp';
import { BDRCadencia } from '@/components/bdr/BDRTypes';

export interface DashboardActivityItem {
  id: string;
  escolaId: string | null;
  escolaNome: string;
  titulo: string;
  detalhe: string;
  tempo: string;
  tipo: 'resposta' | 'reuniao' | 'email' | 'whatsapp' | 'agente';
  destaqueLaranja: boolean;
}

export interface DashboardLeadRow {
  id: string;
  escolaNome: string;
  cidadeUf: string;
  decisorNome: string;
  decisorCargo: string;
  email: string | null;
  telefone: string | null;
  instagram: string | null;
  site: string | null;
  score: number | null;
  statusFunil: string;
  ultimoContato: string;
}

export interface DashboardRealData {
  metrics: {
    totalEscolas: number;
    estoqueCenso: number;
    prontasQualificadas: number;
    contatadas: number;
    respostasTotal: number;
    taxaRespostaPct: string;
    reunioesAgendadas: number;
    oportunidadesAtivas: number;
    taxaConversaoPct: string;
    comEmail: number;
    comTelefone: number;
    comInstagram: number;
    comSite: number;
  };
  atividades: DashboardActivityItem[];
  leadsRecentes: DashboardLeadRow[];
  csvExportRows: {
    escola: string;
    cidade: string;
    uf: string;
    score: number | string;
    status: string;
    decisor: string;
    cargo: string;
    email: string;
    telefone: string;
    instagram: string;
    site: string;
  }[];
}

export interface InboxMessageItem {
  id: string;
  direction: 'inbound' | 'outbound';
  channel: 'email' | 'whatsapp';
  subject: string | null;
  body: string;
  createdAt: string;
}

export interface InboxConversationThread {
  id: string;
  escolaId: string;
  escolaNome: string;
  cidadeUf: string;
  contatoId: string | null;
  decisorNome: string;
  decisorCargo: string;
  email: string | null;
  telefone: string | null;
  canal: 'email' | 'whatsapp';
  preview: string;
  tempo: string;
  naoLida: boolean;
  respostaId: string | null;
  provedorThreadId: string | null;
  provedorMessageId: string | null;
  assuntoUltimo: string | null;
  mensagens: InboxMessageItem[];
}

function formatTempoRelativo(iso: string | null | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  const diffMin = Math.floor((Date.now() - dt.getTime()) / 60000);
  if (diffMin < 1) return 'agora';
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `há ${diffH}h`;
  return dt.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export async function getUnreadInboxCountAction(): Promise<number> {
  await requireUser();
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return 0;

    const { count } = await supabaseAdmin
      .from('respostas')
      .select('*', { count: 'exact', head: true })
      .eq('tratada', false);
    return count || 0;
  } catch {
    return 0;
  }
}

export async function getAgentLiveStatusAction(): Promise<{
  isRunning: boolean;
  autonomiaDias: number;
  escolasDisponiveis: number;
}> {
  await requireUser();
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { isRunning: false, autonomiaDias: 0, escolasDisponiveis: 0 };

    const noventaMinAtras = new Date(Date.now() - 90 * 60 * 1000).toISOString();

    const [{ count: runningCount }, { count: disponiveisCount }] = await Promise.all([
      supabaseAdmin
        .from('agente_execucoes')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'rodando')
        .gte('iniciado_em', noventaMinAtras),
      supabaseAdmin
        .from('escolas')
        .select('*', { count: 'exact', head: true })
        .in('status_qualificacao', ['bruto', 'enriquecido', 'qualificado'])
        .eq('status_funil', 'novo')
        .is('entregue_em', null),
    ]);

    const escolasDisponiveis = disponiveisCount || 0;
    const autonomiaDias = Math.round((escolasDisponiveis / 20) * 10) / 10;

    return {
      isRunning: (runningCount || 0) > 0,
      autonomiaDias,
      escolasDisponiveis,
    };
  } catch {
    return { isRunning: false, autonomiaDias: 0, escolasDisponiveis: 0 };
  }
}

export async function getDashboardRealDataAction(): Promise<DashboardRealData> {
  await requireUser();
  const empty: DashboardRealData = {
    metrics: {
      totalEscolas: 0,
      estoqueCenso: 0,
      prontasQualificadas: 0,
      contatadas: 0,
      respostasTotal: 0,
      taxaRespostaPct: '0,0%',
      reunioesAgendadas: 0,
      oportunidadesAtivas: 0,
      taxaConversaoPct: '0,0%',
      comEmail: 0,
      comTelefone: 0,
      comInstagram: 0,
      comSite: 0,
    },
    atividades: [],
    leadsRecentes: [],
    csvExportRows: [],
  };

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return empty;

    const [
      { data: escolasData },
      { data: contatosData },
      { data: respostasData },
      { data: reunioesData },
      { data: interacoesData },
      { data: execucoesData },
    ] = await Promise.all([
      supabaseAdmin
        .from('escolas')
        .select(
          'id, nome, cidade, uf, telefone, email_geral, site, instagram_handle, instagram_url, score, status_qualificacao, status_funil, fonte, entregue_em, ultima_interacao, atualizado_em, criado_em'
        )
        .order('entregue_em', { ascending: false, nullsFirst: false })
        .order('ultima_interacao', { ascending: false, nullsFirst: false })
        .order('score', { ascending: false, nullsFirst: false })
        .limit(500),
      supabaseAdmin
        .from('contatos')
        .select('id, escola_id, nome, cargo, tipo, email, telefone, principal, descadastrado')
        .eq('descadastrado', false),
      supabaseAdmin
        .from('respostas')
        .select('id, escola_id, contato_id, de_email, assunto, corpo_texto, tratada, recebido_em')
        .order('recebido_em', { ascending: false })
        .limit(10),
      supabaseAdmin
        .from('reunioes')
        .select('id, escola_id, inicio, link_reuniao, status, criado_em')
        .order('criado_em', { ascending: false })
        .limit(10),
      supabaseAdmin
        .from('interacoes')
        .select('id, escola_id, tipo, assunto, conteudo, criado_em')
        .not('escola_id', 'is', null)
        .order('criado_em', { ascending: false })
        .limit(10),
      supabaseAdmin
        .from('agente_execucoes')
        .select('id, status, mensagem, leads_encontrados, finalizado_em, iniciado_em')
        .order('iniciado_em', { ascending: false })
        .limit(3),
    ]);

    const escolas = escolasData || [];
    const contatos = contatosData || [];
    const respostas = respostasData || [];
    const reunioes = reunioesData || [];
    const interacoes = interacoesData || [];
    const execucoes = execucoesData || [];

    const escolaPorId = new Map(escolas.map((e) => [e.id as string, e]));
    const contatosPorEscola = new Map<string, typeof contatos>();
    for (const c of contatos) {
      const list = contatosPorEscola.get(c.escola_id as string) || [];
      list.push(c);
      contatosPorEscola.set(c.escola_id as string, list);
    }

    const escolasEntregues = escolas.filter(
      (e) => Boolean(e.entregue_em) || e.status_funil !== 'novo' || e.fonte === 'manual'
    );
    const estoqueCenso = escolas.filter(
      (e) => !e.entregue_em && e.status_funil === 'novo' && e.status_qualificacao !== 'descartado'
    ).length;

    const totalEscolas = escolasEntregues.length;
    const prontasQualificadas = escolasEntregues.filter(
      (e) => e.status_funil === 'novo'
    ).length;
    const contatadas = escolasEntregues.filter((e) =>
      ['em_sequencia', 'contato_enviado', 'respondido', 'reuniao_agendada'].includes(
        e.status_funil as string
      )
    ).length;
    const respondidas = escolasEntregues.filter((e) => e.status_funil === 'respondido').length;
    const reunioesEscolas = escolasEntregues.filter((e) => e.status_funil === 'reuniao_agendada').length;
    const reunioesAgendadas = Math.max(reunioesEscolas, reunioes.length);
    const oportunidadesAtivas = respondidas + reunioesAgendadas;
    const respostasTotal = Math.max(respostas.length, respondidas);

    const taxaRespNum = contatadas > 0 ? (respostasTotal / contatadas) * 100 : 0;
    const taxaConvNum = contatadas > 0 ? (reunioesAgendadas / contatadas) * 100 : 0;

    const comEmail = escolasEntregues.filter((e) => {
      const cs = contatosPorEscola.get(e.id as string) || [];
      return Boolean(e.email_geral) || cs.some((c) => Boolean(c.email));
    }).length;
    const comTelefone = escolasEntregues.filter((e) => {
      const cs = contatosPorEscola.get(e.id as string) || [];
      return Boolean(e.telefone) || cs.some((c) => Boolean(c.telefone));
    }).length;
    const comInstagram = escolasEntregues.filter((e) =>
      Boolean(e.instagram_handle || e.instagram_url)
    ).length;
    const comSite = escolasEntregues.filter((e) => Boolean(e.site)).length;

    const atividades: DashboardActivityItem[] = [];

    for (const r of respostas.slice(0, 4)) {
      const esc = escolaPorId.get(r.escola_id as string);
      atividades.push({
        id: `resp-${r.id}`,
        escolaId: (r.escola_id as string) || null,
        escolaNome: (esc?.nome as string) || 'Escola',
        titulo: `${r.de_email} respondeu`,
        detalhe: `${esc?.nome || r.de_email} · ${r.assunto || 'Sem assunto'}`,
        tempo: formatTempoRelativo(r.recebido_em as string),
        tipo: 'resposta',
        destaqueLaranja: !r.tratada,
      });
    }

    for (const reu of reunioes.slice(0, 3)) {
      const esc = escolaPorId.get(reu.escola_id as string);
      atividades.push({
        id: `reu-${reu.id}`,
        escolaId: (reu.escola_id as string) || null,
        escolaNome: (esc?.nome as string) || 'Escola',
        titulo: 'Reunião agendada',
        detalhe: `${esc?.nome || 'Escola'}${reu.inicio ? ` · ${new Date(reu.inicio as string).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}` : ''}`,
        tempo: formatTempoRelativo((reu.criado_em) as string),
        tipo: 'reuniao',
        destaqueLaranja: false,
      });
    }

    for (const inter of interacoes.slice(0, 4)) {
      const esc = escolaPorId.get(inter.escola_id as string);
      const isWa = String(inter.tipo).includes('whatsapp');
      atividades.push({
        id: `int-${inter.id}`,
        escolaId: (inter.escola_id as string) || null,
        escolaNome: (esc?.nome as string) || 'Escola',
        titulo: isWa ? 'Interação via WhatsApp' : 'Interação via E-mail',
        detalhe: `${esc?.nome || 'Escola'} · ${inter.assunto || String(inter.conteudo || '').slice(0, 60)}`,
        tempo: formatTempoRelativo(inter.criado_em as string),
        tipo: isWa ? 'whatsapp' : 'email',
        destaqueLaranja: false,
      });
    }

    for (const ex of execucoes.slice(0, 2)) {
      atividades.push({
        id: `exec-${ex.id}`,
        escolaId: null,
        escolaNome: 'Agente SDR',
        titulo: ex.status === 'sucesso' ? 'Execução do Agente SDR' : `Agente SDR (${ex.status})`,
        detalhe: (ex.mensagem as string) || `${ex.leads_encontrados || 0} leads processados`,
        tempo: formatTempoRelativo((ex.finalizado_em || ex.iniciado_em) as string),
        tipo: 'agente',
        destaqueLaranja: false,
      });
    }

    // Ordena escolas entregues dando prioridade para quem tem mais dados reais de prospecção
    const escolasOrdenadas = [...escolasEntregues].sort((a, b) => {
      const scoreA =
        (a.ultima_interacao ? 1000 : 0) +
        (a.email_geral ? 200 : 0) +
        (a.site ? 100 : 0) +
        (a.instagram_handle ? 50 : 0) +
        Number(a.score || 0);
      const scoreB =
        (b.ultima_interacao ? 1000 : 0) +
        (b.email_geral ? 200 : 0) +
        (b.site ? 100 : 0) +
        (b.instagram_handle ? 50 : 0) +
        Number(b.score || 0);
      return scoreB - scoreA;
    });

    const pickPrincipal = (escolaId: string) => {
      const list = contatosPorEscola.get(escolaId) || [];
      return list.find((c) => c.principal) || list[0] || null;
    };

    const leadsRecentes: DashboardLeadRow[] = escolasOrdenadas.slice(0, 12).map((e) => {
      const c = pickPrincipal(e.id as string);
      return {
        id: e.id as string,
        escolaNome: e.nome as string,
        cidadeUf: `${e.cidade}/${e.uf}`,
        decisorNome: (c?.nome as string) || 'Diretoria / Secretaria',
        decisorCargo: (c?.cargo as string) || (c?.nome ? 'Decisor' : 'Contato Institucional'),
        email: (c?.email as string) || (e.email_geral as string) || null,
        telefone: (c?.telefone as string) || (e.telefone as string) || null,
        instagram: e.instagram_handle
          ? `@${String(e.instagram_handle).replace(/^@/, '')}`
          : (e.instagram_url as string) || null,
        site: (e.site as string) || null,
        score: (e.score as number) ?? null,
        statusFunil: (e.status_funil as string) || 'novo',
        ultimoContato: formatTempoRelativo((e.ultima_interacao || e.atualizado_em) as string),
      };
    });

    const csvExportRows = escolasOrdenadas.map((e) => {
      const c = pickPrincipal(e.id as string);
      return {
        escola: (e.nome as string) || '',
        cidade: (e.cidade as string) || '',
        uf: (e.uf as string) || '',
        score: (e.score as number) ?? '',
        status: (e.status_funil as string) || 'novo',
        decisor: (c?.nome as string) || '',
        cargo: (c?.cargo as string) || '',
        email: (c?.email as string) || (e.email_geral as string) || '',
        telefone: (c?.telefone as string) || (e.telefone as string) || '',
        instagram: e.instagram_handle ? `@${e.instagram_handle}` : (e.instagram_url as string) || '',
        site: (e.site as string) || '',
      };
    });

    return {
      metrics: {
        totalEscolas,
        estoqueCenso,
        prontasQualificadas,
        contatadas,
        respostasTotal,
        taxaRespostaPct: `${taxaRespNum.toFixed(1).replace('.', ',')}%`,
        reunioesAgendadas,
        oportunidadesAtivas,
        taxaConversaoPct: `${taxaConvNum.toFixed(1).replace('.', ',')}%`,
        comEmail,
        comTelefone,
        comInstagram,
        comSite,
      },
      atividades: atividades.slice(0, 6),
      leadsRecentes,
      csvExportRows,
    };
  } catch (err) {
    console.error('Erro em getDashboardRealDataAction:', err);
    return empty;
  }
}

export async function getInboxRealDataAction(): Promise<InboxConversationThread[]> {
  await requireUser();
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return [];

    const [{ data: respostas }, { data: interacoes }, { data: escolas }, { data: contatos }] =
      await Promise.all([
        supabaseAdmin
          .from('respostas')
          .select('*')
          .order('recebido_em', { ascending: false })
          .limit(100),
        supabaseAdmin
          .from('interacoes')
          .select('*')
          .not('escola_id', 'is', null)
          .in('tipo', ['email_enviado', 'email_respondido', 'whatsapp'])
          .order('criado_em', { ascending: true })
          .limit(400),
        supabaseAdmin.from('escolas').select('id, nome, cidade, uf, telefone, email_geral'),
        supabaseAdmin.from('contatos').select('id, escola_id, nome, cargo, email, telefone, principal'),
      ]);

    const escolaPorId = new Map((escolas || []).map((e) => [e.id as string, e]));
    const contatoPorId = new Map((contatos || []).map((c) => [c.id as string, c]));
    const contatosPorEscola = new Map<string, (typeof contatos extends (infer U)[] | null ? U : never)[]>();
    for (const c of contatos || []) {
      const list = contatosPorEscola.get(c.escola_id as string) || [];
      list.push(c);
      contatosPorEscola.set(c.escola_id as string, list);
    }

    const threadsMap = new Map<string, InboxConversationThread>();

    const ensureThread = (escolaId: string, contatoId: string | null) => {
      const esc = escolaPorId.get(escolaId);
      const contato = contatoId
        ? contatoPorId.get(contatoId)
        : (contatosPorEscola.get(escolaId) || []).find((c) => c.principal) ||
          (contatosPorEscola.get(escolaId) || [])[0];

      if (!threadsMap.has(escolaId)) {
        threadsMap.set(escolaId, {
          id: escolaId,
          escolaId,
          escolaNome: (esc?.nome as string) || 'Escola',
          cidadeUf: esc ? `${esc.cidade}/${esc.uf}` : '',
          contatoId: (contato?.id as string) || contatoId || null,
          decisorNome: (contato?.nome as string) || 'Diretoria / Secretaria',
          decisorCargo: (contato?.cargo as string) || 'Contato Institucional',
          email: (contato?.email as string) || (esc?.email_geral as string) || null,
          telefone: (contato?.telefone as string) || (esc?.telefone as string) || null,
          canal: 'email',
          preview: '',
          tempo: '—',
          naoLida: false,
          respostaId: null,
          provedorThreadId: null,
          provedorMessageId: null,
          assuntoUltimo: null,
          mensagens: [],
        });
      }
      return threadsMap.get(escolaId)!;
    };

    for (const inter of interacoes || []) {
      const escolaId = inter.escola_id as string;
      if (!escolaId) continue;
      const thread = ensureThread(escolaId, (inter.contato_id as string) || null);
      const isWa = inter.tipo === 'whatsapp';
      const meta = (inter.metadata && typeof inter.metadata === 'object'
        ? inter.metadata
        : {}) as Record<string, unknown>;
      const isIn =
        inter.tipo === 'email_respondido' ||
        meta.direcao === 'recebida' ||
        meta.direction === 'inbound';
      thread.canal = isWa ? 'whatsapp' : 'email';
      thread.mensagens.push({
        id: inter.id as string,
        direction: isIn ? 'inbound' : 'outbound',
        channel: isWa ? 'whatsapp' : 'email',
        subject: (inter.assunto as string) || null,
        body: (inter.conteudo as string) || '',
        createdAt: inter.criado_em as string,
      });
      thread.preview = ((inter.conteudo as string) || (inter.assunto as string) || '').slice(0, 90);
      thread.tempo = formatTempoRelativo(inter.criado_em as string);
      if (inter.assunto) thread.assuntoUltimo = inter.assunto as string;
    }

    for (const r of respostas || []) {
      const escolaId = r.escola_id as string;
      if (!escolaId) continue;
      const thread = ensureThread(escolaId, (r.contato_id as string) || null);
      thread.naoLida = thread.naoLida || !r.tratada;
      thread.respostaId = r.id as string;
      thread.provedorThreadId = (r.provedor_thread_id as string) || null;
      thread.provedorMessageId = (r.provedor_message_id as string) || null;
      if (r.assunto) thread.assuntoUltimo = r.assunto as string;
      if (r.de_email) thread.email = r.de_email as string;
      if (r.de_nome && thread.decisorNome === 'Diretoria / Secretaria') {
        thread.decisorNome = r.de_nome as string;
      }

      const corpo = (r.corpo_texto as string) || (r.assunto as string) || '';
      const alreadyIncluded = thread.mensagens.some(
        (m) => m.direction === 'inbound' && m.body.trim() === corpo.trim()
      );
      if (!alreadyIncluded) {
        thread.mensagens.push({
          id: `resp-${r.id}`,
          direction: 'inbound',
          channel: 'email',
          subject: (r.assunto as string) || null,
          body: corpo,
          createdAt: r.recebido_em as string,
        });
      }
      thread.preview = corpo.slice(0, 90);
      thread.tempo = formatTempoRelativo(r.recebido_em as string);
    }

    const list = Array.from(threadsMap.values());
    for (const t of list) {
      t.mensagens.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    }

    return list.sort((a, b) => {
      if (a.naoLida !== b.naoLida) return a.naoLida ? -1 : 1;
      const lastA = a.mensagens[a.mensagens.length - 1]?.createdAt || '';
      const lastB = b.mensagens[b.mensagens.length - 1]?.createdAt || '';
      return new Date(lastB).getTime() - new Date(lastA).getTime();
    });
  } catch (err) {
    console.error('Erro em getInboxRealDataAction:', err);
    return [];
  }
}

export async function enviarRespostaInboxAction(params: {
  escolaId: string;
  contatoId?: string | null;
  canal: 'email' | 'whatsapp';
  emailDestino?: string | null;
  telefoneDestino?: string | null;
  assunto?: string | null;
  texto: string;
  respostaId?: string | null;
  provedorThreadId?: string | null;
  provedorMessageId?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  await requireUser();

  const texto = params.texto.trim();
  if (!texto) {
    return { success: false, error: 'Digite uma mensagem para enviar.' };
  }

  try {
    if (params.canal === 'whatsapp') {
      if (!params.telefoneDestino) {
        return { success: false, error: 'Contato sem número de WhatsApp/telefone.' };
      }
      const res = await enviarMensagemWhatsApp({
        telefone: params.telefoneDestino,
        texto,
      });
      if (!res.sucesso) {
        return { success: false, error: res.erro || 'Falha ao enviar WhatsApp.' };
      }
      await supabaseAdmin.from('interacoes').insert({
        escola_id: params.escolaId,
        contato_id: params.contatoId || null,
        tipo: 'whatsapp',
        assunto: 'Resposta Inbox WhatsApp',
        conteudo: texto,
        provedor_message_id: res.messageId || null,
        metadata: { telefone: params.telefoneDestino, canal: 'whatsapp', direcao: 'enviada' },
      });
    } else {
      if (!params.emailDestino) {
        return { success: false, error: 'Contato sem e-mail cadastrado.' };
      }
      const assuntoFinal = params.assunto
        ? params.assunto.toLowerCase().startsWith('re:')
          ? params.assunto
          : `Re: ${params.assunto}`
        : 'Contato Littera';

      await enviarEmail({
        para: params.emailDestino,
        assunto: assuntoFinal,
        texto,
        html: `<div style="font-family: sans-serif; font-size: 14px; line-height: 1.6; color: #1e293b;">${texto.replace(/\n/g, '<br />')}</div>`,
        escolaId: params.escolaId,
        contatoId: params.contatoId || null,
        emRespostaA: {
          threadId: params.provedorThreadId || undefined,
          rfcMessageId: params.provedorMessageId || undefined,
        },
      });
    }

    if (params.respostaId) {
      await supabaseAdmin
        .from('respostas')
        .update({ tratada: true })
        .eq('id', params.respostaId);
    }

    revalidatePath('/inbox');
    revalidatePath('/');
    revalidatePath('/pipeline');
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erro ao enviar resposta.',
    };
  }
}

export async function getCadenciasRealDataAction(): Promise<BDRCadencia[]> {
  await requireUser();
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return [];

    const [{ data: sequencias }, { data: inscricoes }, { data: respostas }, { data: reunioes }] =
      await Promise.all([
        supabaseAdmin.from('sequencias').select('*').order('criado_em', { ascending: true }),
        supabaseAdmin.from('inscricoes').select('id, sequencia_id, escola_id, status'),
        supabaseAdmin.from('respostas').select('id, escola_id, inscricao_id'),
        supabaseAdmin.from('reunioes').select('id, escola_id'),
      ]);

    const reunioesEscolas = new Set((reunioes || []).map((r) => r.escola_id as string));

    return (sequencias || []).map((seq) => {
      const ins = (inscricoes || []).filter((i) => i.sequencia_id === seq.id);
      const ativas = ins.filter((i) => i.status === 'ativa').length;
      const insIds = new Set(ins.map((i) => i.id as string));
      const escolaIds = new Set(ins.map((i) => i.escola_id as string));

      const respCount = (respostas || []).filter(
        (r) => insIds.has(r.inscricao_id as string) || escolaIds.has(r.escola_id as string)
      ).length;
      const reuCount = Array.from(escolaIds).filter((eid) => reunioesEscolas.has(eid)).length;
      const taxa = ins.length > 0 ? `${((respCount / ins.length) * 100).toFixed(1).replace('.', ',')}%` : '—';

      return {
        id: seq.id as string,
        nome: seq.nome as string,
        status: seq.ativa ? 'Ativa' : 'Pausada',
        leadsAtivos: ativas,
        taxaResposta: taxa,
        reunioes: reuCount > 0 ? `${reuCount} reuniões` : '0 reuniões',
      };
    });
  } catch (err) {
    console.error('Erro em getCadenciasRealDataAction:', err);
    return [];
  }
}
