export const MAX_WHATSAPP_DIARIO_PADRAO = 10;
export const WHATSAPP_DELAY_MIN_MS_PADRAO = 4000;
export const WHATSAPP_DELAY_MAX_MS_PADRAO = 10000;

export interface ResultadoValidacaoWhatsApp {
  valido: boolean;
  numeroFormatado: string;
  motivo?: string;
}

export interface ResultadoVerificacaoAtivoWhatsApp extends ResultadoValidacaoWhatsApp {
  ativo: boolean;
  jid?: string | null;
}

export interface EnviarMensagemWhatsAppParams {
  telefone: string;
  texto: string;
}

export interface ResultadoEnvioWhatsApp {
  sucesso: boolean;
  messageId?: string | null;
  numeroFormatado?: string;
  statusHttp?: number;
  erro?: string;
}

export function sortearDelayWhatsAppMs(
  minMs: number = WHATSAPP_DELAY_MIN_MS_PADRAO,
  maxMs: number = WHATSAPP_DELAY_MAX_MS_PADRAO,
  randomFn: () => number = Math.random
): number {
  const min = Math.max(0, Math.floor(minMs));
  const max = Math.max(min, Math.floor(maxMs));
  if (min === max) return min;
  return Math.floor(min + randomFn() * (max - min + 1));
}

export function formatWhatsAppNumber(phone: string): string {
  // Remove todos os caracteres não numéricos
  const clean = phone.replace(/\D/g, '');
  if (!clean) return '';

  // Se já tiver DDI (55)
  if (clean.startsWith('55') && clean.length >= 12) {
    return clean;
  }

  // Se for DDD (ex: 61999999999 ou 6133333333)
  if (clean.length === 10 || clean.length === 11) {
    return `55${clean}`;
  }

  // Se for número local sem DDD, assume Brasília (61)
  if (clean.length === 8 || clean.length === 9) {
    return `5561${clean}`;
  }

  return clean;
}

export function validarNumeroWhatsApp(phone: string): ResultadoValidacaoWhatsApp {
  const numeroFormatado = formatWhatsAppNumber(phone || '');

  if (!numeroFormatado) {
    return {
      valido: false,
      numeroFormatado: '',
      motivo: 'Número de telefone não informado.',
    };
  }

  if (!numeroFormatado.startsWith('55')) {
    return {
      valido: false,
      numeroFormatado,
      motivo: 'Número fora do padrão brasileiro (DDI 55).',
    };
  }

  // Padrão brasileiro: 55 + DDD (2) + 8 ou 9 dígitos = 12 ou 13 dígitos
  if (numeroFormatado.length < 12 || numeroFormatado.length > 13) {
    return {
      valido: false,
      numeroFormatado,
      motivo: `Quantidade de dígitos inválida (${numeroFormatado.length}). Esperado 12 ou 13 dígitos no padrão 55 + DDD + Número.`,
    };
  }

  const ddd = Number(numeroFormatado.slice(2, 4));
  if (Number.isNaN(ddd) || ddd < 11 || ddd > 99) {
    return {
      valido: false,
      numeroFormatado,
      motivo: `DDD inválido (${numeroFormatado.slice(2, 4)}).`,
    };
  }

  const corpoNumero = numeroFormatado.slice(4);
  if (/^(\d)\1+$/.test(corpoNumero)) {
    return {
      valido: false,
      numeroFormatado,
      motivo: 'Número inválido (sequência repetida).',
    };
  }

  return {
    valido: true,
    numeroFormatado,
  };
}

/**
 * Confirma via Evolution API (/chat/whatsappNumbers/{instance}) se o número
 * realmente possui conta ativa de WhatsApp antes de disparar na cadência.
 */
