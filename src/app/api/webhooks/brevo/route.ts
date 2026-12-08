import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

type BrevoEventType =
  | 'request'
  | 'delivered'
  | 'opened'
  | 'unique_opened'
  | 'proxy_open'
  | 'click'
  | 'soft_bounce'
  | 'hard_bounce'
  | 'invalid_email'
  | 'deferred'
  | 'spam'
  | 'unsubscribed'
  | 'blocked'
  | 'error';

export interface BrevoWebhookPayload {
  event?: string;
  email?: string;
  'message-id'?: string;
  messageId?: string;
  subject?: string;
  date?: string;
  ts_event?: number;
  ts_epoch?: number;
  link?: string;
  reason?: string;
  tag?: string;
}

export const BREVO_EVENT_TO_STATUS: Record<string, string> = {
  request: 'enviado_brevo',
  delivered: 'entregue',
  opened: 'aberto',
  unique_opened: 'aberto',
  proxy_open: 'aberto',
  click: 'clicado',
  soft_bounce: 'bounce_temporario',
  hard_bounce: 'bounce_permanente',
  invalid_email: 'email_invalido',
  deferred: 'adiado',
  spam: 'spam',
  unsubscribed: 'descadastrado',
  blocked: 'bloqueado',
  error: 'erro',
};

const ORDEM_PROGRESSAO_POSITIVA: Record<string, number> = {
  enviado: 1,
  enviado_brevo: 1,
  adiado: 1,
  entregue: 2,
  aberto: 3,
  clicado: 4,
};

const STATUS_NEGATIVOS_TERMINAIS = new Set([
  'bounce_permanente',
  'email_invalido',
  'bloqueado',
  'spam',
  'descadastrado',
  'erro',
]);

/**
 * Resolve qual status deve prevalecer para evitar que um evento atrasado de 'delivered'
 * rebaixe um envio que já foi registrado como 'aberto' ou 'clicado'.
 */
export function resolverStatusEntrega(atual: string | null | undefined, novo: string): string {
  const atualNorm = (atual || '').trim().toLowerCase();
  const novoNorm = novo.trim().toLowerCase();

  if (!atualNorm) return novoNorm;
  if (STATUS_NEGATIVOS_TERMINAIS.has(novoNorm)) return novoNorm;
  if (STATUS_NEGATIVOS_TERMINAIS.has(atualNorm)) return atualNorm;
  if (novoNorm === 'bounce_temporario') return novoNorm;

  const rankAtual = ORDEM_PROGRESSAO_POSITIVA[atualNorm] || 0;
  const rankNovo = ORDEM_PROGRESSAO_POSITIVA[novoNorm] || 0;
  if (rankAtual > rankNovo && rankNovo > 0) {
    return atualNorm;
  }
  return novoNorm;
}

/**
 * Valida o segredo do webhook do Brevo (se configurado em BREVO_WEBHOOK_SECRET).
 * Aceita via query param (?token=...), header x-brevo-secret ou Authorization: Bearer ...
 */
