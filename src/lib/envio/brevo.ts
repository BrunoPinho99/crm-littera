import crypto from 'node:crypto';

export interface BrevoSender {
  name: string;
  email: string;
}

export interface BrevoRecipient {
  email: string;
  name?: string | null;
}

export interface BrevoPersistenciaContext {
  filaEnvioId?: string | null;
  escolaId?: string | null;
  contatoId?: string | null;
  caixaEnvioId?: string | null;
  isTeste?: boolean;
}

export interface BrevoEmailPayloadOptions {
  remetente: BrevoSender;
  destinatario: BrevoRecipient;
  assunto: string;
  conteudoHtml: string;
  conteudoTexto: string;
  unsubscribeUrl: string;
  assinaturaHtml?: string | null;
  inReplyTo?: string | null;
  references?: string | null;
  rfcMessageId?: string;
  razaoSocial?: string;
  endereco?: string;
  auditBccEmail?: string | null;
  persistencia?: BrevoPersistenciaContext;
}

export interface BrevoApiPayload {
  sender: {
    name: string;
    email: string;
  };
  to: Array<{
    email: string;
    name?: string;
  }>;
  bcc?: Array<{
    email: string;
  }>;
  subject: string;
  htmlContent: string;
  textContent: string;
  headers: Record<string, string>;
}

export interface BrevoEnvioResponse {
  sucesso: boolean;
  provedorMessageId: string;
  rfcMessageId: string;
  auditBcc?: string | null;
  error?: string;
  detalhes?: unknown;
}

export class BrevoErroPersistido extends Error {
  readonly erroPersistidoNoBanco = true;
  readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = 'BrevoErroPersistido';
    this.statusCode = statusCode;
  }
}

/**
 * Resolve o e-mail opcional de auditoria BCC (BREVO_AUDIT_BCC),
 * garantindo que não duplique o endereço principal do destinatário.
 */
export function resolverAuditBcc(
  destinatarioEmail: string,
  override?: string | null
): string | null {
  const bruto = override !== undefined ? override : process.env.BREVO_AUDIT_BCC;
  const limpo = bruto?.trim().toLowerCase() || '';
  if (!limpo || !limpo.includes('@')) return null;
  if (limpo === destinatarioEmail.trim().toLowerCase()) return null;
  return limpo;
}

/**
 * Gera um RFC 5322 Message-ID único (<uuid@dominio>)
 */
export function gerarRfcMessageId(remetenteEmail: string): string {
  const dominio = remetenteEmail.split('@')[1]?.trim() || 'grupolittera.com.br';
  const uuid = crypto.randomUUID();
  return `<${uuid}@${dominio}>`;
}

/**
 * Monta o rodapé obrigatório em HTML com identificação institucional e link de descadastro
 */
export function montarRodapeHtml(razaoSocial: string, endereco: string, unsubscribeUrl: string): string {
  return `
<br />
<hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0 16px 0;" />
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 11px; line-height: 1.6; color: #64748b;">
  <p style="margin: 0 0 6px 0;">
    <strong>${razaoSocial}</strong> &bull; ${endereco}
  </p>
  <p style="margin: 0 0 8px 0;">
    Você recebeu esta mensagem porque seu contato profissional público foi identificado como responsável institucional ou pedagógico da escola.
  </p>
  <p style="margin: 0;">
    Caso não deseje mais receber nossas mensagens, <a href="${unsubscribeUrl}" style="color: #64748b; text-decoration: underline;">clique aqui para se descadastrar</a>.
  </p>
</div>`.trim();
}

/**
 * Monta o rodapé obrigatório em Texto Puro
 */
export function montarRodapeTexto(razaoSocial: string, endereco: string, unsubscribeUrl: string): string {
  return `
---
${razaoSocial} | ${endereco}
Você recebeu esta mensagem porque seu contato profissional público foi identificado como responsável institucional da escola.
Caso não deseje mais receber contatos, descadastre-se aqui: ${unsubscribeUrl}`.trim();
}

/**
 * Função pura que constrói o payload completo a ser enviado à Brevo API
 */