export async function verificarNumeroAtivoWhatsApp(
  phone: string
): Promise<ResultadoVerificacaoAtivoWhatsApp> {
  const validacao = validarNumeroWhatsApp(phone);
  if (!validacao.valido) {
    return {
      ...validacao,
      ativo: false,
    };
  }

  if (process.env.EVOLUTION_SKIP_NUMBER_CHECK === 'true') {
    return {
      ...validacao,
      ativo: true,
    };
  }

  const apiUrl = process.env.EVOLUTION_API_URL?.replace(/\/+$/, '');
  const apiKey = process.env.EVOLUTION_API_KEY;
  const instanceName = process.env.EVOLUTION_INSTANCE_NAME;

  if (!apiUrl || !apiKey || !instanceName) {
    return {
      valido: false,
      ativo: false,
      numeroFormatado: validacao.numeroFormatado,
      motivo: 'Evolution API não configurada para confirmar WhatsApp ativo.',
    };
  }

  const endpoint = `${apiUrl}/chat/whatsappNumbers/${encodeURIComponent(instanceName)}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: apiKey,
      },
      body: JSON.stringify({
        numbers: [validacao.numeroFormatado],
      }),
    });

    if (!response.ok) {
      return {
        valido: false,
        ativo: false,
        numeroFormatado: validacao.numeroFormatado,
        motivo: `Evolution API não confirmou WhatsApp ativo (HTTP ${response.status}).`,
      };
    }

    const parsed = (await response.json()) as unknown;
    const lista = Array.isArray(parsed)
      ? parsed
      : Array.isArray((parsed as Record<string, unknown> | null)?.data)
        ? ((parsed as Record<string, unknown>).data as unknown[])
        : [];

    const item = lista[0] as { exists?: boolean; jid?: string; number?: string } | undefined;
    if (!item || item.exists !== true) {
      return {
        valido: false,
        ativo: false,
        numeroFormatado: validacao.numeroFormatado,
        jid: item?.jid || null,
        motivo: 'Número não possui WhatsApp ativo confirmado.',
      };
    }

    const jidDigits = item.jid ? item.jid.split('@')[0].replace(/\D/g, '') : '';
    const finalNumber =
      jidDigits && jidDigits.startsWith('55') && (jidDigits.length === 12 || jidDigits.length === 13)
        ? jidDigits
        : validacao.numeroFormatado;

    return {
      valido: true,
      ativo: true,
      numeroFormatado: finalNumber,
      jid: item.jid || null,
    };
  } catch (err) {
    return {
      valido: false,
      ativo: false,
      numeroFormatado: validacao.numeroFormatado,
      motivo:
        err instanceof Error
          ? `Falha ao verificar WhatsApp na Evolution API: ${err.message}`
          : 'Erro ao verificar WhatsApp ativo.',
    };
  }
}

/**
 * Dispara mensagem de texto via Evolution API (/message/sendText/{instance}).
 */
export async function enviarMensagemWhatsApp({
  telefone,
  texto,
}: EnviarMensagemWhatsAppParams): Promise<ResultadoEnvioWhatsApp> {
  const validacao = validarNumeroWhatsApp(telefone);
  if (!validacao.valido) {
    return {
      sucesso: false,
      numeroFormatado: validacao.numeroFormatado,
      erro: validacao.motivo || 'Número de WhatsApp inválido.',
    };
  }

  const textoLimpo = texto.trim();
  if (!textoLimpo) {
    return {
      sucesso: false,
      numeroFormatado: validacao.numeroFormatado,
      erro: 'O texto da mensagem de WhatsApp não pode estar vazio.',
    };
  }

  const apiUrl = process.env.EVOLUTION_API_URL?.replace(/\/+$/, '');
  const apiKey = process.env.EVOLUTION_API_KEY;
  const instanceName = process.env.EVOLUTION_INSTANCE_NAME;

  if (!apiUrl || !apiKey || !instanceName) {
    return {
      sucesso: false,
      numeroFormatado: validacao.numeroFormatado,
      erro: 'Evolution API não configurada: verifique EVOLUTION_API_URL, EVOLUTION_API_KEY e EVOLUTION_INSTANCE_NAME.',
    };
  }

  const endpoint = `${apiUrl}/message/sendText/${encodeURIComponent(instanceName)}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: apiKey,
      },
      body: JSON.stringify({
        number: validacao.numeroFormatado,
        text: textoLimpo,
      }),
    });

    const rawBody = await response.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const apiErr =
        (typeof parsed?.message === 'string' && parsed.message) ||
        (typeof parsed?.error === 'string' && parsed.error) ||
        rawBody ||
        `HTTP ${response.status}`;

      return {
        sucesso: false,
        numeroFormatado: validacao.numeroFormatado,
        statusHttp: response.status,
        erro: `Falha na Evolution API (${response.status}): ${apiErr}`,
      };
    }

    const keyObj = parsed?.key as Record<string, unknown> | undefined;
    const messageId =
      (typeof keyObj?.id === 'string' && keyObj.id) ||
      (typeof parsed?.messageId === 'string' && parsed.messageId) ||
      (typeof parsed?.id === 'string' && parsed.id) ||
      null;

    return {
      sucesso: true,
      messageId,
      numeroFormatado: validacao.numeroFormatado,
      statusHttp: response.status,
    };
  } catch (err) {
    return {
      sucesso: false,
      numeroFormatado: validacao.numeroFormatado,
      erro:
        err instanceof Error
          ? `Erro de rede ao conectar à Evolution API: ${err.message}`
          : 'Erro inesperado ao enviar mensagem via Evolution API.',
    };
  }
}

export function generateWhatsAppMessage(lead: {
  nome?: string;
  nome_escola?: string;
  nome_decisor?: string | null;
  cidade?: string | null;
  contatos?: Array<{ nome?: string | null; principal?: boolean }>;
}): string {
  const principal = lead.contatos?.find((c) => c.principal);
  const recipientName =
    principal?.nome?.trim() ||
    lead.nome_decisor?.trim() ||
    '';

  const schoolName = lead.nome || lead.nome_escola || 'sua instituição';
  const saudacao = recipientName
    ? `Olá, ${recipientName}! Tudo bem?`
    : `Olá, equipe da ${schoolName}! Tudo bem?`;
  const cidadeTrecho = lead.cidade?.trim() ? ` em ${lead.cidade.trim()}` : '';

  return (
    `${saudacao} ` +
    `Aqui é o Bruno, da Littera. ` +
    `Acompanhamos o trabalho da ${schoolName}${cidadeTrecho} e queria mostrar como ajudamos escolas e cursinhos na correção de redações no padrão ENEM (5 competências oficiais do INEP), reduzindo sobrecarga dos professores e custos operacionais. ` +
    `Você teria 10 minutos esta semana para um breve alinhamento online?`
  );
}

export function getWhatsAppUrl(phone: string, message: string): string {
  const formattedPhone = formatWhatsAppNumber(phone);
  const encodedText = encodeURIComponent(message);
  return `https://wa.me/${formattedPhone}?text=${encodedText}`;
}
