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

interface BrevoWebhookPayload {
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

const EVENT_TO_STATUS: Record<string, string> = {
  request: 'enviado',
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

export async function POST(request: NextRequest) {
  if (!verificarSegredoBrevo(request)) {
    return NextResponse.json(
      { error: 'Token de autenticação do webhook Brevo inválido ou ausente.' },
      { status: 401 }
    );
  }

  let payload: BrevoWebhookPayload;
  try {
    payload = (await request.json()) as BrevoWebhookPayload;
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const event = String(payload.event || '').toLowerCase() as BrevoEventType;
  const email = payload.email ? String(payload.email).trim().toLowerCase() : '';
  const rawMessageId = String(payload['message-id'] || payload.messageId || '').trim();

  if (!event) {
    return NextResponse.json({ received: true, ignored: true, reason: 'missing_event' });
  }

  const statusEntrega = EVENT_TO_STATUS[event] || event;
  const eventoEm = normalizarTimestamp(payload);

  // 1. Localiza a interação original pelo provedor_message_id (com ou sem < >)
  let interacao: {
    id: string;
    escola_id: string | null;
    contato_id: string | null;
    metadata: Record<string, unknown> | null;
  } | null = null;

  if (rawMessageId) {
    const semColchetes = rawMessageId.replace(/^<|>$/g, '');
    const comColchetes = `<${semColchetes}>`;

    const { data } = await supabaseAdmin
      .from('interacoes')
      .select('id, escola_id, contato_id, metadata')
      .in('provedor_message_id', [rawMessageId, semColchetes, comColchetes])
      .order('criado_em', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data) {
      interacao = data as {
        id: string;
        escola_id: string | null;
        contato_id: string | null;
        metadata: Record<string, unknown> | null;
      };
    }
  }

  // 2. Atualiza metadata da interação com rastreamento de entrega/abertura/clique/bounce
  if (interacao) {
    const prevMeta = (interacao.metadata && typeof interacao.metadata === 'object'
      ? interacao.metadata
      : {}) as Record<string, unknown>;

    const prevEventos = Array.isArray(prevMeta.eventos_brevo) ? prevMeta.eventos_brevo : [];
    const novoEvento = {
      event,
      status: statusEntrega,
      em: eventoEm,
      ...(payload.link ? { link: payload.link } : {}),
      ...(payload.reason ? { reason: payload.reason } : {}),
    };

    const aberturasPrev = typeof prevMeta.aberturas === 'number' ? prevMeta.aberturas : 0;
    const cliquesPrev = typeof prevMeta.cliques === 'number' ? prevMeta.cliques : 0;

    const isOpen = event === 'opened' || event === 'unique_opened' || event === 'proxy_open';
    const isClick = event === 'click';

    const nextMeta: Record<string, unknown> = {
      ...prevMeta,
      status_entrega: statusEntrega,
      ultimo_evento_brevo: event,
      ultimo_evento_em: eventoEm,
      aberturas: isOpen ? aberturasPrev + 1 : aberturasPrev,
      cliques: isClick ? cliquesPrev + 1 : cliquesPrev,
      ...(event === 'delivered' && !prevMeta.entregue_em ? { entregue_em: eventoEm } : {}),
      ...(isOpen && !prevMeta.aberto_em ? { aberto_em: eventoEm } : {}),
      ...(isClick && !prevMeta.clicado_em ? { clicado_em: eventoEm } : {}),
      ...(payload.link ? { ultimo_link_clicado: payload.link } : {}),
      ...(payload.reason ? { motivo_erro: payload.reason } : {}),
      eventos_brevo: [...prevEventos.slice(-19), novoEvento],
    };

    await supabaseAdmin
      .from('interacoes')
      .update({ metadata: nextMeta })
      .eq('id', interacao.id);
  }

  // 3. Higiene automática de lista e proteção de entregabilidade
  if (email && (event === 'unsubscribed' || event === 'spam')) {
    await supabaseAdmin.from('descadastros').upsert(
      {
        email,
        escola_id: interacao?.escola_id ?? null,
        contato_id: interacao?.contato_id ?? null,
        motivo: event === 'spam' ? 'Marcado como spam (Brevo webhook)' : 'Descadastro via Brevo webhook',
      },
      { onConflict: 'email' }
    );
  }

  if (event === 'hard_bounce' || event === 'invalid_email') {
    if (interacao?.contato_id) {
      await supabaseAdmin
        .from('contatos')
        .update({ email_status: 'invalido', atualizado_em: new Date().toISOString() })
        .eq('id', interacao.contato_id);
    } else if (email) {
      await supabaseAdmin
        .from('contatos')
        .update({ email_status: 'invalido', atualizado_em: new Date().toISOString() })
        .ilike('email', email);
    }
  }

  const isBounceDefinitivo = event === 'hard_bounce' || event === 'invalid_email';
  const isOptOut = event === 'spam' || event === 'unsubscribed';

  // Registra o bounce na timeline (o motor usa isso como condição de parada)
  if (isBounceDefinitivo && interacao?.escola_id) {
    await supabaseAdmin.from('interacoes').insert({
      escola_id: interacao.escola_id,
      contato_id: interacao.contato_id,
      tipo: 'email_bounce',
      assunto: `Bounce definitivo: ${email || 'destinatário'}`,
      conteudo: payload.reason || null,
      metadata: { origem: 'brevo_webhook', event, email, interacao_original_id: interacao.id },
    });
  }

  // Encerra sequências ativas/pausadas do contato e descarta o que estava na fila
  if (interacao?.contato_id && (isBounceDefinitivo || isOptOut)) {
    const { data: inscricoesAfetadas } = await supabaseAdmin
      .from('inscricoes')
      .update({
        status: isBounceDefinitivo ? 'bounce' : 'descadastrada',
        motivo_fim: `Brevo: ${event}`,
        atualizado_em: new Date().toISOString(),
      })
      .eq('contato_id', interacao.contato_id)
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
      await supabaseAdmin.from('contatos').update({ descadastrado: true }).eq('id', interacao.contato_id);
    }
  }

  return NextResponse.json({
    received: true,
    event,
    status_entrega: statusEntrega,
    interacao_atualizada: Boolean(interacao),
  });
}
