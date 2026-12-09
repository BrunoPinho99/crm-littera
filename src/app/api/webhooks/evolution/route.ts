import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { generateText, stepCountIs } from 'ai';
import {
  AGENTE_SYSTEM_PROMPT,
  criarToolsAgente,
  getAgenteApiKey,
  getAgenteModel,
} from '@/lib/agente/core';
import {
  enviarMensagemWhatsApp,
  formatWhatsAppNumber,
} from '@/lib/whatsapp';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Valida o token/apikey da Evolution API com comparação em tempo constante.
 */
function verificarApiKeyEvolution(request: NextRequest): boolean {
  const expectedKey = process.env.EVOLUTION_API_KEY?.trim();
  if (!expectedKey) return false;

  const headerKey =
    request.headers.get('apikey') ||
    request.headers.get('x-api-key') ||
    request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ||
    '';

  if (!headerKey) return false;

  try {
    const a = Buffer.from(expectedKey);
    const b = Buffer.from(headerKey.trim());
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * Compara dois números brasileiros normalizados tolerando presença/ausência do 9º dígito.
 */
function mesmoNumeroBrasileiro(a: string, b: string): boolean {
  const numA = formatWhatsAppNumber(a);
  const numB = formatWhatsAppNumber(b);
  if (!numA || !numB) return false;
  if (numA === numB) return true;

  // Compara DDD + últimos 8 dígitos (resolve variação do 9º dígito no JID do WhatsApp)
  if (numA.startsWith('55') && numB.startsWith('55') && numA.length >= 12 && numB.length >= 12) {
    const dddA = numA.slice(2, 4);
    const dddB = numB.slice(2, 4);
    const sufA = numA.slice(-8);
    const sufB = numB.slice(-8);
    return dddA === dddB && sufA === sufB;
  }

  return false;
}

function extrairTextoMensagem(message: Record<string, unknown> | undefined): string {
  if (!message) return '';
  if (typeof message.conversation === 'string') return message.conversation.trim();

  const extended = message.extendedTextMessage as Record<string, unknown> | undefined;
  if (typeof extended?.text === 'string') return extended.text.trim();

  const image = message.imageMessage as Record<string, unknown> | undefined;
  if (typeof image?.caption === 'string') return image.caption.trim();

  const video = message.videoMessage as Record<string, unknown> | undefined;
  if (typeof video?.caption === 'string') return video.caption.trim();

  return '';
}

export async function POST(request: NextRequest) {
  // 1. Validação obrigatória do header apikey da Evolution API
  if (!verificarApiKeyEvolution(request)) {
    return NextResponse.json(
      { error: 'Chave apikey da Evolution API inválida ou ausente.' },
      { status: 401 }
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const eventName = String(body?.event || '').toLowerCase();
  if (eventName && eventName !== 'messages.upsert' && eventName !== 'messages_upsert') {
    return NextResponse.json({ received: true, ignored: true, reason: 'event_ignored', event: eventName });
  }

  const data = Array.isArray(body?.data) ? body.data[0] : body?.data;
  const key = data?.key as { remoteJid?: string; fromMe?: boolean; id?: string } | undefined;

  if (!key?.remoteJid) {
    return NextResponse.json({ received: true, ignored: true, reason: 'missing_remote_jid' });
  }

  // 2. Ignora mensagens enviadas pelo próprio bot ou oriundas de grupos/broadcast
  if (key.fromMe === true) {
    return NextResponse.json({ received: true, ignored: true, reason: 'from_me' });
  }

  if (
    key.remoteJid.endsWith('@g.us') ||
    key.remoteJid === 'status@broadcast' ||
    key.remoteJid.endsWith('@broadcast')
  ) {
    return NextResponse.json({ received: true, ignored: true, reason: 'group_or_broadcast' });
  }

  const texto = extrairTextoMensagem(data?.message as Record<string, unknown> | undefined);
  if (!texto) {
    return NextResponse.json({ received: true, ignored: true, reason: 'empty_text' });
  }

  const rawSender = key.remoteJid.split('@')[0] || '';
  const senderNumber = formatWhatsAppNumber(rawSender);
  const adminNumber = formatWhatsAppNumber(process.env.ADMIN_WHATSAPP_NUMBER || '');

  // 3. Fluxo ADMIN: mensagem vinda do WhatsApp pessoal autorizado
  if (adminNumber && mesmoNumeroBrasileiro(senderNumber, adminNumber)) {
    if (!getAgenteApiKey()) {
      await enviarMensagemWhatsApp({
        telefone: adminNumber,
        texto: '⚠️ GEMINI_API_KEY não configurada no servidor do CRM.',
      });
      return NextResponse.json({ received: true, handled: 'admin_missing_ai_key' });
    }

    try {
      const result = await generateText({
        model: getAgenteModel(),
        system:
          `${AGENTE_SYSTEM_PROMPT}\n\n` +
          'CANAL ATUAL: Você está respondendo diretamente no WhatsApp pessoal do operador. ' +
          'Seja direto, organizado e use formatação limpa de WhatsApp (*negrito* para destaques).',
        prompt: texto,
        stopWhen: stepCountIs(5),
        tools: criarToolsAgente({ requireApproval: false }),
      });

      const respostaAgente =
        result.text?.trim() ||
        'Ação concluída, mas não houve texto adicional para retornar.';

      await enviarMensagemWhatsApp({
        telefone: adminNumber,
        texto: respostaAgente,
      });

      return NextResponse.json({
        received: true,
        handled: 'admin_command',
        steps: result.steps.length,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro desconhecido';
      console.error('Erro ao processar comando do admin no WhatsApp:', err);
      await enviarMensagemWhatsApp({
        telefone: adminNumber,
        texto: `⚠️ Erro ao executar seu comando no Agente SDR: ${msg}`,
      });
      return NextResponse.json({ received: true, error: msg }, { status: 500 });
    }
  }

  // 4. Fluxo LEAD: verifica se o número pertence a algum contato cadastrado
  const sufixo8 = senderNumber.slice(-8);
  const { data: contatosCandidatos } = await supabaseAdmin
    .from('contatos')
    .select('id, escola_id, nome, cargo, telefone, escolas(id, nome, cidade, uf, status_funil)')
    .ilike('telefone', `%${sufixo8}%`)
    .limit(10);

  type ContatoComEscola = {
    id: string;
    escola_id: string;
    nome: string | null;
    cargo: string | null;
    telefone: string | null;
    escolas?: {
      id: string;
      nome: string;
      cidade: string;
      uf: string;
      status_funil: string;
    } | null;
  };

  let contatoMatch: (Omit<ContatoComEscola, 'id'> & { id: string | null }) | undefined = (
    (contatosCandidatos ?? []) as unknown as ContatoComEscola[]
  ).find((c) => c.telefone && mesmoNumeroBrasileiro(c.telefone, senderNumber));

  // Fallback: o motor envia WhatsApp para o whatsapp ou telefone da escola quando o contato não tem número
  if (!contatoMatch) {
    const { data: escolasCandidatas } = await supabaseAdmin
      .from('escolas')
      .select('id, nome, cidade, uf, status_funil, telefone, whatsapp')
      .or(`telefone.ilike.%${sufixo8}%,whatsapp.ilike.%${sufixo8}%`)
      .limit(10);

    const escolaMatch = (escolasCandidatas ?? []).find(
      (e) =>
        (e.whatsapp && mesmoNumeroBrasileiro(e.whatsapp as string, senderNumber)) ||
        (e.telefone && mesmoNumeroBrasileiro(e.telefone as string, senderNumber))
    );

    if (escolaMatch) {
      contatoMatch = {
        id: null,
        escola_id: escolaMatch.id as string,
        nome: null,
        cargo: null,
        telefone: (escolaMatch.whatsapp || escolaMatch.telefone) as string,
        escolas: {
          id: escolaMatch.id as string,
          nome: escolaMatch.nome as string,
          cidade: escolaMatch.cidade as string,
          uf: escolaMatch.uf as string,
          status_funil: escolaMatch.status_funil as string,
        },
      };
    }
  }

  if (!contatoMatch) {
    return NextResponse.json({
      received: true,
      ignored: true,
      reason: 'unknown_sender',
    });
  }

  const nowIso = new Date().toISOString();
  const escolaNome = contatoMatch.escolas?.nome || 'Escola';
  const decisorNome = contatoMatch.nome || data?.pushName || 'Decisor';

  // 4a. Registra a resposta recebida na tabela de interações
  await supabaseAdmin.from('interacoes').insert({
    escola_id: contatoMatch.escola_id,
    contato_id: contatoMatch.id,
    tipo: 'whatsapp',
    assunto: `Resposta no WhatsApp de ${decisorNome}`,
    conteudo: texto,
    provedor_message_id: key.id || null,
    metadata: {
      canal: 'whatsapp',
      direcao: 'inbound',
      telefone: senderNumber,
      push_name: data?.pushName || null,
    },
  });

  // 4b. Atualiza status da escola para 'respondido' (se ainda não estiver com reunião agendada)
  if (contatoMatch.escolas?.status_funil !== 'reuniao_agendada') {
    await supabaseAdmin
      .from('escolas')
      .update({
        status_funil: 'respondido',
        ultima_interacao: nowIso,
        atualizado_em: nowIso,
      })
      .eq('id', contatoMatch.escola_id);
  }

  // 4c. Pausa e cancela imediatamente todas as sequências e passos futuros dessa escola
  const { data: inscricoesPausadas } = await supabaseAdmin
    .from('inscricoes')
    .update({
      status: 'respondida',
      motivo_fim: 'Resposta recebida no WhatsApp',
      proximo_envio_em: null,
      atualizado_em: nowIso,
    })
    .eq('escola_id', contatoMatch.escola_id)
    .in('status', ['ativa', 'pausada'])
    .select('id');

  const { data: todasInscricoesEscola } = await supabaseAdmin
    .from('inscricoes')
    .select('id')
    .eq('escola_id', contatoMatch.escola_id);

  const inscricaoIdsCancelar = Array.from(
    new Set([
      ...((inscricoesPausadas || []).map((i) => i.id as string)),
      ...((todasInscricoesEscola || []).map((i) => i.id as string)),
    ])
  );

  if (inscricaoIdsCancelar.length > 0) {
    await supabaseAdmin
      .from('fila_envios')
      .update({
        status: 'descartado',
        erro: 'Lead respondeu no WhatsApp — sequência pausada automaticamente.',
      })
      .in('inscricao_id', inscricaoIdsCancelar)
      .in('status', ['aguardando_aprovacao', 'aprovado']);
  }

  // 4d. Notifica o ADMIN_WHATSAPP_NUMBER com resumo da resposta
  if (adminNumber) {
    const previa = texto.length > 260 ? `${texto.slice(0, 260)}...` : texto;
    const notificacao =
      `🔔 *Lead respondeu no WhatsApp!*\n\n` +
      `*Escola:* ${escolaNome}\n` +
      `*Decisor:* ${decisorNome}${contatoMatch.cargo ? ` (${contatoMatch.cargo})` : ''}\n` +
      `*Número:* ${senderNumber}\n\n` +
      `_"${previa}"_\n\n` +
      `⏸️ A sequência automática foi pausada para você assumir a conversa.`;

    await enviarMensagemWhatsApp({
      telefone: adminNumber,
      texto: notificacao,
    });
  }

  return NextResponse.json({
    received: true,
    handled: 'lead_reply',
    escola_id: contatoMatch.escola_id,
    contato_id: contatoMatch.id,
    sequencia_pausada: Boolean(inscricoesPausadas && inscricoesPausadas.length > 0),
  });
}
