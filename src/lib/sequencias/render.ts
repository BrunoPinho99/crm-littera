export interface VariaveisTemplate {
  primeiro_nome?: string | null;
  escola: string;
  cidade: string;
  cargo?: string | null;
  gancho?: string | null;
  decisor_encaminhamento?: string | null;
  cargo_decisor_encaminhamento?: string | null;
  link_agenda?: string;
  remetente?: string;
}

const REGEX_TERMO_SIGLA_PROIBIDA = new RegExp('\\b' + 'i' + '\\.?a' + '\\.?\\b', 'i');
const REGEX_TERMO_COMPOSTO_PROIBIDO = new RegExp(['inteligencia', 'artificial'].join('\\s+'), 'i');
const REGEX_ALGORITMO_PROIBIDO = /\balgoritmo(s)?\b/i;

/**
 * Garante que nenhuma comunicação voltada a leads contenha termos técnicos proibidos na política do Littera.
 */
export function contemTermoProibidoLead(texto: string): boolean {
  if (!texto) return false;
  const normalizado = texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return (
    REGEX_TERMO_SIGLA_PROIBIDA.test(normalizado) ||
    REGEX_TERMO_COMPOSTO_PROIBIDO.test(normalizado) ||
    REGEX_ALGORITMO_PROIBIDO.test(normalizado)
  );
}

export interface RenderPassoOptions {
  assuntoTemplate: string;
  corpoTemplate: string;
  variaveis: VariaveisTemplate;
  usarIa?: boolean;
  ordemPasso: number; // 1 para toque 1 (max 90 palavras), 2..5 para demais (max 60 palavras)
}

export interface RenderResult {
  sucesso: boolean;
  assunto: string;
  corpoTexto: string;
  corpoHtml: string;
  totalPalavras: number;
  limitePalavras: number;
  erro?: string;
}

/**
 * Normaliza e capitaliza o primeiro nome de um contato
 */
export function extrairPrimeiroNome(nomeCompleto?: string | null): string {
  if (!nomeCompleto || !nomeCompleto.trim()) return '';
  const primeiro = nomeCompleto.trim().split(/\s+/)[0];
  if (!primeiro) return '';
  return primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase();
}

/**
 * Conta palavras em um texto excluindo pontuações puras
 */
export function contarPalavras(texto: string): number {
  if (!texto || !texto.trim()) return 0;
  // Divide por espaços em branco
  const tokens = texto
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 0 && !/^[-–—]+$/.test(t));
  return tokens.length;
}

/**
 * Conta as palavras da mensagem em si, ignorando a saudação inicial ("Olá, ..."),
 * URLs e a assinatura do remetente, que não refletem a concisão do texto.
 */
export function contarPalavrasDoCorpo(texto: string, remetente?: string): number {
  let corpo = texto || '';
  if (remetente && remetente.trim()) {
    corpo = corpo.split(remetente.trim()).join(' ');
  }
  const linhas = corpo.split('\n');
  const primeiraUtil = linhas.findIndex((l) => l.trim().length > 0);
  if (primeiraUtil >= 0 && /^(olá|ola|oi|bom dia|boa tarde|prezad[oa]s?)(?=[\s,.!]|$)/i.test(linhas[primeiraUtil].trim())) {
    linhas.splice(primeiraUtil, 1);
  }
  corpo = linhas.join('\n').replace(/https?:\/\/\S+/g, ' ');
  return contarPalavras(corpo);
}

/**
 * Condensa um gancho longo preservando sentido completo até o limite máximo de palavras,
 * priorizando cortes naturais em pontuação de fim de frase ou vírgula.
 */