function verificarSegredoBrevo(request: NextRequest): boolean {
  const expected = process.env.BREVO_WEBHOOK_SECRET?.trim();
  if (!expected) return true;

  const provided =
    request.nextUrl.searchParams.get('token')?.trim() ||
    request.headers.get('x-brevo-secret')?.trim() ||
    request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ||
    '';

  if (!provided) return false;

  try {
    const a = Buffer.from(expected);
    const b = Buffer.from(provided);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function normalizarTimestamp(payload: BrevoWebhookPayload): string {
  if (typeof payload.ts_epoch === 'number' && payload.ts_epoch > 0) {
    return new Date(payload.ts_epoch).toISOString();
  }
  if (typeof payload.ts_event === 'number' && payload.ts_event > 0) {
    return new Date(payload.ts_event * 1000).toISOString();
  }
  if (payload.date) {
    const parsed = new Date(payload.date);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return new Date().toISOString();
}

function gerarVariantesMessageId(rawMessageId: string): string[] {
  if (!rawMessageId) return [];
  const semColchetes = rawMessageId.replace(/^<|>$/g, '');
  const comColchetes = `<${semColchetes}>`;
  return Array.from(new Set([rawMessageId, semColchetes, comColchetes].filter(Boolean)));
}

async function processarEventoBrevo(payload: BrevoWebhookPayload) {
  const event = String(payload.event || '').trim().toLowerCase() as BrevoEventType;
  const email = payload.email ? String(payload.email).trim().toLowerCase() : '';
  const rawMessageId = String(payload['message-id'] || payload.messageId || '').trim();

  if (!event) {
    return { received: true, ignored: true, reason: 'missing_event' };
  }

  const statusEntrega = BREVO_EVENT_TO_STATUS[event] || event;
  const eventoEm = normalizarTimestamp(payload);
  const msgIds = gerarVariantesMessageId(rawMessageId);

  interface InteracaoBrevoRow {
    id: string;
    escola_id: string | null;
    contato_id: string | null;
    metadata: Record<string, unknown> | null;
  }

  interface FilaBrevoRow {
    id: string;
    inscricao_id: string;
    contato_id: string | null;
    para: string;
    status: string;
    delivery_status: string | null;
    delivery_detalhes: Record<string, unknown> | null;
  }

  let interacao: InteracaoBrevoRow | null = null;
  let filaItem: FilaBrevoRow | null = null;

  if (msgIds.length > 0) {
    const [{ data: interacaoData }, { data: filaData }] = await Promise.all([
      supabaseAdmin
        .from('interacoes')
        .select('id, escola_id, contato_id, metadata')
        .in('provedor_message_id', msgIds)
        .order('criado_em', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from('fila_envios')
        .select('id, inscricao_id, contato_id, para, status, delivery_status, delivery_detalhes')
        .in('provider_message_id', msgIds)
        .order('criado_em', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (interacaoData) {
      interacao = interacaoData as InteracaoBrevoRow;
    }
    if (filaData) {
      filaItem = filaData as FilaBrevoRow;
    }
  }

  // Ignora eventos gerados exclusivamente pela cópia de auditoria BREVO_AUDIT_BCC
  const auditBcc = process.env.BREVO_AUDIT_BCC?.trim().toLowerCase();
  const destinatarioOriginal = (
    filaItem?.para ||
    (interacao?.metadata?.para ? String(interacao.metadata.para) : '')
  )
    .trim()
    .toLowerCase();
  if (auditBcc && email && email === auditBcc && destinatarioOriginal && destinatarioOriginal !== auditBcc) {
    return {
      received: true,
      ignored: true,
      reason: 'audit_bcc_copy',
      event,
    };
  }

  const isOpen = event === 'opened' || event === 'unique_opened' || event === 'proxy_open';
  const isClick = event === 'click';
  const isBounceDefinitivo = event === 'hard_bounce' || event === 'invalid_email' || event === 'blocked';
  const isBounceTemporario = event === 'soft_bounce';
  const isOptOut = event === 'spam' || event === 'unsubscribed';
  const isFalhaEntrega = isBounceDefinitivo || isBounceTemporario || isOptOut || event === 'error';

  const novoEventoLog = {
    event,
    status: statusEntrega,
    em: eventoEm,
    ...(payload.link ? { link: payload.link } : {}),
    ...(payload.reason ? { reason: payload.reason } : {}),
  };

  let statusFinalPersistido = statusEntrega;

  // 1. Atualiza metadata da interação
  if (interacao) {
    const prevMeta = (interacao.metadata && typeof interacao.metadata === 'object'
      ? interacao.metadata
      : {}) as Record<string, unknown>;

    const prevEventos = Array.isArray(prevMeta.eventos_brevo) ? prevMeta.eventos_brevo : [];
    const aberturasPrev = typeof prevMeta.aberturas === 'number' ? prevMeta.aberturas : 0;
    const cliquesPrev = typeof prevMeta.cliques === 'number' ? prevMeta.cliques : 0;
    const statusAtualInteracao = typeof prevMeta.status_entrega === 'string' ? prevMeta.status_entrega : null;
    statusFinalPersistido = resolverStatusEntrega(statusAtualInteracao, statusEntrega);

    const nextMeta: Record<string, unknown> = {
      ...prevMeta,
      status_entrega: statusFinalPersistido,
      ultimo_evento_brevo: event,
      ultimo_evento_em: eventoEm,
      aberturas: isOpen ? aberturasPrev + 1 : aberturasPrev,
      cliques: isClick ? cliquesPrev + 1 : cliquesPrev,
      ...(event === 'delivered' && !prevMeta.entregue_em ? { entregue_em: eventoEm } : {}),
      ...(isOpen && !prevMeta.aberto_em ? { aberto_em: eventoEm } : {}),
      ...(isClick && !prevMeta.clicado_em ? { clicado_em: eventoEm } : {}),
      ...(payload.link ? { ultimo_link_clicado: payload.link } : {}),
      ...(payload.reason ? { motivo_erro: payload.reason } : {}),
      eventos_brevo: [...prevEventos.slice(-19), novoEventoLog],
    };

    await supabaseAdmin
      .from('interacoes')
      .update({ metadata: nextMeta })
      .eq('id', interacao.id);
  }

  // 2. Atualiza o registro correspondente em fila_envios pelo provider_message_id
  if (filaItem) {
    const prevDet = (filaItem.delivery_detalhes && typeof filaItem.delivery_detalhes === 'object'
      ? filaItem.delivery_detalhes
      : {}) as Record<string, unknown>;
    const prevEventos = Array.isArray(prevDet.eventos_brevo) ? prevDet.eventos_brevo : [];
    const aberturasPrev = typeof prevDet.aberturas === 'number' ? prevDet.aberturas : 0;
    const cliquesPrev = typeof prevDet.cliques === 'number' ? prevDet.cliques : 0;
    const statusFilaAtual = filaItem.delivery_status || null;
    const statusFilaFinal = resolverStatusEntrega(statusFilaAtual, statusEntrega);
    statusFinalPersistido = statusFilaFinal;

    const nextDet: Record<string, unknown> = {
      ...prevDet,
      status_entrega: statusFilaFinal,
      ultimo_evento_brevo: event,
      ultimo_evento_em: eventoEm,
      aberturas: isOpen ? aberturasPrev + 1 : aberturasPrev,
      cliques: isClick ? cliquesPrev + 1 : cliquesPrev,
      ...(event === 'delivered' && !prevDet.entregue_em ? { entregue_em: eventoEm } : {}),
      ...(isOpen && !prevDet.aberto_em ? { aberto_em: eventoEm } : {}),
      ...(isClick && !prevDet.clicado_em ? { clicado_em: eventoEm } : {}),
      ...(payload.link ? { ultimo_link_clicado: payload.link } : {}),
      ...(payload.reason ? { motivo_erro: payload.reason } : {}),
      eventos_brevo: [...prevEventos.slice(-19), novoEventoLog],
    };

    const filaUpdate: Record<string, unknown> = {
      delivery_status: statusFilaFinal,
      delivery_evento_em: eventoEm,
      delivery_detalhes: nextDet,
    };

    if (isFalhaEntrega) {
      filaUpdate.erro = payload.reason
        ? `Brevo (${event}): ${payload.reason}`
        : `Brevo reportou evento: ${event}`;
    } else if (event === 'delivered' && filaItem.status === 'enviado') {
      filaUpdate.erro = null;
    }

    await supabaseAdmin
      .from('fila_envios')
      .update(filaUpdate)
      .eq('id', filaItem.id);
  }

  let contatoIdAlvo = interacao?.contato_id || filaItem?.contato_id || null;
  let escolaIdAlvo = interacao?.escola_id || null;

  if (!escolaIdAlvo && filaItem?.inscricao_id) {
    const { data: insc } = await supabaseAdmin
      .from('inscricoes')
      .select('escola_id, contato_id')
      .eq('id', filaItem.inscricao_id)
      .maybeSingle();
    if (insc) {
      escolaIdAlvo = (insc.escola_id as string | null) || null;
      contatoIdAlvo = contatoIdAlvo || (insc.contato_id as string | null) || null;
    }
  }

  // 3. Higiene automática de lista e proteção de entregabilidade
  if (email && isOptOut) {
    await supabaseAdmin.from('descadastros').upsert(
      {
        email,
        escola_id: escolaIdAlvo,
        contato_id: contatoIdAlvo,
        motivo: event === 'spam' ? 'Marcado como spam (Brevo webhook)' : 'Descadastro via Brevo webhook',
      },
      { onConflict: 'email' }
    );
  }

  // Em hard_bounce, invalid_email ou blocked, marca o e-mail como inválido para nunca tentar reenviar
  if (isBounceDefinitivo) {
    const agoraIso = new Date().toISOString();
    if (contatoIdAlvo) {
      await supabaseAdmin
        .from('contatos')
        .update({ email_status: 'invalido', email_verificado_em: agoraIso, atualizado_em: agoraIso })
        .eq('id', contatoIdAlvo);
    }
    if (email) {
      await supabaseAdmin
        .from('contatos')
        .update({ email_status: 'invalido', email_verificado_em: agoraIso, atualizado_em: agoraIso })
        .ilike('email', email);
      await supabaseAdmin
        .from('escolas')
        .update({ email_geral_status: 'invalido', email_geral_verificado_em: agoraIso, atualizado_em: agoraIso })
        .ilike('email_geral', email);
    }
  }

  // Registra o bounce na timeline (o motor usa isso como condição de parada)
  if (isBounceDefinitivo && escolaIdAlvo) {
    await supabaseAdmin.from('interacoes').insert({
      escola_id: escolaIdAlvo,
      contato_id: contatoIdAlvo,
      tipo: 'email_bounce',
      assunto: event === 'blocked'
        ? `Bloqueio no Brevo: ${email || 'destinatário'}`
        : `Bounce definitivo: ${email || 'destinatário'}`,
      conteudo: payload.reason || null,
      metadata: {
        origem: 'brevo_webhook',
        event,
        email,
        interacao_original_id: interacao?.id || null,
        fila_id: filaItem?.id || null,
      },
    });
  }

  // Encerra sequências ativas/pausadas do contato e descarta passos futuros pendentes
  if (contatoIdAlvo && (isBounceDefinitivo || isOptOut)) {
    const { data: inscricoesAfetadas } = await supabaseAdmin
      .from('inscricoes')
      .update({
        status: isBounceDefinitivo ? 'bounce' : 'descadastrada',
        motivo_fim: `Brevo: ${event}`,
        atualizado_em: new Date().toISOString(),
      })
      .eq('contato_id', contatoIdAlvo)
      .in('status', ['ativa', 'pausada'])
      .select('id');

    const ids = (inscricoesAfetadas || []).map((i) => i.id);
    if (ids.length > 0) {
      await supabaseAdmin
        .from('fila_envios')
        .update({ status: 'descartado', erro: `Sequência encerrada (Brevo: ${event})` })
        .in('inscricao_id', ids)
        .in('status', ['aguardando_aprovacao', 'aprovado']);
    }

    if (isOptOut) {
      await supabaseAdmin.from('contatos').update({ descadastrado: true }).eq('id', contatoIdAlvo);
    }
  }

  return {
    received: true,
    event,
    status_entrega: statusFinalPersistido,
    interacao_atualizada: Boolean(interacao),
    fila_atualizada: Boolean(filaItem),
  };
}

export async function POST(request: NextRequest) {
  if (!verificarSegredoBrevo(request)) {
    return NextResponse.json(
      { error: 'Token de autenticação do webhook Brevo inválido ou ausente.' },
      { status: 401 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  if (Array.isArray(rawBody)) {
    const resultados = [];
    for (const item of rawBody) {
      if (item && typeof item === 'object') {
        resultados.push(await processarEventoBrevo(item as BrevoWebhookPayload));
      }
    }
    return NextResponse.json({
      received: true,
      batch: true,
      total: resultados.length,
      resultados,
    });
  }

  if (!rawBody || typeof rawBody !== 'object') {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const resultado = await processarEventoBrevo(rawBody as BrevoWebhookPayload);
  return NextResponse.json(resultado);
}
