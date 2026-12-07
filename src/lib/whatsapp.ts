export interface ResultadoValidacaoWhatsApp {
  valido: boolean;
  numeroFormatado: string;
  motivo?: string;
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
  contatos?: Array<{ nome?: string | null; principal?: boolean }>;
}): string {
  const principal = lead.contatos?.find((c) => c.principal);
  const recipientName =
    principal?.nome?.trim() ||
    lead.nome_decisor?.trim() ||
    'Equipe Diretiva';

  const schoolName = lead.nome || lead.nome_escola || 'sua instituição';

  return (
    `Olá, ${recipientName}! Tudo bem? ` +
    `Aqui é o Bruno da Littera Educacional. ` +
    `Estava acompanhando o trabalho de excelência do ${schoolName} em Brasília e gostaria de compartilhar como estamos ajudando instituições de ensino a economizar tempo e recursos na correção de redações do ENEM com ganho pedagógico real. ` +
    `Você teria 10 minutos esta semana para um breve alinhamento online?`
  );
}

export function getWhatsAppUrl(phone: string, message: string): string {
  const formattedPhone = formatWhatsAppNumber(phone);
  const encodedText = encodeURIComponent(message);
  return `https://wa.me/${formattedPhone}?text=${encodedText}`;
}