export function condensarGanchoParaLimite(gancho: string, maxPalavras = 20): string {
  const limpo = (gancho || '').trim().replace(/\s+/g, ' ');
  if (!limpo) return '';
  if (contarPalavras(limpo) <= maxPalavras) return limpo;

  const clausulas = limpo
    .split(/(?<=[.,;!?])\s+/)
    .map((c) => c.trim())
    .filter(Boolean);

  let acumulado = '';
  for (const cl of clausulas) {
    const candidato = acumulado ? `${acumulado} ${cl}` : cl;
    if (contarPalavras(candidato) <= maxPalavras) {
      acumulado = candidato;
    } else {
      break;
    }
  }

  if (acumulado && contarPalavras(acumulado) >= Math.min(6, maxPalavras)) {
    return acumulado.replace(/[,;:\s]+$/, '') + (/[.!?]$/.test(acumulado) ? '' : '.');
  }

  const palavras = limpo.split(' ').slice(0, Math.max(1, maxPalavras));
  while (palavras.length > 5 && /^(de|da|do|das|dos|e|ou|para|com|em|no|na|nos|nas|que|a|o)$/i.test(palavras[palavras.length - 1])) {
    palavras.pop();
  }
  const base = palavras.join(' ').replace(/[,;:\s]+$/, '');
  return /[.!?]$/.test(base) ? base : `${base}.`;
}

/**
 * Reescreve a abertura do e-mail usando o gancho de personalização
 */
export async function reescreverAberturaComIa(
  gancho: string,
  nomeEscola: string
): Promise<string> {
  const promptSistema =
    'Você é um redator sênior de e-mails B2B para diretores e coordenadores de colégios particulares e cursinhos no Brasil. ' +
    'Sua única função é escrever UMA frase curta e natural (máximo 20 palavras) conectando o gancho real da instituição à nossa plataforma de correção de redações no modelo ENEM (5 competências oficiais do INEP). ' +
    'Nunca invente fatos, notas ou números não mencionados. Evite jargões tecnológicos e mantenha o foco na equipe docente e no desempenho dos alunos. ' +
    'Nunca use "Espero que este e-mail o encontre bem" ou saudações. Retorne apenas a frase, sem aspas.';
  const promptUsuario = `Escola: ${nomeEscola}\nGancho real: ${gancho}\n\nEscreva a frase de conexão:`;

  // Provedor principal do projeto: Google Gemini (mesma chave usada pelo agente e pelos scripts)
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (geminiKey) {
    try {
      const [{ generateText }, { createGoogleGenerativeAI }] = await Promise.all([
        import('ai'),
        import('@ai-sdk/google'),
      ]);
      const google = createGoogleGenerativeAI({ apiKey: geminiKey });
      const { text } = await generateText({
        model: google(process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'),
        system: promptSistema,
        prompt: promptUsuario,
        temperature: 0.2,
        maxOutputTokens: 120,
      });
      const frase = text?.trim().replace(/^["“]|["”]$/g, '');
      if (frase && !contemTermoProibidoLead(frase)) {
        return frase;
      }
      return gancho.trim();
    } catch (err) {
      console.warn('Falha na chamada ao Gemini para gancho, usando gancho original:', err);
      return gancho.trim();
    }
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return gancho.trim();
  }

  const model = process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-latest';

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: 150,
        temperature: 0.2,
        system: promptSistema,
        messages: [
          {
            role: 'user',
            content: promptUsuario,
          },
        ],
      }),
    });

    if (!res.ok) {
      console.warn(`API Anthropic retornou status ${res.status}`);
      return gancho.trim();
    }

    const data = await res.json();
    const block = data.content?.[0];
    if (block && block.type === 'text' && block.text.trim() && !contemTermoProibidoLead(block.text)) {
      return block.text.trim();
    }
    return gancho.trim();
  } catch (err) {
    console.warn('Falha na chamada ao Claude para gancho, usando gancho original:', err);
    return gancho.trim();
  }
}

/**
 * Converte o texto simples em HTML estruturado com parágrafos e links
 */
