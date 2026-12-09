export interface DmInstagramParams {
  nomeEscola: string;
  cidade?: string | null;
  decisorNome?: string | null;
  cargoDecisor?: string | null;
  decisorEncaminhamento?: string | null;
  gancho?: string | null;
}

/**
 * Extrai e normaliza o @handle do Instagram sem protocolo ou barras finais.
 */
export function extrairHandleInstagramLimpo(
  instagram?: string | null,
  instagramUrl?: string | null
): string | null {
  const bruto = (instagram || instagramUrl || '').trim();
  if (!bruto) return null;

  const semUrl = bruto
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/^instagram\.com\//i, '')
    .replace(/^@/, '')
    .split(/[/?#]/)[0]
    .trim();

  if (!semUrl) return null;
  const reservado = new Set(['p', 'reel', 'reels', 'stories', 'explore', 'tv', 'direct', 'accounts']);
  if (reservado.has(semUrl.toLowerCase())) return null;
  return semUrl;
}

export function buildInstagramProfileUrl(
  instagram?: string | null,
  instagramUrl?: string | null
): string | null {
  const handle = extrairHandleInstagramLimpo(instagram, instagramUrl);
  return handle ? `https://instagram.com/${handle}` : null;
}

/**
 * Gera DM personalizada para contato assistido no Instagram (sem menções técnicas proibidas).
 */
export function gerarMensagemDmInstagram({
  nomeEscola,
  cidade,
  decisorNome,
  cargoDecisor,
  decisorEncaminhamento,
  gancho,
}: DmInstagramParams): string {
  const primeiroNome = decisorNome?.trim().split(/\s+/)[0] || '';
  const saudacao = primeiroNome
    ? `Oi, ${primeiroNome}! Tudo bem?`
    : decisorEncaminhamento?.trim()
      ? `Olá, equipe da ${nomeEscola}! Poderiam encaminhar esta mensagem para ${decisorEncaminhamento.trim()}?`
      : `Olá, equipe da ${nomeEscola}! Tudo bem?`;

  const trechoGancho =
    gancho && gancho.trim().length > 10
      ? ` ${gancho.trim().replace(/\s+/g, ' ')}`
      : cidade
        ? ` Acompanhamos o trabalho pedagógico da ${nomeEscola} em ${cidade}.`
        : ` Acompanhamos o trabalho pedagógico da ${nomeEscola}.`;

  const assinaturaCargo = cargoDecisor?.trim() ? ` para a ${cargoDecisor.trim()}` : '';

  return (
    `${saudacao} Aqui é o Bruno, da Littera.${trechoGancho} ` +
    `Apoiamos escolas e cursinhos na correção de redações no padrão oficial do ENEM (5 competências do INEP), reduzindo a sobrecarga dos professores, diminuindo custos operacionais e elevando a nota dos alunos. ` +
    `Posso enviar uma apresentação rápida${assinaturaCargo} por aqui?`
  ).trim();
}