export function construirPayloadBrevo(options: BrevoEmailPayloadOptions): {
  payload: BrevoApiPayload;
  rfcMessageId: string;
  auditBcc: string | null;
} {
  const razaoSocial = options.razaoSocial || process.env.LITTERA_RAZAO_SOCIAL || 'Littera Educação e Tecnologia LTDA';
  const endereco = options.endereco || process.env.LITTERA_ENDERECO || 'Brasília - DF, Brasil';
  const rfcId = options.rfcMessageId || gerarRfcMessageId(options.remetente.email);

  const rodapeHtml = montarRodapeHtml(razaoSocial, endereco, options.unsubscribeUrl);
  const rodapeTexto = montarRodapeTexto(razaoSocial, endereco, options.unsubscribeUrl);

  let finalHtml = options.conteudoHtml;
  if (options.assinaturaHtml && options.assinaturaHtml.trim()) {
    finalHtml = `${finalHtml}\n<br />\n${options.assinaturaHtml.trim()}`;
  }
  finalHtml = `${finalHtml}\n${rodapeHtml}`;

  const finalTexto = `${options.conteudoTexto.trim()}\n\n${rodapeTexto}`;

  const headers: Record<string, string> = {
    'Message-ID': rfcId,
    'List-Unsubscribe': `<${options.unsubscribeUrl}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };

  if (options.inReplyTo) {
    headers['In-Reply-To'] = options.inReplyTo;
  }
  if (options.references) {
    headers['References'] = options.references;
  }

  const auditBcc = resolverAuditBcc(options.destinatario.email, options.auditBccEmail);

  const payload: BrevoApiPayload = {
    sender: {
      name: options.remetente.name,
      email: options.remetente.email,
    },
    to: [
      {
        email: options.destinatario.email,
        name: options.destinatario.name || undefined,
      },
    ],
    ...(auditBcc ? { bcc: [{ email: auditBcc }] } : {}),
    subject: options.assunto,
    htmlContent: finalHtml,
    textContent: finalTexto,
    headers,
  };

  return { payload, rfcMessageId: rfcId, auditBcc };
}

/**
 * Persiste o messageId retornado pelo Brevo diretamente na fila de envios.
 */
async function persistirSucessoFilaBrevo(
  ctx: BrevoPersistenciaContext | undefined,
  provedorMessageId: string,
  rfcMessageId: string,
  auditBcc: string | null
): Promise<void> {
  if (!ctx?.filaEnvioId) return;
  try {
    const { getAdminSupabase } = await import('@/lib/supabase/admin');
    const supabase = getAdminSupabase();
    const agoraIso = new Date().toISOString();
    await supabase
      .from('fila_envios')
      .update({
        status: 'enviado',
        enviado_em: agoraIso,
        provider_message_id: provedorMessageId,
        delivery_status: 'enviado_brevo',
        delivery_evento_em: agoraIso,
        delivery_detalhes: {
          provedor: 'brevo',
          message_id: provedorMessageId,
          rfc_message_id: rfcMessageId,
          ...(auditBcc ? { audit_bcc: auditBcc } : {}),
        },
        erro: null,
      })
      .eq('id', ctx.filaEnvioId);
  } catch (dbErr) {
    console.error('Falha ao atualizar fila_envios após sucesso Brevo:', dbErr);
  }
}

/**
 * Persiste erro detalhado do Brevo na fila_envios e em interacoes para nunca falhar silenciosamente.
 */
export async function persistirErroBrevo(params: {
  persistencia?: BrevoPersistenciaContext;
  para: string;
  assunto: string;
  texto?: string;
  mensagemErro: string;
  statusCode?: number;
}): Promise<void> {
  const { persistencia, para, assunto, texto, mensagemErro, statusCode } = params;
  const temContextoBanco = Boolean(
    persistencia?.filaEnvioId ||
      persistencia?.escolaId ||
      persistencia?.contatoId ||
      persistencia?.caixaEnvioId
  );
  if (!temContextoBanco) return;

  try {
    const { getAdminSupabase } = await import('@/lib/supabase/admin');
    const supabase = getAdminSupabase();
    const agoraIso = new Date().toISOString();

    if (persistencia?.filaEnvioId) {
      await supabase
        .from('fila_envios')
        .update({
          status: 'erro',
          delivery_status: 'erro',
          delivery_evento_em: agoraIso,
          delivery_detalhes: {
            provedor: 'brevo',
            http_status: statusCode ?? null,
            motivo_erro: mensagemErro,
          },
          erro: mensagemErro.slice(0, 1000),
        })
        .eq('id', persistencia.filaEnvioId);
    }

    await supabase.from('interacoes').insert({
      escola_id: persistencia?.escolaId || null,
      contato_id: persistencia?.contatoId || null,
      caixa_envio_id: persistencia?.caixaEnvioId || null,
      tipo: 'email_erro',
      assunto,
      conteudo: texto || mensagemErro,
      metadata: {
        para: para.trim().toLowerCase(),
        isTeste: Boolean(persistencia?.isTeste),
        provedor: 'brevo',
        status_entrega: 'erro',
        http_status: statusCode ?? null,
        motivo_erro: mensagemErro,
        fila_id: persistencia?.filaEnvioId || null,
      },
    });
  } catch (dbErr) {
    console.error('Falha ao registrar erro do Brevo no Supabase:', dbErr);
  }
}

export function normalizarBrevoApiKey(rawKey?: string | null): string {
  if (!rawKey) return '';
  return rawKey.trim().replace(/^["']|["']$/g, '').trim();
}

/**
 * Envia um e-mail transacional via API v3 do Brevo (POST https://api.brevo.com/v3/smtp/email)
 */
export async function enviarEmailViaBrevo(
  options: BrevoEmailPayloadOptions,
  apiKeyOverride?: string
): Promise<BrevoEnvioResponse> {
  const apiKey = normalizarBrevoApiKey(apiKeyOverride ?? process.env.BREVO_API_KEY);
  if (!apiKey) {
    const msg = 'BREVO_API_KEY não configurada no ambiente.';
    await persistirErroBrevo({
      persistencia: options.persistencia,
      para: options.destinatario.email,
      assunto: options.assunto,
      texto: options.conteudoTexto,
      mensagemErro: msg,
    });
    throw new BrevoErroPersistido(msg);
  }

  const { payload, rfcMessageId, auditBcc } = construirPayloadBrevo(options);

  let response: Response;
  try {
    response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'content-type': 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify(payload),
    });
  } catch (netErr: unknown) {
    const netMsg = netErr instanceof Error ? netErr.message : String(netErr);
    const fullMsg = `Falha de rede ao chamar Brevo API: ${netMsg}`;
    await persistirErroBrevo({
      persistencia: options.persistencia,
      para: options.destinatario.email,
      assunto: options.assunto,
      texto: options.conteudoTexto,
      mensagemErro: fullMsg,
    });
    throw new BrevoErroPersistido(fullMsg);
  }

  if (!response.ok) {
    // Lê o corpo uma única vez (chamar .json() e depois .text() lança "body already used")
    const errorDetail = await response.text().catch(() => '');
    let msg: string;

    if (response.status === 401 || response.status === 403) {
      // Causa mais comum na Vercel: "unrecognised IP address" — o Brevo bloqueia IPs não autorizados.
      if (/ip address|unrecognised ip|unrecognized ip/i.test(errorDetail)) {
        msg = `Brevo recusou o IP do servidor (${response.status}). Em app.brevo.com → Security → Authorised IPs, desative o bloqueio de IPs. Detalhes: ${errorDetail}`;
      } else {
        msg = `Erro de autenticação Brevo API (${response.status}): Chave inválida ou expirada. Detalhes: ${errorDetail}`;
      }
    } else {
      msg = `Falha no envio via Brevo API (${response.status}): ${errorDetail || response.statusText}`;
    }

    await persistirErroBrevo({
      persistencia: options.persistencia,
      para: options.destinatario.email,
      assunto: options.assunto,
      texto: options.conteudoTexto,
      mensagemErro: msg,
      statusCode: response.status,
    });

    throw new BrevoErroPersistido(msg, response.status);
  }

  const data = (await response.json()) as { messageId?: string };
  const messageIdApi = typeof data?.messageId === 'string' ? data.messageId.trim() : '';
  if (!messageIdApi) {
    const msg = 'Brevo API respondeu sucesso HTTP sem retornar messageId.';
    await persistirErroBrevo({
      persistencia: options.persistencia,
      para: options.destinatario.email,
      assunto: options.assunto,
      texto: options.conteudoTexto,
      mensagemErro: msg,
      statusCode: response.status,
    });
    throw new BrevoErroPersistido(msg, response.status);
  }

  await persistirSucessoFilaBrevo(options.persistencia, messageIdApi, rfcMessageId, auditBcc);

  return {
    sucesso: true,
    provedorMessageId: messageIdApi,
    rfcMessageId,
    auditBcc,
  };
}