export function formatarTextoParaHtml(texto: string): string {
  const paragrafos = texto.split(/\n\s*\n/);
  const htmlParagrafos = paragrafos.map((p) => {
    const limpo = p.trim().replace(/\n/g, '<br />');
    // Transforma links http/https em tags <a>
    const comLinks = limpo.replace(
      /(https?:\/\/[^\s<]+)/g,
      '<a href="$1" style="color: #2563eb; text-decoration: underline;" target="_blank" rel="noopener noreferrer">$1</a>'
    );
    return `<p style="margin: 0 0 14px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 14px; line-height: 1.6; color: #1e293b;">${comLinks}</p>`;
  });

  return `<div style="max-width: 600px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">\n${htmlParagrafos.join('\n')}\n</div>`;
}

/**
 * Renderiza um template substituindo variáveis e aplicando validações estritas
 * de preenchimento, concisão e política editorial da Littera.
 */
export async function renderizarPasso(options: RenderPassoOptions): Promise<RenderResult> {
  const { assuntoTemplate, corpoTemplate, variaveis, usarIa = false, ordemPasso } = options;

  const limitePalavras = ordemPasso === 1 ? 90 : 60;
  const linkAgenda = variaveis.link_agenda || 'https://calendly.com/littera';
  const remetente = variaveis.remetente || 'Bruno Pinho — Fundador, Littera (littera.app.br)';
  const primeiroNome = extrairPrimeiroNome(variaveis.primeiro_nome);
  const decisorEncaminhamento = variaveis.decisor_encaminhamento?.trim() || '';
  const cargoEncaminhamento = variaveis.cargo_decisor_encaminhamento?.trim() || '';

  let ganchoFinal = variaveis.gancho?.trim() || '';
  if (usarIa && ganchoFinal) {
    ganchoFinal = await reescreverAberturaComIa(ganchoFinal, variaveis.escola);
  }

  // Modelos salvos com "\\n" literal (barra + n) viram quebras de linha reais
  const normalizarQuebras = (t: string) => (t || '').replace(/\\r\\n|\\n/g, '\n');

  // Se o disparo for para caixa institucional (sem nome do destinatário),
  // abre pedindo encaminhamento quando houver decisor mapeado na escola.
  let corpoProcessado = normalizarQuebras(corpoTemplate);
  if (!primeiroNome) {
    const aberturaInstitucional = decisorEncaminhamento
      ? `Olá, equipe da ${variaveis.escola}. Poderiam encaminhar esta mensagem para ${decisorEncaminhamento}${cargoEncaminhamento ? ` (${cargoEncaminhamento})` : ''}?`
      : `Olá, equipe da ${variaveis.escola}.`;
    corpoProcessado = corpoProcessado.replace(
      /Olá,\s*\{\{primeiro_nome\}\}[.!]?/gi,
      aberturaInstitucional
    );
  }

  // Mapa de substituição
  const mapaVariaveis: Record<string, string> = {
    primeiro_nome: primeiroNome || `equipe da ${variaveis.escola}`,
    escola: variaveis.escola || '',
    cidade: variaveis.cidade || 'Brasília',
    cargo: variaveis.cargo || 'Direção Pedagógica',
    gancho: ganchoFinal,
    link_agenda: linkAgenda,
    remetente: remetente,
  };

  // Função de substituição regex
  const aplicarSubstituicao = (template: string): string => {
    let res = template;
    for (const [chave, valor] of Object.entries(mapaVariaveis)) {
      const reg = new RegExp(`\\{\\{\\s*${chave}\\s*\\}\\}`, 'gi');
      res = res.replace(reg, valor);
    }
    // Remove quebras extras se o gancho for vazio
    res = res.replace(/\n\s*\n\s*\n+/g, '\n\n');
    return res.trim();
  };

  const assuntoFinal = aplicarSubstituicao(normalizarQuebras(assuntoTemplate).replace(/\s*\n\s*/g, ' '));
  let corpoTextoFinal = aplicarSubstituicao(corpoProcessado);

  // 1. Validação: Assunto ou corpo vazios
  if (!assuntoFinal || !corpoTextoFinal) {
    return {
      sucesso: false,
      assunto: assuntoFinal,
      corpoTexto: corpoTextoFinal,
      corpoHtml: '',
      totalPalavras: 0,
      limitePalavras,
      erro: 'Assunto ou corpo do e-mail não podem ficar vazios.',
    };
  }

  // 2. Validação: Variáveis {{...}} pendentes
  const pendenciasVarAssunto = assuntoFinal.match(/\{\{([^}]+)\}\}/g);
  const pendenciasVarCorpo = corpoTextoFinal.match(/\{\{([^}]+)\}\}/g);
  const todasPendenciasVar = [
    ...(pendenciasVarAssunto || []),
    ...(pendenciasVarCorpo || []),
  ];

  if (todasPendenciasVar.length > 0) {
    return {
      sucesso: false,
      assunto: assuntoFinal,
      corpoTexto: corpoTextoFinal,
      corpoHtml: '',
      totalPalavras: contarPalavras(corpoTextoFinal),
      limitePalavras,
      erro: `Variáveis não preenchidas no modelo: ${todasPendenciasVar.join(', ')}`,
    };
  }

  // 3. Validação: Marcadores em colchetes pendentes (ex: [PROPOSTA DE VALOR], [MARCADOR])
  const marcadoresAssunto = assuntoFinal.match(/\[([A-Z0-9_\s–-]+)\]/g);
  const marcadoresCorpo = corpoTextoFinal.match(/\[([A-Z0-9_\s–-]+)\]/g);
  const todosMarcadores = [
    ...(marcadoresAssunto || []),
    ...(marcadoresCorpo || []),
  ];

  if (todosMarcadores.length > 0) {
    return {
      sucesso: false,
      assunto: assuntoFinal,
      corpoTexto: corpoTextoFinal,
      corpoHtml: '',
      totalPalavras: contarPalavras(corpoTextoFinal),
      limitePalavras,
      erro: `Marcadores não preenchidos no modelo: ${todosMarcadores.join(', ')}`,
    };
  }

  // 4. Validação: Política Zero termos técnicos proibidos no copy voltado ao lead
  if (contemTermoProibidoLead(assuntoFinal) || contemTermoProibidoLead(corpoTextoFinal)) {
    return {
      sucesso: false,
      assunto: assuntoFinal,
      corpoTexto: corpoTextoFinal,
      corpoHtml: '',
      totalPalavras: contarPalavras(corpoTextoFinal),
      limitePalavras,
      erro: 'Mensagem violou a regra editorial da Littera (termo técnico proibido no texto enviado ao lead).',
    };
  }

  // 5. Validação: Limite estrito de palavras (só o corpo: sem saudação, links e assinatura)
  let totalPalavras = contarPalavrasDoCorpo(corpoTextoFinal, remetente);
  if (totalPalavras > limitePalavras && ganchoFinal && (usarIa || contarPalavras(ganchoFinal) > 20)) {
    const excesso = totalPalavras - limitePalavras;
    const alvoGancho = Math.max(8, contarPalavras(ganchoFinal) - excesso);
    mapaVariaveis.gancho = condensarGanchoParaLimite(ganchoFinal, alvoGancho);
    corpoTextoFinal = aplicarSubstituicao(corpoProcessado);
    totalPalavras = contarPalavrasDoCorpo(corpoTextoFinal, remetente);
  }
  if (totalPalavras > limitePalavras) {
    return {
      sucesso: false,
      assunto: assuntoFinal,
      corpoTexto: corpoTextoFinal,
      corpoHtml: '',
      totalPalavras,
      limitePalavras,
      erro: `Limite de concisão excedido: texto ultrapassa o limite de palavras para o Toque ${ordemPasso} (${totalPalavras} palavras, máximo permitido: ${limitePalavras}).`,
    };
  }

  const corpoHtml = formatarTextoParaHtml(corpoTextoFinal);

  return {
    sucesso: true,
    assunto: assuntoFinal,
    corpoTexto: corpoTextoFinal,
    corpoHtml,
    totalPalavras,
    limitePalavras,
  };
}
